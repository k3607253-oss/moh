import {
  FolderUp,
  Heart,
  Pause,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { useMemo } from 'react';
import type { ListeningInsights } from '../services/smartPlaylists';
import { getRecommendedTracks } from '../services/smartPlaylists';
import type { ActiveView, Track } from '../types/music';
import { formatDurationLong, formatTime } from '../utils/lrcParser';
import { Artwork } from './Artwork';

interface HomeViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  insights: ListeningInsights;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleFavorite: (id: string) => void;
  onTriggerImport: () => void;
  onNavigate: (view: ActiveView) => void;
  onOpenNowPlaying: () => void;
}

export function HomeView({
  tracks,
  currentTrack,
  isPlaying,
  insights,
  onPlayTrack,
  onToggleFavorite,
  onTriggerImport,
  onNavigate,
  onOpenNowPlaying,
}: HomeViewProps) {
  const recentlyPlayed = useMemo(
    () =>
      [...tracks]
        .filter((t) => Boolean(t.lastPlayedAt))
        .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0))
        .slice(0, 8),
    [tracks]
  );

  const frequentlyPlayed = useMemo(
    () =>
      [...tracks]
        .sort((a, b) => b.playCount - a.playCount || b.dateAdded - a.dateAdded)
        .slice(0, 6),
    [tracks]
  );

  const recentlyAdded = useMemo(
    () => [...tracks].sort((a, b) => b.dateAdded - a.dateAdded).slice(0, 8),
    [tracks]
  );

  const recommended = useMemo(() => getRecommendedTracks(tracks, 8), [tracks]);

  const featuredAlbums = useMemo(() => {
    const map = new Map<string, { album: string; artist: string; cover?: string; palette?: Track['palette']; tracks: Track[] }>();
    for (const t of tracks) {
      const key = `${t.album}::${t.artist}`;
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(t);
      } else {
        map.set(key, {
          album: t.album,
          artist: t.artist,
          cover: t.artworkUrl,
          palette: t.palette,
          tracks: [t],
        });
      }
    }
    return Array.from(map.values()).slice(0, 6);
  }, [tracks]);

  const heroTrack = currentTrack ?? recentlyPlayed[0] ?? tracks[0] ?? null;

  const greeting = (() => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 18) return 'Good afternoon';
    return 'Good evening';
  })();

  const losslessCount = tracks.filter((t) =>
    ['FLAC', 'WAV', 'ALAC'].includes(t.format.toUpperCase())
  ).length;

  return (
    <div className="space-y-10 pb-8">
      {/* Greeting + Continue Listening Hero */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-balance">
              {greeting}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} ready offline
              <span aria-hidden="true"> · </span>
              {losslessCount} lossless
              <span aria-hidden="true"> · </span>
              {formatDurationLong(insights.todaySeconds)} listened today
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('audiolab')}
              className="flex items-center gap-2 rounded-full liquid-glass px-4 py-2 text-xs font-medium hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Audio Lab
            </button>
            <button
              type="button"
              onClick={onTriggerImport}
              className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--accent-color)' }}
            >
              <FolderUp className="h-3.5 w-3.5" />
              Import Music
            </button>
          </div>
        </div>

        {/* Hero Feature Card */}
        {heroTrack ? (
          <div className="relative overflow-hidden rounded-[28px] liquid-glass p-5 sm:p-7 lg:p-8">
            <div
              className="pointer-events-none absolute -right-12 -top-12 h-72 w-72 rounded-full opacity-30 blur-[80px]"
              style={{
                background: `rgb(${heroTrack.palette?.primary?.join(',') ?? '59,130,246'})`,
              }}
            />
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-6 lg:gap-8">
              <button
                type="button"
                onClick={onOpenNowPlaying}
                className="lg:col-span-4 group relative aspect-square w-full max-w-[260px] mx-auto lg:mx-0 overflow-hidden rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.32)]"
              >
                <Artwork
                  src={heroTrack.artworkUrl}
                  alt={heroTrack.album}
                  title={heroTrack.title}
                  palette={heroTrack.palette}
                  rounded="rounded-2xl"
                  className="h-full w-full transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </button>

              <div className="lg:col-span-8 flex flex-col justify-center gap-4 text-center lg:text-left">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Continue listening
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono-num">
                    {heroTrack.format}
                    {heroTrack.sampleRate ? ` ${(heroTrack.sampleRate / 1000).toFixed(heroTrack.sampleRate % 1000 === 0 ? 0 : 1)}kHz` : ''}
                  </span>
                </p>

                <div>
                  <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-balance">
                    {heroTrack.title}
                  </h2>
                  <p className="mt-1.5 text-sm sm:text-base text-[var(--text-secondary)]">
                    {heroTrack.artist}
                    <span aria-hidden="true"> · </span>
                    {heroTrack.album}
                  </p>
                </div>

                {/* Subtle hero waveform preview */}
                <div className="mx-auto lg:mx-0 flex h-8 w-full max-w-md items-center gap-[2px] opacity-55" aria-hidden="true">
                  {(heroTrack.waveformPeaks ?? []).slice(0, 64).map((p, idx) => (
                    <span
                      key={idx}
                      className="flex-1 rounded-full"
                      style={{
                        height: `${Math.max(18, Math.round(p * 100))}%`,
                        backgroundColor: idx < 20 && currentTrack?.id === heroTrack.id
                          ? 'var(--accent-color)'
                          : 'currentColor',
                        opacity: idx < 20 && currentTrack?.id === heroTrack.id ? 1 : 0.35,
                      }}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onPlayTrack(heroTrack, tracks)}
                    className="flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow-md transition-transform active:scale-95 hover:opacity-95"
                    style={{ backgroundColor: 'var(--accent-color)' }}
                  >
                    {currentTrack?.id === heroTrack.id && isPlaying ? (
                      <>
                        <Pause className="h-4 w-4 fill-current" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" />
                        Play Now
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(heroTrack.id)}
                    className={`flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] transition-colors ${
                      heroTrack.isFavorite ? 'text-[var(--accent-color)]' : 'text-[var(--text-secondary)]'
                    }`}
                    aria-label={heroTrack.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                  >
                    <Heart className={`h-4.5 w-4.5 ${heroTrack.isFavorite ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenNowPlaying}
                    className="rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] px-4 py-2.5 text-xs font-medium transition-colors"
                  >
                    Open Full Player
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl liquid-glass p-12 text-center">
            <p className="font-display text-xl font-semibold">Your library is ready</p>
            <p className="mt-2 text-sm text-[var(--text-secondary)] max-w-md mx-auto">
              Import MP3, FLAC, WAV, AAC, OGG, OPUS, or M4A audio files or drop a folder anywhere on this window.
            </p>
            <button
              type="button"
              onClick={onTriggerImport}
              className="mt-5 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-color)' }}
            >
              <FolderUp className="h-4 w-4" />
              Select Audio Files
            </button>
          </div>
        )}

        {/* Daily Listening Metrics Strip (clean hairline single-elevation row) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: 'Today', value: formatDurationLong(insights.todaySeconds), sub: 'Active listening' },
            { label: 'This week', value: formatDurationLong(insights.weekSeconds), sub: 'Last 7 days' },
            { label: 'Total plays', value: String(insights.totalPlays), sub: 'Across library' },
            { label: 'Daily streak', value: `${insights.streakDays}d`, sub: 'Consecutive days' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl liquid-glass px-4 py-3.5 sm:px-5 sm:py-4">
              <p className="text-xs text-[var(--text-secondary)]">{stat.label}</p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums tracking-tight">
                {stat.value}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-tertiary)]">{stat.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recommended For You Carousel */}
      {recommended.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight">
                Recommended for you
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Curated locally from your listening history and genre affinity
              </p>
            </div>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none -mx-1 px-1">
            {recommended.map((track) => {
              const active = currentTrack?.id === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => onPlayTrack(track, recommended)}
                  className="group flex w-[164px] sm:w-[192px] shrink-0 flex-col text-left focus-visible:outline-2 focus-visible:outline-[var(--accent-color)] rounded-2xl"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-2xl shadow-sm">
                    <Artwork
                      src={track.artworkUrl}
                      alt={track.album}
                      title={track.title}
                      palette={track.palette}
                      rounded="rounded-2xl"
                      className="h-full w-full transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                    <div
                      className={`absolute inset-0 flex items-center justify-center bg-black/30 transition-opacity duration-200 ${
                        active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-950 shadow-lg">
                        {active && isPlaying ? (
                          <Pause className="h-4.5 w-4.5 fill-current" />
                        ) : (
                          <Play className="h-4.5 w-4.5 fill-current translate-x-[1px]" />
                        )}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2.5 truncate text-sm font-semibold group-hover:text-[var(--accent-color)] transition-colors">
                    {track.title}
                  </p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {track.artist} · {track.genre}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Frequently Played + Recently Added Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        <section className="xl:col-span-7 space-y-3">
          <h2 className="font-display text-xl font-semibold tracking-tight">Frequently played</h2>
          <div className="divide-y divide-[var(--border-hairline)] rounded-2xl liquid-glass overflow-hidden">
            {frequentlyPlayed.map((track, idx) => {
              const active = currentTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  className={`group flex items-center gap-3.5 px-4 py-3 transition-colors ${
                    active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <span className="w-5 text-center font-mono-num text-xs text-[var(--text-tertiary)]">
                    {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, frequentlyPlayed)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <Artwork
                      src={track.artworkUrl}
                      alt={track.album}
                      palette={track.palette}
                      rounded="rounded-lg"
                      className="h-11 w-11"
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-sm font-semibold ${active ? 'text-[var(--accent-color)]' : ''}`}>
                        {track.title}
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {track.artist}
                        <span aria-hidden="true"> · </span>
                        {track.album}
                      </p>
                    </div>
                  </button>
                  <span className="hidden sm:inline font-mono-num text-xs text-[var(--text-tertiary)] whitespace-nowrap">
                    {track.playCount} {track.playCount === 1 ? 'play' : 'plays'}
                  </span>
                  <span className="font-mono-num text-xs text-[var(--text-secondary)] w-11 text-right">
                    {formatTime(track.duration)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="xl:col-span-5 space-y-3">
          <h2 className="font-display text-xl font-semibold tracking-tight">Albums in library</h2>
          <div className="grid grid-cols-2 gap-3.5">
            {featuredAlbums.map((alb) => (
              <button
                key={`${alb.album}-${alb.artist}`}
                type="button"
                onClick={() => onPlayTrack(alb.tracks[0], alb.tracks)}
                className="group flex flex-col text-left rounded-2xl liquid-glass p-2.5 hover:bg-[var(--surface-subtle)] transition-colors"
              >
                <Artwork
                  src={alb.cover}
                  alt={alb.album}
                  title={alb.album}
                  palette={alb.palette}
                  rounded="rounded-xl"
                  className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <p className="mt-2 truncate text-xs font-semibold">{alb.album}</p>
                <p className="truncate text-[11px] text-[var(--text-secondary)]">
                  {alb.artist} · {alb.tracks.length}
                </p>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Recently Added Strip */}
      {recentlyAdded.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold tracking-tight">Recently added</h2>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-xs font-medium text-[var(--accent-color)] hover:underline"
            >
              View library
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentlyAdded.slice(0, 4).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onPlayTrack(t, recentlyAdded)}
                className="flex items-center gap-3 rounded-2xl liquid-glass p-3 text-left hover:bg-[var(--surface-subtle)] transition-colors"
              >
                <Artwork
                  src={t.artworkUrl}
                  alt={t.album}
                  palette={t.palette}
                  rounded="rounded-xl"
                  className="h-12 w-12"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{t.title}</p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {t.artist} · {t.format}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
