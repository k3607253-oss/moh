import type { DspSettings, Track } from '../types/music';
import { DEFAULT_DSP_SETTINGS, EQ_FREQS_10, EQ_FREQS_32 } from './dspPresets';

export interface EngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onTrackEnded: () => void;
  onCrossfadeRequest: () => Track | null;
  onPlayStateChange: (isPlaying: boolean) => void;
  onError: (msg: string) => void;
  onNext: () => void;
  onPrev: () => void;
}

/**
 * Dual-Deck Web Audio DSP Playback Engine.
 * Signal path:
 * Deck A/B HTMLAudioElement -> Deck Gain (Crossfade envelope) -> Preamp/ReplayGain
 * -> Bass Low-Shelf -> Cascaded 10-band or 32-band ISO Peaking EQ
 * -> Stereo Balance (StereoPannerNode)
 * -> Real Mid/Side + Haas Delay Virtual Surround Matrix
 * -> Soft Brickwall Limiter (DynamicsCompressorNode)
 * -> Master Volume -> AnalyserNode (FFT + Waveform) -> AudioDestination
 */
export class AureliaAudioEngine {
  private ctx: AudioContext | null = null;
  private decks: [HTMLAudioElement, HTMLAudioElement];
  private deckSources: [MediaElementAudioSourceNode | null, MediaElementAudioSourceNode | null] = [null, null];
  private deckGains: [GainNode | null, GainNode | null] = [null, null];
  private activeDeckIdx: 0 | 1 = 0;
  private deckUrls: [string | null, string | null] = [null, null];

  private preampNode: GainNode | null = null;
  private bassNode: BiquadFilterNode | null = null;
  private eq10Nodes: BiquadFilterNode[] = [];
  private eq32Nodes: BiquadFilterNode[] = [];
  private eqInNode: GainNode | null = null;
  private eqOutNode: GainNode | null = null;
  private pannerNode: StereoPannerNode | null = null;

  // Spatial / Virtual Surround matrix (Haas cross-feed + subtle width)
  private drySpatialGain: GainNode | null = null;
  private wetSpatialGain: GainNode | null = null;
  private spatialSplitter: ChannelSplitterNode | null = null;
  private spatialMerger: ChannelMergerNode | null = null;
  private spatialDelayL: DelayNode | null = null;
  private spatialDelayR: DelayNode | null = null;
  private spatialFilter: BiquadFilterNode | null = null;

  private limiterNode: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sleepGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private outputMeterAnalyser: AnalyserNode | null = null;

  private dsp: DspSettings = { ...DEFAULT_DSP_SETTINGS };
  private currentVolume = 0.82;
  private isMuted = false;
  private currentTrackReplayGainDb = 0;
  private isCrossfading = false;
  private crossfadeStartedForDeck: number | null = null;
  private rafId: number | null = null;
  private callbacks: EngineCallbacks | null = null;

  private sleepTimerEndMs: number | null = null;
  private sleepIntervalId: number | null = null;
  private currentLoadedTrack: Track | null = null;

  constructor() {
    this.decks = [new Audio(), new Audio()];
    this.decks.forEach((audio, idx) => {
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';
      audio.addEventListener('ended', () => {
        if (idx === this.activeDeckIdx && !this.isCrossfading) {
          this.callbacks?.onTrackEnded();
        }
      });
      audio.addEventListener('play', () => {
        if (idx === this.activeDeckIdx) {
          this.callbacks?.onPlayStateChange(true);
          this.startTickLoop();
        }
      });
      audio.addEventListener('pause', () => {
        if (idx === this.activeDeckIdx && !this.isCrossfading) {
          this.callbacks?.onPlayStateChange(false);
        }
      });
      audio.addEventListener('error', () => {
        if (idx === this.activeDeckIdx && audio.src) {
          this.callbacks?.onError('This audio format could not be decoded by the browser.');
        }
      });
    });
  }

  public setCallbacks(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.wireMediaSessionHandlers();
  }

  private ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Deck sources & crossfade gain envelopes
    this.deckGains = [ctx.createGain(), ctx.createGain()];
    this.deckGains[0]!.gain.value = 1;
    this.deckGains[1]!.gain.value = 0;

