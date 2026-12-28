import type { Track } from '../types/music';
import { extractPaletteFromImage } from '../utils/colorExtract';
import { parseLrc } from '../utils/lrcParser';
import { analyzeAudioBuffer } from '../utils/metadataParser';
import { saveAudioBlob, saveTrack } from './storage';

const COVER_COBALT = '/src/assets/images/album_cobalt_nocturne_1798464909156.jpg';
const COVER_AMBER = '/src/assets/images/album_amber_acoustic_1798464911205.jpg';
const COVER_SILVER = '/src/assets/images/album_silver_horizon_1798464910580.jpg';
const COVER_OBSIDIAN = '/src/assets/images/album_obsidian_pulse_1798464910611.jpg';

function encodeWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const length = buffer.length * blockAlign;
  const wavBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

function createRoomImpulse(ctx: BaseAudioContext, duration = 2.4, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * duration);
  const impulse = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      data[i] = (Math.random() * 2 - 1) * env * 0.6;
    }
  }
  return impulse;
}

interface CompositionSpec {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  year: number;
  trackNumber: number;
  cover: string;
  durationSec: number;
  bpm: number;
  rootMidi: number;
  chords: number[][];
  style: 'nocturne' | 'acoustic' | 'horizon' | 'pulse';
  lrcText: string;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const REFERENCE_SPECS: CompositionSpec[] = [
  {
    id: 'ref-cobalt-nocturne',
    title: 'Cobalt Nocturne',
    artist: 'Aurelia Reference Lab',
    album: 'Spatial Acoustics Vol. I',
    genre: 'Ambient',
    year: 2026,
    trackNumber: 1,
    cover: COVER_COBALT,
    durationSec: 36,
    bpm: 78,
    rootMidi: 50, // D3
    chords: [
      [50, 57, 62, 65, 69],
      [48, 55, 60, 64, 67],
      [45, 52, 57, 60, 64],
      [46, 53, 58, 62, 65],
    ],
    style: 'nocturne',
    lrcText: `[00:00.50]Opening movement · D minor ambient pad & wide stereo shimmer
[00:05.80]Sub-bass foundation anchored around 48 Hz to 73 Hz
[00:11.40]Second chord shift · test mid-range warmth near 500 Hz
[00:17.20]High harmonic glass overtones sweeping left to right
[00:23.00]Toggle Virtual Surround to widen the hall reflection tail
[00:28.80]Final cadence fading cleanly for gapless transition checks`,
  },
  {
    id: 'ref-amber-acoustic',
    title: 'Walnut Room Study',
    artist: 'Aurelia Reference Lab',
    album: 'Organic Resonance',
    genre: 'Acoustic',
    year: 2026,
    trackNumber: 2,
    cover: COVER_AMBER,
    durationSec: 34,
    bpm: 92,
    rootMidi: 48, // C3
    chords: [
      [48, 55, 60, 64, 71],
      [45, 52, 57, 60, 67],
      [41, 48, 53, 57, 64],
      [43, 50, 55, 59, 65],
    ],
    style: 'acoustic',
    lrcText: `[00:00.40]Plucked warm resonator pattern in C major seventh
[00:05.20]Notice natural wooden body tone between 180 Hz and 350 Hz
[00:10.60]Syncopated stereo mallet voicings across left and right stage
[00:16.00]Try the Acoustic Hall EQ preset for extra air at 4kHz–8kHz
[00:21.50]Harmonic swell building subtle dynamic headroom
[00:27.40]Gentle natural room decay into silence`,
  },
  {
    id: 'ref-silver-horizon',
    title: 'Silver Meridian',
    artist: 'Aurelia Reference Lab',
    album: 'Nordic Air',
    genre: 'Neoclassical',
    year: 2026,
    trackNumber: 3,
    cover: COVER_SILVER,
    durationSec: 36,
    bpm: 72,
    rootMidi: 52, // E3
    chords: [
      [52, 59, 64, 67, 71],
      [50, 57, 62, 66, 69],
      [48, 55, 60, 64, 67],
      [47, 54, 59, 63, 66],
    ],
    style: 'horizon',
    lrcText: `[00:00.60]Pure glassy harmonic swells in open stereo field
[00:06.40]High-frequency air sheen extending above 10 kHz
[00:12.60]Descending crystalline motif with soft cathedral reverb
[00:18.80]Balance slider pans the dry center image smoothly L / R
[00:24.80]Compare Flat Reference against Classical Stage equalization
[00:30.20]Horizon fade completing the stereo reference sweep`,
  },
  {
    id: 'ref-obsidian-pulse',
    title: 'Graphite Pulse',
    artist: 'Aurelia Reference Lab',
    album: 'Analog Precision',
    genre: 'Electronic',
    year: 2026,
    trackNumber: 4,
    cover: COVER_OBSIDIAN,
    durationSec: 32,
    bpm: 112,
    rootMidi: 45, // A2
    chords: [
      [45, 52, 57, 60, 64],
      [45, 52, 57, 60, 67],
      [41, 48, 53, 57, 60],
      [43, 50, 55, 59, 62],
    ],
    style: 'pulse',
    lrcText: `[00:00.40]Tight low-end kick transient aligned at 55 Hz
[00:04.80]Analog bassline groove · test Bass Boost and Soft Limiter
[00:09.60]Crisp filtered hi-hat pulse dancing across 6 kHz – 14 kHz
[00:14.40]Layered minor ninth synth arpeggio enters center-wide
[00:19.80]Switch EQ to 32-band mode for surgical transient sculpting
[00:25.20]Controlled sub-bass outro demonstrating clean headroom`,
  },
];

async function renderComposition(spec: CompositionSpec): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const length = Math.floor(sampleRate * spec.durationSec);
  const ctx = new OfflineAudioContext(2, length, sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.78;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 18;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.18;

  const reverb = ctx.createConvolver();
  reverb.buffer = createRoomImpulse(ctx, spec.style === 'horizon' ? 3.2 : 2.1, spec.style === 'pulse' ? 3.8 : 2.4);

  const wetGain = ctx.createGain();
  wetGain.gain.value = spec.style === 'pulse' ? 0.22 : spec.style === 'horizon' ? 0.42 : 0.34;

  master.connect(compressor);
  master.connect(reverb);
  reverb.connect(wetGain);
  wetGain.connect(compressor);
  compressor.connect(ctx.destination);

  const beatSec = 60 / spec.bpm;
  const chordLen = spec.durationSec / spec.chords.length;

  // Fade envelope on master
  master.gain.setValueAtTime(0.0001, 0);
  master.gain.exponentialRampToValueAtTime(0.78, 1.4);
  master.gain.setValueAtTime(0.78, spec.durationSec - 2.4);
  master.gain.exponentialRampToValueAtTime(0.0001, spec.durationSec);

  spec.chords.forEach((chord, cIdx) => {
    const start = cIdx * chordLen;

    // Warm stereo pad voices
    chord.forEach((midi, nIdx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const pan = ctx.createStereoPanner();

      osc.type = spec.style === 'pulse' ? 'sawtooth' : nIdx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(midiToHz(midi), start);
      if (nIdx > 0) {
        osc.detune.setValueAtTime((nIdx % 2 === 0 ? 1 : -1) * 4.5, start);
      }

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(
        spec.style === 'horizon' ? 1600 : spec.style === 'pulse' ? 620 : 980,
        start
      );
      filter.frequency.linearRampToValueAtTime(
        spec.style === 'horizon' ? 2800 : spec.style === 'pulse' ? 1500 : 1750,
        start + chordLen * 0.55
      );
      filter.frequency.linearRampToValueAtTime(840, start + chordLen);

      const amp = nIdx === 0 ? 0.19 : spec.style === 'pulse' ? 0.055 : 0.085;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(amp, start + Math.min(1.6, chordLen * 0.25));
      gain.gain.setValueAtTime(amp * 0.85, start + chordLen - 1.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + chordLen + 0.4);

      pan.pan.value = nIdx === 0 ? 0 : ((nIdx / (chord.length - 1)) * 1.4 - 0.7) * (cIdx % 2 === 0 ? 1 : -1);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(pan);
      pan.connect(master);

      osc.start(start);
      osc.stop(start + chordLen + 0.5);
    });

    // Sub bass foundation
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(midiToHz(chord[0] - 12), start);
    subGain.gain.setValueAtTime(0.0001, start);
    subGain.gain.linearRampToValueAtTime(spec.style === 'pulse' ? 0.24 : 0.16, start + 0.4);
    subGain.gain.setValueAtTime(spec.style === 'pulse' ? 0.18 : 0.13, start + chordLen - 0.6);
    subGain.gain.exponentialRampToValueAtTime(0.0001, start + chordLen);
    subOsc.connect(subGain);
    subGain.connect(master);
    subOsc.start(start);
    subOsc.stop(start + chordLen + 0.1);

    // Melodic arpeggio / plucked acoustic notes
    const steps = spec.style === 'pulse' ? 16 : spec.style === 'acoustic' ? 12 : 8;
    const stepDur = chordLen / steps;
    for (let s = 0; s < steps; s++) {
      const noteTime = start + s * stepDur;
      const midi = chord[(s + cIdx) % chord.length] + (s % 4 === 3 ? 12 : spec.style === 'horizon' ? 12 : 0);

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const pan = ctx.createStereoPanner();

      osc.type = spec.style === 'acoustic' ? 'triangle' : spec.style === 'pulse' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(midiToHz(midi), noteTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(spec.style === 'pulse' ? 2800 : 3400, noteTime);
      filter.frequency.exponentialRampToValueAtTime(420, noteTime + stepDur * 1.15);

      const peak = spec.style === 'acoustic' ? 0.16 : spec.style === 'pulse' ? 0.085 : 0.11;
      gain.gain.setValueAtTime(0.0001, noteTime);
      gain.gain.linearRampToValueAtTime(peak, noteTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + stepDur * (spec.style === 'horizon' ? 2.2 : 1.35));

      pan.pan.value = Math.sin((s / steps) * Math.PI * 2 + cIdx) * 0.65;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(pan);
      pan.connect(master);

      osc.start(noteTime);
      osc.stop(noteTime + stepDur * 2.4);
    }
  });

  // Gentle kick & hi-hat groove for Pulse and Acoustic styles
  if (spec.style === 'pulse' || spec.style === 'acoustic') {
    const noiseLen = Math.floor(sampleRate * 0.08);
    const noiseBuf = ctx.createBuffer(1, noiseLen, sampleRate);
    const noiseData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) noiseData[i] = Math.random() * 2 - 1;

    const totalBeats = Math.floor(spec.durationSec / beatSec);
    for (let b = 0; b < totalBeats; b++) {
      const t = b * beatSec;
      if (t > spec.durationSec - 2.5) break;

      if (spec.style === 'pulse' || b % 2 === 0) {
        const kick = ctx.createOscillator();
        const kGain = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(145, t);
        kick.frequency.exponentialRampToValueAtTime(48, t + 0.11);
        kGain.gain.setValueAtTime(0.0001, t);
        kGain.gain.linearRampToValueAtTime(spec.style === 'pulse' ? 0.34 : 0.14, t + 0.006);
        kGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        kick.connect(kGain);
        kGain.connect(master);
        kick.start(t);
        kick.stop(t + 0.32);
      }

      // Soft high-frequency shimmer hat on off-beats
      const hatT = t + beatSec * 0.5;
      if (hatT < spec.durationSec - 2.2) {
        const hat = ctx.createBufferSource();
        hat.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6800;
        const hGain = ctx.createGain();
        hGain.gain.setValueAtTime(spec.style === 'pulse' ? 0.065 : 0.025, hatT);
        hGain.gain.exponentialRampToValueAtTime(0.0001, hatT + 0.055);
        hat.connect(hp);
        hp.connect(hGain);
        hGain.connect(master);
        hat.start(hatT);
        hat.stop(hatT + 0.07);
      }
    }
  }

  return await ctx.startRendering();
}

export async function generateReferenceTracks(): Promise<Track[]> {
  const created: Track[] = [];
  const now = Date.now();

  for (let i = 0; i < REFERENCE_SPECS.length; i++) {
    const spec = REFERENCE_SPECS[i];
    const buffer = await renderComposition(spec);
    const wavBlob = encodeWavBlob(buffer);
    const { waveformPeaks, replayGainDb } = analyzeAudioBuffer(buffer, 96);
    const palette = await extractPaletteFromImage(spec.cover);

    const track: Track = {
      id: spec.id,
      title: spec.title,
      artist: spec.artist,
      album: spec.album,
      genre: spec.genre,
      year: spec.year,
      trackNumber: spec.trackNumber,
      duration: buffer.duration,
      format: 'WAV',
      fileName: `${spec.title.replace(/\s+/g, '_')}_44kHz_16bit.wav`,
      folderPath: 'Reference Studio',
      fileSize: wavBlob.size,
      sampleRate: buffer.sampleRate,
      bitDepth: 16,
      bitrate: Math.round((wavBlob.size * 8) / buffer.duration / 1000),
      channels: 2,
      replayGainDb,
      waveformPeaks,
      artworkUrl: spec.cover,
      hasArtworkBlob: false,
      palette,
      lrcText: spec.lrcText,
      lyrics: parseLrc(spec.lrcText),
      isFavorite: i === 0 || i === 1,
      playCount: i === 0 ? 4 : i === 1 ? 2 : i === 3 ? 1 : 0,
      skipCount: 0,
      lastPlayedAt: i < 2 ? now - (i + 1) * 3600 * 1000 : undefined,
      dateAdded: now - (4 - i) * 600 * 1000,
      isReference: true,
      fingerprint: `${spec.artist.toLowerCase()}::${spec.title.toLowerCase()}::${Math.round(buffer.duration)}`,
    };

    await saveAudioBlob(track.id, wavBlob);
    await saveTrack(track);
    created.push(track);
  }

  return created;
}
