import {
  ChevronDown,
  ChevronUp,
  Disc3,
  Heart,
  ListMusic,
  Moon,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  TextQuote,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppSettings, RepeatMode, Track, VisualizerMode } from '../types/music';
import { findActiveLyricIndex, formatTime } from '../utils/lrcParser';
import { Artwork } from './Artwork';
import { LiveVisualizer } from './LiveVisualizer';
import { WaveformScrubber } from './WaveformScrubber';

interface NowPlayingModalProps {
  isOpen: boolean;
  initialTab?: 'art' | 'lyrics' | 'queue';
  track: Track | null;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  settings: AppSettings;
  sleepRemainingSec: number;
  accentRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (id: string) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onPlayQueueIndex: (idx: number) => void;
  onMoveQueueItem: (from: number, to: number) => void;
  onRemoveQueueItem: (idx: number) => void;
  onClearQueue: () => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onOpenEditor: (track: Track) => void;
  onOpenAudioLab: () => void;
}

const SLEEP_OPTIONS = [
  { label: 'Off', value: null },
  { label: '5 min', value: 5 },
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
  { label: '60 min', value: 60 },
];

const VIZ_MODES: Array<{ id: VisualizerMode; label: string }> = [
  { id: 'bars', label: 'Bars' },
  { id: 'wave', label: 'Wave' },
  { id: 'radial', label: 'Radial' },
  { id: 'minimal', label: 'Off' },
];