    this.preampNode = ctx.createGain();
    this.bassNode = ctx.createBiquadFilter();
    this.bassNode.type = 'lowshelf';
    this.bassNode.frequency.value = 78;
    this.bassNode.gain.value = 0;

    this.eqInNode = ctx.createGain();
    this.eqOutNode = ctx.createGain();

    // Build real 10-band ISO octave filter bank
    this.eq10Nodes = EQ_FREQS_10.map((freq) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.41;
      f.gain.value = 0;
      return f;
    });

    // Build real 32-band ISO 1/3-octave filter bank
    this.eq32Nodes = EQ_FREQS_32.map((freq) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 4.32;
      f.gain.value = 0;
      return f;
    });

    this.pannerNode = ctx.createStereoPanner();

    // Real Haas + cross-feed Virtual Surround network
    this.drySpatialGain = ctx.createGain();
    this.wetSpatialGain = ctx.createGain();
    this.spatialSplitter = ctx.createChannelSplitter(2);
    this.spatialMerger = ctx.createChannelMerger(2);
    this.spatialDelayL = ctx.createDelay(0.05);
    this.spatialDelayR = ctx.createDelay(0.05);
    this.spatialDelayL.delayTime.value = 0.011;
    this.spatialDelayR.delayTime.value = 0.017;
    this.spatialFilter = ctx.createBiquadFilter();
    this.spatialFilter.type = 'bandpass';
    this.spatialFilter.frequency.value = 1400;
    this.spatialFilter.Q.value = 0.7;

    this.limiterNode = ctx.createDynamicsCompressor();
    this.limiterNode.threshold.value = -1.5;
    this.limiterNode.knee.value = 6;
    this.limiterNode.ratio.value = 12;
    this.limiterNode.attack.value = 0.003;
    this.limiterNode.release.value = 0.12;

    this.masterGain = ctx.createGain();
    this.sleepGain = ctx.createGain();
    this.sleepGain.gain.value = 1;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;

    this.outputMeterAnalyser = ctx.createAnalyser();
    this.outputMeterAnalyser.fftSize = 256;

    // Connect decks -> preamp -> bass -> eqIn
    for (let i = 0; i < 2; i++) {
      this.deckSources[i] = ctx.createMediaElementSource(this.decks[i]);
      this.deckSources[i]!.connect(this.deckGains[i]!);
      this.deckGains[i]!.connect(this.preampNode);
    }

    this.preampNode.connect(this.bassNode);
    this.bassNode.connect(this.eqInNode);

    this.connectActiveEqChain();

    this.eqOutNode.connect(this.pannerNode);

    // Dry path
    this.pannerNode.connect(this.drySpatialGain);
    this.drySpatialGain.connect(this.limiterNode);

    // Wet spatial cross-feed path (L delayed into R, R delayed into L with band shaping)
    this.pannerNode.connect(this.spatialFilter);
    this.spatialFilter.connect(this.spatialSplitter);
    this.spatialSplitter.connect(this.spatialDelayL, 0);
    this.spatialSplitter.connect(this.spatialDelayR, 1);
    this.spatialDelayL.connect(this.spatialMerger, 0, 1);
    this.spatialDelayR.connect(this.spatialMerger, 0, 0);
    this.spatialMerger.connect(this.wetSpatialGain);
    this.wetSpatialGain.connect(this.limiterNode);

    // Output stages
    this.limiterNode.connect(this.sleepGain);
    this.sleepGain.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.outputMeterAnalyser);
    this.outputMeterAnalyser.connect(ctx.destination);

    this.applyAllDsp();
    this.applyVolume();
    return ctx;
  }

  private connectActiveEqChain() {
    if (!this.eqInNode || !this.eqOutNode) return;
    try {
      this.eqInNode.disconnect();
      this.eq10Nodes.forEach((n) => n.disconnect());
      this.eq32Nodes.forEach((n) => n.disconnect());
    } catch {
      // Safe disconnect
    }

    if (!this.dsp.eqEnabled) {
      this.eqInNode.connect(this.eqOutNode);
      return;
    }

    const chain = this.dsp.eqMode === 32 ? this.eq32Nodes : this.eq10Nodes;
    let prev: AudioNode = this.eqInNode;
    for (const filter of chain) {
      prev.connect(filter);
      prev = filter;
    }
    prev.connect(this.eqOutNode);
  }

  public applyDspSettings(settings: DspSettings) {
    const modeChanged =
      settings.eqMode !== this.dsp.eqMode || settings.eqEnabled !== this.dsp.eqEnabled;
    this.dsp = { ...settings };
    if (!this.ctx) return;
    if (modeChanged) {
      this.connectActiveEqChain();
    }
    this.applyAllDsp();
  }

  private applyAllDsp() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tau = 0.025;

    // Preamp + ReplayGain normalization
    if (this.preampNode) {
      const rg = this.dsp.replayGainEnabled ? this.currentTrackReplayGainDb : 0;
      const totalDb = Math.max(-18, Math.min(14, this.dsp.preampDb + rg));
      const gain = Math.pow(10, totalDb / 20);
      this.preampNode.gain.setTargetAtTime(gain, now, tau);
    }

    // Bass Enhancement low-shelf
    if (this.bassNode) {
      this.bassNode.gain.setTargetAtTime(this.dsp.bassBoostDb, now, tau);
    }

    // 10-band & 32-band EQ filter gains
    this.eq10Nodes.forEach((node, i) => {
      const val = this.dsp.eqEnabled ? (this.dsp.bands10[i] ?? 0) : 0;
      node.gain.setTargetAtTime(val, now, tau);
    });
    this.eq32Nodes.forEach((node, i) => {
      const val = this.dsp.eqEnabled ? (this.dsp.bands32[i] ?? 0) : 0;
      node.gain.setTargetAtTime(val, now, tau);
    });

    // Stereo balance
    if (this.pannerNode) {
      this.pannerNode.pan.setTargetAtTime(
        Math.max(-1, Math.min(1, this.dsp.stereoBalance)),
        now,
        tau
      );
    }

    // Virtual surround wet/dry blend
    if (this.drySpatialGain && this.wetSpatialGain) {
      const amount = Math.max(0, Math.min(1, this.dsp.virtualSurround / 100));
      this.drySpatialGain.gain.setTargetAtTime(1 - amount * 0.18, now, tau);
      this.wetSpatialGain.gain.setTargetAtTime(amount * 0.42, now, tau);
    }

    // Soft brickwall limiter toggle
    if (this.limiterNode) {
      this.limiterNode.threshold.setTargetAtTime(this.dsp.limiterEnabled ? -1.5 : 0, now, tau);
      this.limiterNode.ratio.setTargetAtTime(this.dsp.limiterEnabled ? 12 : 1, now, tau);
    }
  }

  public setVolume(volume: number, muted = false) {
    this.currentVolume = Math.max(0, Math.min(1, volume));
    this.isMuted = muted;
    this.applyVolume();
  }

  private applyVolume() {
    if (!this.masterGain || !this.ctx) return;
    // Perceptual cubic curve feels natural like Apple/Sony hardware volume
    const linear = this.isMuted ? 0 : Math.pow(this.currentVolume, 1.8);
    this.masterGain.gain.setTargetAtTime(linear, this.ctx.currentTime, 0.02);
  }

  public async loadAndPlay(
    track: Track,
    blob: Blob,
    options: { autoplay?: boolean; startTime?: number; useCrossfade?: boolean } = {}
  ): Promise<void> {
    const { autoplay = true, startTime = 0, useCrossfade = false } = options;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended' && autoplay) {
      await ctx.resume().catch(() => undefined);
    }

    this.currentLoadedTrack = track;
    this.currentTrackReplayGainDb = track.replayGainDb ?? 0;

    const fadeSec =
      useCrossfade && this.dsp.crossfadeSeconds > 0.25 && this.isPlaying()
        ? Math.min(this.dsp.crossfadeSeconds, Math.max(0.5, track.duration * 0.25))
        : 0;

    const prevIdx = this.activeDeckIdx;
    const nextIdx: 0 | 1 = fadeSec > 0 ? ((prevIdx === 0 ? 1 : 0) as 0 | 1) : prevIdx;

    if (this.deckUrls[nextIdx]) {
      URL.revokeObjectURL(this.deckUrls[nextIdx]!);
      this.deckUrls[nextIdx] = null;
    }

    const url = URL.createObjectURL(blob);
    this.deckUrls[nextIdx] = url;
    const deck = this.decks[nextIdx];
    deck.src = url;
    deck.currentTime = startTime;

    if (fadeSec > 0 && this.deckGains[prevIdx] && this.deckGains[nextIdx]) {
      this.isCrossfading = true;
      this.activeDeckIdx = nextIdx;
      this.crossfadeStartedForDeck = null;

      const now = ctx.currentTime;
      this.deckGains[nextIdx]!.gain.cancelScheduledValues(now);
      this.deckGains[nextIdx]!.gain.setValueAtTime(0.0001, now);
      this.deckGains[nextIdx]!.gain.linearRampToValueAtTime(1, now + fadeSec);

      this.deckGains[prevIdx]!.gain.cancelScheduledValues(now);
      this.deckGains[prevIdx]!.gain.setValueAtTime(this.deckGains[prevIdx]!.gain.value || 1, now);
      this.deckGains[prevIdx]!.gain.linearRampToValueAtTime(0.0001, now + fadeSec);

      this.applyAllDsp();
      if (autoplay) {
        await deck.play().catch((err) => {
          this.callbacks?.onError(err?.message || 'Playback blocked until user gesture.');
        });
      }

      window.setTimeout(() => {
        this.decks[prevIdx].pause();
        this.decks[prevIdx].currentTime = 0;
        this.isCrossfading = false;
      }, fadeSec * 1000 + 80);
    } else {
      // Clean hard cut or initial load
      const otherIdx: 0 | 1 = prevIdx === 0 ? 1 : 0;
      this.decks[otherIdx].pause();
      if (this.deckGains[prevIdx] && this.deckGains[otherIdx]) {
        const now = ctx.currentTime;
        this.deckGains[prevIdx]!.gain.cancelScheduledValues(now);
        this.deckGains[prevIdx]!.gain.setValueAtTime(1, now);
        this.deckGains[otherIdx]!.gain.cancelScheduledValues(now);
        this.deckGains[otherIdx]!.gain.setValueAtTime(0, now);
      }
      this.activeDeckIdx = prevIdx;
      this.crossfadeStartedForDeck = null;
      this.applyAllDsp();

      if (autoplay) {
        await deck.play().catch((err) => {
          this.callbacks?.onError(err?.message || 'Click play to begin audio playback.');
        });
      }
    }

    this.updateMediaSession(track);
    this.startTickLoop();
  }

  public async play(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }
    const deck = this.decks[this.activeDeckIdx];
    if (deck.src) {
      await deck.play().catch(() => undefined);
    }
  }

  public pause() {
    this.decks[this.activeDeckIdx].pause();
  }

  public seek(seconds: number) {
    const deck = this.decks[this.activeDeckIdx];
    if (!Number.isFinite(deck.duration) || deck.duration <= 0) return;
    deck.currentTime = Math.max(0, Math.min(deck.duration - 0.05, seconds));
    this.callbacks?.onTimeUpdate(deck.currentTime, deck.duration);
    this.updatePositionState();
  }

  public isPlaying(): boolean {
    return !this.decks[this.activeDeckIdx].paused;
  }

  public getCurrentTime(): number {
    return this.decks[this.activeDeckIdx].currentTime || 0;
  }

  public getDuration(): number {
    const d = this.decks[this.activeDeckIdx].duration;
    return Number.isFinite(d) ? d : this.currentLoadedTrack?.duration ?? 0;
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  public getOutputLevel(): number {
    if (!this.outputMeterAnalyser) return 0;
    const buf = new Uint8Array(this.outputMeterAnalyser.frequencyBinCount);
    this.outputMeterAnalyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / buf.length) * 2.8);
  }

  /**
   * Computes exact mathematical frequency-response dB curve for the active EQ + Bass Boost
   * using real Web Audio BiquadFilterNode.getFrequencyResponse!
   */
  public getEqResponseCurve(frequencies: Float32Array<ArrayBuffer>): Float32Array {
    const totalDb = new Float32Array(frequencies.length);
    const mag = new Float32Array(frequencies.length);
    const phase = new Float32Array(frequencies.length);

    if (!this.ctx || !this.dsp.eqEnabled) {
      return totalDb;
    }

    const activeFilters: BiquadFilterNode[] = [
      ...(this.bassNode ? [this.bassNode] : []),
      ...(this.dsp.eqMode === 32 ? this.eq32Nodes : this.eq10Nodes),
    ];

    for (const node of activeFilters) {
      node.getFrequencyResponse(frequencies, mag, phase);
      for (let i = 0; i < frequencies.length; i++) {
        totalDb[i] += 20 * Math.log10(Math.max(1e-5, mag[i]));
      }
    }
    return totalDb;
  }

  public setSleepTimer(minutes: number | null) {
    if (this.sleepIntervalId) {
      window.clearInterval(this.sleepIntervalId);
      this.sleepIntervalId = null;
    }
    this.sleepTimerEndMs = minutes && minutes > 0 ? Date.now() + minutes * 60_000 : null;

    if (this.sleepGain && this.ctx) {
      this.sleepGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.08);
    }

    if (!this.sleepTimerEndMs) return;

    this.sleepIntervalId = window.setInterval(() => {
      if (!this.sleepTimerEndMs) return;
      const remaining = this.sleepTimerEndMs - Date.now();
      if (remaining <= 0) {
        this.pause();
        this.setSleepTimer(null);
      } else if (remaining < 10_000 && this.sleepGain && this.ctx) {
        // Graceful 10-second fade-out before sleeping
        this.sleepGain.gain.setTargetAtTime(Math.max(0.001, remaining / 10_000), this.ctx.currentTime, 0.15);
      }
    }, 500);
  }

  public getSleepTimerRemainingSec(): number {
    if (!this.sleepTimerEndMs) return 0;
    return Math.max(0, Math.ceil((this.sleepTimerEndMs - Date.now()) / 1000));
  }

  private startTickLoop() {
    if (this.rafId !== null) return;
    const tick = () => {
      const deck = this.decks[this.activeDeckIdx];
      const cur = deck.currentTime || 0;
      const dur = Number.isFinite(deck.duration) ? deck.duration : 0;

      if (!deck.paused && dur > 0) {
        this.callbacks?.onTimeUpdate(cur, dur);

        // Trigger smooth crossfade before end of track
        if (
          this.dsp.crossfadeSeconds > 0.35 &&
          !this.isCrossfading &&
          this.crossfadeStartedForDeck !== this.activeDeckIdx &&
          dur > this.dsp.crossfadeSeconds + 3 &&
          dur - cur <= this.dsp.crossfadeSeconds
        ) {
          this.crossfadeStartedForDeck = this.activeDeckIdx;
          const next = this.callbacks?.onCrossfadeRequest();
          if (!next) {
            this.crossfadeStartedForDeck = null;
          }
        }
      }

      if (!deck.paused || this.isCrossfading) {
        this.rafId = window.requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private wireMediaSessionHandlers() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => void this.play());
      navigator.mediaSession.setActionHandler('pause', () => this.pause());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.callbacks?.onNext());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.callbacks?.onPrev());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') this.seek(details.seekTime);
      });
    } catch {
      // Ignore unsupported actions
    }
  }

  private updateMediaSession(track: Track) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: track.artworkUrl
          ? [{ src: track.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
    } catch {
      // Safe no-op
    }
  }

  private updatePositionState() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    try {
      const dur = this.getDuration();
      if (dur > 0) {
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: 1,
          position: Math.min(dur, this.getCurrentTime()),
        });
      }
    } catch {
      // Safe no-op
    }
  }

  public dispose() {
    if (this.rafId) window.cancelAnimationFrame(this.rafId);
    if (this.sleepIntervalId) window.clearInterval(this.sleepIntervalId);
    this.deckUrls.forEach((u) => u && URL.revokeObjectURL(u));
    this.ctx?.close().catch(() => undefined);
  }
}

export const audioEngine = new AureliaAudioEngine();
