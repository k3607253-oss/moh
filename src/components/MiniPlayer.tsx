import {
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Track } from '../types/music';
import { formatTime } from '../utils/lrcParser';
import { Artwork } from './Artwork';

interface MiniPlayerProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite: () => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onOpenNowPlaying: (tab?: 'art' | 'lyrics' | 'queue') => void;
  onSeek: (sec: number) => void;
}

export function MiniPlayer({
  track,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleFavorite,
  onVolumeChange,
  onToggleMute,
  onOpenNowPlaying,
  onSeek,
}: MiniPlayerProps) {
  if (!track) return null;

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className="fixed left-3 right-3 bottom-[74px] lg:left-[264px] lg:right-5 lg:bottom-4 z-30 liquid-glass-strong rounded-2xl shadow-[0_14px_40px_rgba(0,0,0,0.22)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.52)] overflow-hidden transition-transform duration-200"
      role="region"
      aria-label="Audio mini player"
    >
      {/* Interactive top hairline progress bar */}
      <button
        type="button"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          if (duration > 0) onSeek(ratio * duration);
        }}
        aria-label="Seek track progress"
        className="group relative block h-1.5 w-full cursor-pointer bg-transparent"
      >
        <span className="absolute inset-x-0 top-0 h-[2px] bg-[var(--border-hairline)] group-hover:h-1 transition-all" />
        <span
          className="absolute left-0 top-0 h-[2px] group-hover:h-1 transition-all"
          style={{ width: `${pct}%`, backgroundColor: 'var(--accent-color)' }}
        />
      </button>

      <div className="flex items-center justify-between gap-3 px-3 py-2 sm:px-4 sm:py-2.5">
        {/* Track Identity (click opens full-screen Now Playing) */}
        <button
          type="button"
          onClick={() => onOpenNowPlaying('art')}
          className="flex min-w-0 flex-1 items-center gap-3 text-left group focus-visible:outline-2 focus-visible:outline-[var(--accent-color)] rounded-xl"
        >
          <Artwork
            src={track.artworkUrl}
            alt={track.album}
            title={track.title}
            palette={track.palette}
            rounded="rounded-lg"
            className="h-11 w-11 shadow-sm"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold leading-tight group-hover:text-[var(--accent-color)] transition-colors">
                {track.title}
              </p>
              {isPlaying && (
                <span className="hidden sm:inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                  <span className="w-[2px] h-full rounded-full bg-[var(--accent-color)] eq-mini-bar" />
                  <span className="w-[2px] h-full rounded-full bg-[var(--accent-color)] eq-mini-bar" style={{ animationDelay: '0.2s' }} />
                  <span className="w-[2px] h-full rounded-full bg-[var(--accent-color)] eq-mini-bar" style={{ animationDelay: '0.4s' }} />
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
              {track.artist}
              <span className="hidden sm:inline" aria-hidden="true"> · </span>
              <span className="hidden sm:inline font-mono-num">{track.format}</span>
            </p>
          </div>
        </button>

        {/* Transport Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous track"
            className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <SkipBack className="h-4.5 w-4.5 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95 hover:opacity-95"
            style={{ backgroundColor: 'var(--accent-color)' }}
          >
            {isPlaying ? (
              <Pause className="h-4.5 w-4.5 fill-current" />
            ) : (
              <Play className="h-4.5 w-4.5 fill-current translate-x-[1px]" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next track"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <SkipForward className="h-4.5 w-4.5 fill-current" />
          </button>
        </div>

        {/* Desktop Time, Volume, Favorite & Expand */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <span className="font-mono-num text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>

          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={track.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-subtle)] transition-colors ${
              track.isFavorite ? 'text-[var(--accent-color)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Heart className={`h-4 w-4 ${track.isFavorite ? 'fill-current' : ''}`} />
          </button>

          <div className="flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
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
              aria-label="Volume"
              className="aurelia-slider w-20"
            />
          </div>

          <button
            type="button"
            onClick={() => onOpenNowPlaying('queue')}
            aria-label="Open queue"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ListMusic className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onOpenNowPlaying('art')}
            aria-label="Expand player"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