export function NowPlayingModal({
  isOpen,
  initialTab = 'art',
  track,
  queue,
  currentIndex,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  settings,
  sleepRemainingSec,
  accentRgb,
  secondaryRgb,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onVolumeChange,
  onToggleMute,
  onPlayQueueIndex,
  onMoveQueueItem,
  onRemoveQueueItem,
  onClearQueue,
  onSetSleepTimer,
  onUpdateSettings,
  onOpenEditor,
  onOpenAudioLab,
}: NowPlayingModalProps) {
  const [panel, setPanel] = useState<'art' | 'lyrics' | 'queue'>(initialTab);
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const activeLyricRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) setPanel(initialTab);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const activeLyricIdx = useMemo(
    () => findActiveLyricIndex(track?.lyrics, currentTime),
    [track?.lyrics, currentTime]
  );

  useEffect(() => {
    if (activeLyricRef.current && (panel === 'lyrics' || window.innerWidth >= 1024)) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, panel]);

  if (!isOpen || !track) return null;

  const formatSpec = [
    track.format,
    track.sampleRate ? `${(track.sampleRate / 1000).toFixed(track.sampleRate % 1000 === 0 ? 0 : 1)} kHz` : null,
    track.bitDepth ? `${track.bitDepth}-bit` : track.bitrate ? `${track.bitrate} kbps` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!settings.swipeGesturesEnabled) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!settings.swipeGesturesEnabled || !touchStartRef.current) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = e.touches[0].clientY - touchStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDragOffsetX(Math.max(-90, Math.min(90, dx * 0.6)));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!settings.swipeGesturesEnabled || !touchStartRef.current) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    setDragOffsetX(0);
    touchStartRef.current = null;

    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) onNext();
      else onPrev();
    } else if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.6) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#080A0F] text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
    >
      {/* Dynamic extracted artwork blurred backdrop */}
      {track.artworkUrl && (
        <div
          className={`pointer-events-none absolute inset-0 scale-125 opacity-40 blur-[90px] saturate-150 transition-all duration-1000 ${
            !settings.reducedMotion && isPlaying ? 'animate-ambient-drift' : ''
          }`}
          style={{
            backgroundImage: `url(${track.artworkUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      <div
        className="pointer-events-none absolute inset-0 transition-colors duration-1000"
        style={{
          background: `radial-gradient(ellipse at 25% 20%, rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.34), transparent 58%),
                       radial-gradient(ellipse at 80% 80%, rgba(${secondaryRgb[0]}, ${secondaryRgb[1]}, ${secondaryRgb[2]}, 0.28), transparent 62%),
                       linear-gradient(180deg, rgba(6,8,12,0.52) 0%, rgba(6,8,12,0.78) 65%, rgba(6,8,12,0.92) 100%)`,
        }}
      />

      {/* Subtle ambient dust particles (compositor transform-only) */}
      {settings.particlesEnabled && !settings.reducedMotion && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-35" aria-hidden="true">
          {[14, 28, 46, 63, 78, 88].map((left, i) => (
            <span
              key={left}
              className="absolute rounded-full bg-white/40 animate-ambient-drift"
              style={{
                width: `${2 + (i % 3)}px`,
                height: `${2 + (i % 3)}px`,
                left: `${left}%`,
                top: `${16 + ((i * 19) % 68)}%`,
                animationDuration: `${18 + i * 3.5}s`,
                animationDelay: `${-i * 2.2}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Top Header */}
      <div className="relative z-10 flex items-center justify-between gap-4 px-5 pt-4 pb-3 sm:px-8 sm:pt-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Minimize Now Playing"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/18 backdrop-blur-md transition-colors"
        >
          <ChevronDown className="h-5 w-5" />
        </button>

        {/* Segmented mode switcher */}
        <div className="flex items-center gap-1 rounded-full bg-white/10 p-1 backdrop-blur-md">
          {([
            { id: 'art', label: 'Player', icon: Disc3 },
            { id: 'lyrics', label: 'Lyrics', icon: TextQuote },
            { id: 'queue', label: 'Queue', icon: ListMusic },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setPanel(id)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                panel === id ? 'bg-white text-slate-950 shadow-sm' : 'text-white/75 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenEditor(track)}
            aria-label="Edit track metadata"
            title="Edit metadata & lyrics"
            className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/18 backdrop-blur-md transition-colors"
          >
            <Pencil className="h-4 w-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setSleepMenuOpen((v) => !v)}
              aria-label="Sleep timer"
              title="Sleep timer"
              className={`flex h-10 items-center gap-1.5 rounded-full px-3 backdrop-blur-md transition-colors ${
                sleepRemainingSec > 0 ? 'bg-white text-slate-950' : 'bg-white/10 hover:bg-white/18 text-white'
              }`}
            >
              <Moon className="h-4 w-4" />
              {sleepRemainingSec > 0 && (
                <span className="font-mono-num text-[11px] font-medium">
                  {formatTime(sleepRemainingSec)}
                </span>
              )}
            </button>

            {sleepMenuOpen && (
              <div className="absolute right-0 mt-2 w-40 rounded-2xl bg-slate-950/92 border border-white/12 p-1.5 shadow-2xl backdrop-blur-xl z-20">
                <p className="px-3 py-1.5 text-[11px] font-medium text-white/50">Sleep timer</p>
                {SLEEP_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      onSetSleepTimer(opt.value);
                      setSleepMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-white/10 transition-colors"
                  >
                    <span>{opt.label}</span>
                    {opt.value === null && sleepRemainingSec === 0 && (
                      <span className="text-[10px] text-white/50">Active</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 overflow-y-auto px-5 pb-6 sm:px-8 scrollbar-none">
        <div className="mx-auto grid h-full max-w-6xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left Stage: Artwork / Vinyl / Visualizer */}
          <div
            className={`lg:col-span-6 flex flex-col items-center justify-center ${
              panel !== 'art' ? 'hidden lg:flex' : 'flex'
            }`}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <div
              className="relative flex w-full max-w-[360px] sm:max-w-[400px] items-center justify-center transition-transform duration-200"
              style={{ transform: `translate3d(${dragOffsetX}px, 0, 0)` }}
            >
              {/* Radial visualizer aura behind cover */}
              {settings.visualizerMode === 'radial' && (
                <div className="pointer-events-none absolute -inset-10 sm:-inset-12">
                  <LiveVisualizer
                    mode="radial"
                    isPlaying={isPlaying}
                    accentRgb={accentRgb}
                    secondaryRgb={secondaryRgb}
                    reducedMotion={settings.reducedMotion}
                    className="h-full w-full"
                  />
                </div>
              )}

              {settings.vinylMode ? (
                <div className="relative aspect-square w-full flex items-center justify-center">
                  {/* Rotating Vinyl Disc */}
                  <div
                    className={`relative aspect-square w-[90%] rounded-full shadow-[0_24px_64px_rgba(0,0,0,0.65)] ${
                      !settings.reducedMotion ? 'animate-vinyl-spin' : ''
                    } ${!isPlaying ? 'vinyl-paused' : ''}`}
                    style={{
                      background:
                        'repeating-radial-gradient(circle at center, #111318 0px, #111318 3px, #1B1E26 4px, #0D0F14 6px)',
                    }}
                  >
                    <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-white/10 via-transparent to-white/5 pointer-events-none" />
                    <div className="absolute inset-[24%] overflow-hidden rounded-full border-4 border-black/80 shadow-inner">
                      <Artwork
                        src={track.artworkUrl}
                        alt={track.album}
                        title={track.title}
                        palette={track.palette}
                        rounded="rounded-full"
                        className="h-full w-full"
                      />
                    </div>
                    <div className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#090B0E] border border-white/25" />
                  </div>

                  {/* Subtle metallic tonearm */}
                  <div
                    className="pointer-events-none absolute right-2 top-3 h-28 w-1.5 origin-top rounded-full bg-gradient-to-b from-slate-200 to-slate-500 shadow-lg transition-transform duration-700"
                    style={{ transform: isPlaying ? 'rotate(24deg)' : 'rotate(-4deg)' }}
                  >
                    <div className="h-5 w-5 -translate-x-[7px] -translate-y-1 rounded-full bg-slate-300 border border-slate-500 shadow" />
                  </div>
                </div>
              ) : (
                <div
                  className={`relative aspect-square w-full transition-transform duration-500 ease-out ${
                    isPlaying ? 'scale-100' : 'scale-[0.94] opacity-90'
                  }`}
                >
                  <Artwork
                    src={track.artworkUrl}
                    alt={track.album}
                    title={track.title}
                    palette={track.palette}
                    rounded="rounded-[28px]"
                    className="h-full w-full shadow-[0_28px_72px_rgba(0,0,0,0.62)] ring-1 ring-white/10"
                  />
                </div>
              )}
            </div>

            {/* Stage Mode Controls (Vinyl toggle + Visualizer picker) */}
            <div className="mt-6 flex items-center gap-2 rounded-full bg-white/8 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => onUpdateSettings({ vinylMode: !settings.vinylMode })}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  settings.vinylMode ? 'bg-white text-slate-950' : 'text-white/70 hover:text-white'
                }`}
              >
                <Disc3 className="h-3.5 w-3.5" />
                Vinyl
              </button>
              <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
              {VIZ_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSettings({ visualizerMode: m.id })}
                  className={`rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    settings.visualizerMode === m.id
                      ? 'bg-white/20 text-white'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right Column: Track Meta, Controls & Contextual Panel (Lyrics / Queue) */}
          <div className="lg:col-span-6 flex h-full max-h-[680px] w-full flex-col justify-between gap-5 py-2">
            {/* Contextual Lyrics or Queue view */}
            {panel === 'lyrics' ? (
              <div className="flex-1 overflow-y-auto pr-1 scrollbar-subtle min-h-[260px] max-h-[420px]">
                {track.lyrics && track.lyrics.length > 0 ? (
                  <div className="flex flex-col gap-3 py-8">
                    {track.lyrics.map((line, idx) => {
                      const isActive = idx === activeLyricIdx;
                      const isPast = idx < activeLyricIdx;
                      return (
                        <button
                          key={`${line.time}-${idx}`}
                          ref={isActive ? activeLyricRef : undefined}
                          type="button"
                          onClick={() => onSeek(line.time)}
                          className={`text-left font-display text-xl sm:text-2xl font-semibold leading-snug tracking-tight transition-all duration-300 ${
                            isActive
                              ? 'text-white scale-[1.01] origin-left'
                              : isPast
                                ? 'text-white/38 hover:text-white/70'
                                : 'text-white/46 hover:text-white/75'
                          }`}
                        >
                          {line.text}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center text-center py-12 text-white/60">
                    <TextQuote className="h-10 w-10 mb-3 opacity-50" strokeWidth={1.5} />
                    <p className="text-sm font-medium text-white/80">No synchronized lyrics attached</p>
                    <p className="mt-1 max-w-xs text-xs text-white/50">
                      Paste LRC timestamps or import a .lrc file using the metadata editor.
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenEditor(track)}
                      className="mt-4 rounded-full bg-white/12 px-4 py-2 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                    >
                      Add Lyrics
                    </button>
                  </div>
                )}
              </div>
            ) : panel === 'queue' ? (
              <div className="flex-1 overflow-y-auto pr-1 scrollbar-subtle min-h-[260px] max-h-[420px]">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-xs font-medium text-white/60">
                    Up Next · {queue.length} {queue.length === 1 ? 'track' : 'tracks'}
                  </p>
                  {queue.length > 1 && (
                    <button
                      type="button"
                      onClick={onClearQueue}
                      className="text-xs text-white/50 hover:text-white transition-colors"
                    >
                      Clear others
                    </button>
                  )}
                </div>
                <div className="space-y-1">
                  {queue.map((qTrack, idx) => {
                    const isCurrent = idx === currentIndex;
                    return (
                      <div
                        key={`${qTrack.id}-${idx}`}
                        className={`group flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors ${
                          isCurrent ? 'bg-white/14' : 'hover:bg-white/8'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onPlayQueueIndex(idx)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <Artwork
                            src={qTrack.artworkUrl}
                            alt={qTrack.album}
                            palette={qTrack.palette}
                            rounded="rounded-lg"
                            className="h-10 w-10"
                          />
                          <div className="min-w-0 flex-1">
                            <p
                              className={`truncate text-sm font-medium ${
                                isCurrent ? 'text-white' : 'text-white/85'
                              }`}
                            >
                              {qTrack.title}
                            </p>
                            <p className="truncate text-xs text-white/50">
                              {qTrack.artist} · {formatTime(qTrack.duration)}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveQueueItem(idx, idx - 1)}
                            aria-label="Move up"
                            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/12 disabled:opacity-25"
                          >
                            <ChevronUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === queue.length - 1}
                            onClick={() => onMoveQueueItem(idx, idx + 1)}
                            aria-label="Move down"
                            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/12 disabled:opacity-25"
                          >
                            <ChevronDown className="h-4 w-4" />
                          </button>
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => onRemoveQueueItem(idx)}
                              aria-label="Remove from queue"
                              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/12 text-white/60 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Default Desktop / Mobile Track Summary & Inline Live Visualizer */
              <div className="flex flex-col gap-5">
                {settings.visualizerMode !== 'minimal' && settings.visualizerMode !== 'radial' && (
                  <LiveVisualizer
                    mode={settings.visualizerMode}
                    isPlaying={isPlaying}
                    accentRgb={accentRgb}
                    secondaryRgb={secondaryRgb}
                    reducedMotion={settings.reducedMotion}
                    className="h-20 sm:h-24"
                  />
                )}

                {track.lyrics && track.lyrics.length > 0 && activeLyricIdx >= 0 && (
                  <button
                    type="button"
                    onClick={() => setPanel('lyrics')}
                    className="text-left rounded-2xl bg-white/6 hover:bg-white/10 px-4 py-3 transition-colors"
                  >
                    <p className="text-sm sm:text-base font-medium text-white/90 leading-snug">
                      {track.lyrics[activeLyricIdx].text}
                    </p>
                    {track.lyrics[activeLyricIdx + 1] && (
                      <p className="mt-1 text-xs text-white/45 truncate">
                        {track.lyrics[activeLyricIdx + 1].text}
                      </p>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Track Info & Primary Controls */}
            <div className="flex flex-col gap-4 mt-auto">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white truncate">
                    {track.title}
                  </h2>
                  <p className="mt-1 text-sm sm:text-base text-white/68 truncate">
                    {track.artist}
                    <span aria-hidden="true"> · </span>
                    {track.album}
                  </p>
                  <p className="mt-1.5 font-mono-num text-[11px] text-white/45">
                    {formatSpec}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(track.id)}
                  aria-label={track.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/18 transition-colors ${
                    track.isFavorite ? 'text-rose-400' : 'text-white/75'
                  }`}
                >
                  <Heart className={`h-5 w-5 ${track.isFavorite ? 'fill-current' : ''}`} />
                </button>
              </div>

              {/* Waveform Progress Bar */}
              <div>
                <WaveformScrubber
                  peaks={track.waveformPeaks}
                  currentTime={currentTime}
                  duration={duration}
                  onSeek={onSeek}
                  height={48}
                  className="text-white"
                />
                <div className="mt-1.5 flex items-center justify-between font-mono-num text-[11px] text-white/55">
                  <span>{formatTime(currentTime)}</span>
                  <span>-{formatTime(Math.max(0, duration - currentTime))}</span>
                </div>
              </div>

              {/* Transport Controls */}
              <div className="flex items-center justify-between gap-3 py-1">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label="Toggle shuffle"
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                    shuffle ? 'text-white bg-white/16' : 'text-white/55 hover:text-white'
                  }`}
                >
                  <Shuffle className="h-4.5 w-4.5" />
                </button>

                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous track"
                  className="flex h-12 w-12 items-center justify-center rounded-full text-white hover:bg-white/12 transition-colors active:scale-95"
                >
                  <SkipBack className="h-6 w-6 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause playback' : 'Start playback'}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-slate-950 shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-transform active:scale-95 hover:scale-[1.03]"
                >
                  {isPlaying ? (
                    <Pause className="h-7 w-7 fill-current" />
                  ) : (
                    <Play className="h-7 w-7 fill-current translate-x-[2px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next track"
                  className="flex h-12 w-12 items-center justify-center rounded-full text-white hover:bg-white/12 transition-colors active:scale-95"
                >
                  <SkipForward className="h-6 w-6 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label={`Repeat mode: ${repeat}`}
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                    repeat !== 'off' ? 'text-white bg-white/16' : 'text-white/55 hover:text-white'
                  }`}
                >
                  {repeat === 'one' ? (
                    <Repeat1 className="h-4.5 w-4.5" />
                  ) : (
                    <Repeat className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>

              {/* Bottom Utility Bar: Volume + DSP shortcut + Particles toggle */}
              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="flex flex-1 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={muted ? 'Unmute' : 'Mute'}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-white/65 hover:text-white"
                  >
                    {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={muted ? 0 : volume}
                    onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                    aria-label="Playback volume"
                    className="aurelia-slider flex-1 max-w-[200px]"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ particlesEnabled: !settings.particlesEnabled })}
                    aria-label="Toggle ambient particles"
                    title="Ambient light particles"
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                      settings.particlesEnabled ? 'bg-white/15 text-white' : 'text-white/45 hover:text-white'
                    }`}
                  >
                    <Sparkles className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAudioLab();
                    }}
                    className="flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/18 px-3.5 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Equalizer</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close Now Playing"
                    className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
