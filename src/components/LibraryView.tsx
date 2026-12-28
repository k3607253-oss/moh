import {
  Folder,
  FolderUp,
  Heart,
  ListPlus,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { findDuplicateTracks } from '../services/smartPlaylists';
import type { LibraryTab, Playlist, Track } from '../types/music';
import { formatTime } from '../utils/lrcParser';
import { Artwork } from './Artwork';

interface LibraryViewProps {
  tracks: Track[];
  playlists: Playlist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onQueueTrack: (track: Track) => void;
  onToggleFavorite: (id: string) => void;
  onEditTrack: (track: Track) => void;
  onDeleteTrack: (id: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
  onTriggerFileImport: () => void;
  onTriggerFolderImport: () => void;
}

type SortKey = 'title' | 'artist' | 'album' | 'dateAdded' | 'playCount' | 'duration';

const TABS: Array<{ id: LibraryTab; label: string }> = [
  { id: 'songs', label: 'Songs' },
  { id: 'albums', label: 'Albums' },
  { id: 'artists', label: 'Artists' },
  { id: 'genres', label: 'Genres' },
  { id: 'folders', label: 'Folders' },
  { id: 'duplicates', label: 'Duplicates' },
];

export function LibraryView({
  tracks,
  playlists,
  currentTrack,
  isPlaying,
  onPlayTrack,
  onQueueTrack,
  onToggleFavorite,
  onEditTrack,
  onDeleteTrack,
  onAddTrackToPlaylist,
  onTriggerFileImport,
  onTriggerFolderImport,
}: LibraryViewProps) {
  const [tab, setTab] = useState<LibraryTab>('songs');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('dateAdded');
  const [sortAsc, setSortAsc] = useState(false);
  const [formatFilter, setFormatFilter] = useState('ALL');
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<string | null>(null);

  const manualPlaylists = useMemo(() => playlists.filter((p) => !p.isSmart), [playlists]);

  const formats = useMemo(
    () => ['ALL', ...Array.from(new Set(tracks.map((t) => t.format.toUpperCase()))).sort()],
    [tracks]
  );

  const filteredSongs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tracks.filter((t) => {
      if (formatFilter !== 'ALL' && t.format.toUpperCase() !== formatFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.format.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const dir = sortAsc ? 1 : -1;
      if (sortBy === 'title' || sortBy === 'artist' || sortBy === 'album') {
        return a[sortBy].localeCompare(b[sortBy]) * dir;
      }
      return ((a[sortBy] ?? 0) - (b[sortBy] ?? 0)) * dir;
    });
  }, [tracks, query, formatFilter, sortBy, sortAsc]);

  const duplicates = useMemo(() => findDuplicateTracks(tracks), [tracks]);

  const groupedBy = (keyFn: (t: Track) => string) => {
    const map = new Map<string, Track[]>();
    for (const t of filteredSongs) {
      const k = keyFn(t) || 'Unknown';
      const arr = map.get(k) ?? [];
      arr.push(t);
      map.set(k, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  };

  const albums = useMemo(() => groupedBy((t) => t.album), [filteredSongs]);
  const artists = useMemo(() => groupedBy((t) => t.artist), [filteredSongs]);
  const genres = useMemo(() => groupedBy((t) => t.genre), [filteredSongs]);
  const folders = useMemo(() => groupedBy((t) => t.folderPath || 'Local Imports'), [filteredSongs]);

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Library</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} stored offline
            {duplicates.length > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{duplicates.length} duplicate {duplicates.length === 1 ? 'group' : 'groups'}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTriggerFolderImport}
            className="flex items-center gap-2 rounded-full liquid-glass px-4 py-2 text-xs font-medium hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap"
          >
            <Folder className="h-3.5 w-3.5" />
            Scan Folder
          </button>
          <button
            type="button"
            onClick={onTriggerFileImport}
            className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent-color)' }}
          >
            <FolderUp className="h-3.5 w-3.5" />
            Add Audio Files
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
        <div className="flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[var(--surface-glass-strong)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
              {t.id === 'duplicates' && duplicates.length > 0 ? ` (${duplicates.length})` : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Search + Sort + Format Filters */}
      {tab !== 'duplicates' && (
        <div className="flex flex-col sm:flex-row gap-3">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search songs, artists, albums, genres…"
              className="w-full rounded-full liquid-glass py-2.5 pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
            />
          </label>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              aria-label="Filter by audio format"
              className="rounded-full liquid-glass px-3.5 py-2.5 text-xs font-medium outline-none bg-transparent"
            >
              {formats.map((f) => (
                <option key={f} value={f} className="bg-slate-900 text-white">
                  {f === 'ALL' ? 'All formats' : f}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort library"
              className="rounded-full liquid-glass px-3.5 py-2.5 text-xs font-medium outline-none bg-transparent"
            >
              <option value="dateAdded" className="bg-slate-900 text-white">Date added</option>
              <option value="title" className="bg-slate-900 text-white">Title</option>
              <option value="artist" className="bg-slate-900 text-white">Artist</option>
              <option value="album" className="bg-slate-900 text-white">Album</option>
              <option value="playCount" className="bg-slate-900 text-white">Most played</option>
              <option value="duration" className="bg-slate-900 text-white">Duration</option>
            </select>

            <button
              type="button"
              onClick={() => setSortAsc((v) => !v)}
              className="rounded-full liquid-glass px-3 py-2.5 text-xs font-mono-num hover:bg-[var(--surface-subtle)] transition-colors"
              aria-label="Toggle sort order"
            >
              {sortAsc ? '↑' : '↓'}
            </button>
          </div>
        </div>
      )}

      {/* SONGS TABLE */}
      {tab === 'songs' && (
        <div className="rounded-2xl liquid-glass overflow-hidden">
          {filteredSongs.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium">No matching tracks found</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Try clearing your search or drop MP3, FLAC, WAV, AAC, OGG, or OPUS files here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {filteredSongs.map((track) => {
                const active = currentTrack?.id === track.id;
                return (
                  <div
                    key={track.id}
                    className={`group relative flex items-center gap-3 px-3.5 py-2.5 sm:px-4 sm:py-3 transition-colors ${
                      active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, filteredSongs)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div className="relative shrink-0">
                        <Artwork
                          src={track.artworkUrl}
                          alt={track.album}
                          palette={track.palette}
                          rounded="rounded-lg"
                          className="h-11 w-11"
                        />
                        {active && isPlaying && (
                          <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/45">
                            <span className="inline-flex items-end gap-[2px] h-3.5">
                              <span className="w-[2.5px] h-full bg-white rounded-full eq-mini-bar" />
                              <span className="w-[2.5px] h-full bg-white rounded-full eq-mini-bar" style={{ animationDelay: '0.18s' }} />
                              <span className="w-[2.5px] h-full bg-white rounded-full eq-mini-bar" style={{ animationDelay: '0.36s' }} />
                            </span>
                          </span>
                        )}
                      </div>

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

                    <div className="hidden lg:flex items-center gap-3 text-xs text-[var(--text-tertiary)] shrink-0">
                      <span className="w-24 truncate">{track.genre}</span>
                      <span className="w-12 font-mono-num text-right">{track.format}</span>
                      <span className="w-16 font-mono-num text-right">
                        {track.sampleRate ? `${Math.round(track.sampleRate / 1000)} kHz` : '—'}
                      </span>
                    </div>

                    <span className="hidden sm:inline font-mono-num text-xs text-[var(--text-secondary)] w-11 text-right shrink-0">
                      {formatTime(track.duration)}
                    </span>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(track.id)}
                        aria-label="Toggle favorite"
                        className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--border-hairline)] transition-colors ${
                          track.isFavorite ? 'text-[var(--accent-color)]' : 'text-[var(--text-tertiary)]'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${track.isFavorite ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onQueueTrack(track)}
                        title="Add to queue"
                        aria-label="Add to queue"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-hairline)] transition-colors"
                      >
                        <ListPlus className="h-4 w-4" />
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setPlaylistMenuTrackId((prev) => (prev === track.id ? null : track.id))
                          }
                          title="Add to playlist"
                          aria-label="Add to playlist"
                          className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-hairline)] transition-colors"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        {playlistMenuTrackId === track.id && (
                          <div className="absolute right-0 top-10 z-20 w-48 rounded-2xl liquid-glass-strong p-1.5 shadow-xl">
                            <p className="px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                              Add to playlist
                            </p>
                            {manualPlaylists.length === 0 ? (
                              <p className="px-3 py-2 text-xs text-[var(--text-tertiary)]">
                                Create a playlist first
                              </p>
                            ) : (
                              manualPlaylists.map((pl) => (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() => {
                                    onAddTrackToPlaylist(pl.id, track.id);
                                    setPlaylistMenuTrackId(null);
                                  }}
                                  className="block w-full truncate rounded-xl px-3 py-2 text-left text-xs hover:bg-[var(--surface-subtle)]"
                                >
                                  {pl.name}
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onEditTrack(track)}
                        title="Edit metadata"
                        aria-label="Edit metadata"
                        className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-hairline)] transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteTrack(track.id)}
                        title="Remove from library"
                        aria-label="Remove from library"
                        className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-[var(--border-hairline)] transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ALBUMS / ARTISTS / GENRES / FOLDERS GRIDS */}
      {(tab === 'albums' || tab === 'artists' || tab === 'genres' || tab === 'folders') && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {(tab === 'albums' ? albums : tab === 'artists' ? artists : tab === 'genres' ? genres : folders).map(
            ([label, groupTracks]) => {
              const first = groupTracks[0];
              const totalSec = groupTracks.reduce((acc, t) => acc + t.duration, 0);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onPlayTrack(first, groupTracks)}
                  className="group flex flex-col rounded-2xl liquid-glass p-3 text-left hover:bg-[var(--surface-subtle)] transition-colors"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl">
                    <Artwork
                      src={first?.artworkUrl}
                      alt={label}
                      title={label}
                      palette={first?.palette}
                      rounded="rounded-xl"
                      className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="absolute right-2 bottom-2 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-950 shadow-md opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="h-4 w-4 fill-current translate-x-[1px]" />
                    </span>
                  </div>
                  <p className="mt-2.5 truncate text-sm font-semibold">{label}</p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {groupTracks.length} {groupTracks.length === 1 ? 'track' : 'tracks'}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-num">{formatTime(totalSec)}</span>
                  </p>
                </button>
              );
            }
          )}
        </div>
      )}

      {/* DUPLICATES DETECTOR */}
      {tab === 'duplicates' && (
        <div className="space-y-4">
          {duplicates.length === 0 ? (
            <div className="rounded-2xl liquid-glass p-12 text-center">
              <p className="font-display text-lg font-semibold">No duplicates detected</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Tracks are compared by normalized title, artist, and duration window.
              </p>
            </div>
          ) : (
            duplicates.map((group) => (
              <div key={group.key} className="rounded-2xl liquid-glass overflow-hidden">
                <div className="border-b border-[var(--border-hairline)] px-4 py-3">
                  <p className="text-sm font-semibold">{group.label}</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {group.tracks.length} matching files · largest file listed first
                  </p>
                </div>
                <div className="divide-y divide-[var(--border-hairline)]">
                  {group.tracks.map((tr, i) => (
                    <div key={tr.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {tr.fileName} {i === 0 ? '· Best quality' : ''}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] font-mono-num">
                          {tr.format} · {(tr.fileSize / (1024 * 1024)).toFixed(2)} MB · {formatTime(tr.duration)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteTrack(tr.id)}
                        className="rounded-full bg-[var(--surface-subtle)] hover:bg-rose-500 hover:text-white px-3.5 py-1.5 text-xs font-medium transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
