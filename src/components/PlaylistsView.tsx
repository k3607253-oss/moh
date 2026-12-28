import {
  Download,
  ListMusic,
  Play,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { resolvePlaylistTracks } from '../services/smartPlaylists';
import type { Playlist, SmartPlaylistRule, Track } from '../types/music';
import { formatTime } from '../utils/lrcParser';
import { Artwork } from './Artwork';

interface PlaylistsViewProps {
  playlists: Playlist[];
  tracks: Track[];
  onPlayList: (tracks: Track[], startIdx?: number, shuffle?: boolean) => void;
  onCreatePlaylist: (playlist: Omit<Playlist, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onDeletePlaylist: (id: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export function PlaylistsView({
  playlists,
  tracks,
  onPlayList,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveTrackFromPlaylist,
  onExportBackup,
  onImportBackup,
}: PlaylistsViewProps) {
  const [selectedId, setSelectedId] = useState<string>(playlists[0]?.id ?? '');
  const [showCreate, setShowCreate] = useState(false);
  const [isSmart, setIsSmart] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ruleField, setRuleField] = useState<SmartPlaylistRule['field']>('genre');
  const [ruleOp, setRuleOp] = useState<SmartPlaylistRule['operator']>('contains');
  const [ruleValue, setRuleValue] = useState('');
  const backupInputRef = useRef<HTMLInputElement>(null);

  const selectedPlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedId) ?? playlists[0] ?? null,
    [playlists, selectedId]
  );

  const resolvedTracks = useMemo(
    () => (selectedPlaylist ? resolvePlaylistTracks(selectedPlaylist, tracks) : []),
    [selectedPlaylist, tracks]
  );

  const totalSec = resolvedTracks.reduce((sum, t) => sum + t.duration, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const rules: SmartPlaylistRule[] = isSmart
      ? [
          {
            field: ruleField,
            operator: ruleField === 'isFavorite' ? 'isTrue' : ruleOp,
            value:
              ruleField === 'isFavorite'
                ? true
                : ruleField === 'year' || ruleField === 'playCount' || ruleField === 'duration'
                  ? Number(ruleValue) || 0
                  : ruleValue.trim(),
          },
        ]
      : [];

    onCreatePlaylist({
      name: name.trim(),
      description: description.trim() || (isSmart ? 'Dynamic rule-based playlist' : 'Custom playlist'),
      trackIds: [],
      isSmart,
      rules,
      ruleMatch: 'all',
      sortBy: 'dateAdded',
      sortDir: 'desc',
    });

    setName('');
    setDescription('');
    setRuleValue('');
    setShowCreate(false);
  };

  const generateAutoMix = () => {
    const genres = Array.from(new Set(tracks.map((t) => t.genre).filter(Boolean)));
    const topGenre = genres[0] ?? 'Ambient';
    onCreatePlaylist({
      name: `${topGenre} Flow Mix`,
      description: `Automatically generated mix featuring ${topGenre} and favorite tracks.`,
      trackIds: tracks
        .filter((t) => t.genre === topGenre || t.isFavorite)
        .slice(0, 25)
        .map((t) => t.id),
      isSmart: false,
    });
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Playlists</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {playlists.length} collections · smart rules and offline backup
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportBackup(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-full liquid-glass px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-subtle)] transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            Restore
          </button>
          <button
            type="button"
            onClick={onExportBackup}
            className="flex items-center gap-1.5 rounded-full liquid-glass px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-subtle)] transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Backup
          </button>
          <button
            type="button"
            onClick={generateAutoMix}
            className="flex items-center gap-1.5 rounded-full liquid-glass px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-subtle)] transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto Mix
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
            style={{ backgroundColor: 'var(--accent-color)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            New Playlist
          </button>
        </div>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List */}
        <div className="lg:col-span-4 space-y-2">
          {playlists.map((pl) => {
            const count = resolvePlaylistTracks(pl, tracks).length;
            const active = selectedPlaylist?.id === pl.id;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => setSelectedId(pl.id)}
                className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-colors ${
                  active
                    ? 'liquid-glass-strong ring-1 ring-[var(--accent-color)]'
                    : 'liquid-glass hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                  style={{
                    backgroundColor: pl.isSmart
                      ? 'var(--accent-color)'
                      : 'rgba(100, 116, 139, 0.45)',
                  }}
                >
                  {pl.isSmart ? <Sparkles className="h-4.5 w-4.5" /> : <ListMusic className="h-4.5 w-4.5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{pl.name}</p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {pl.isSmart ? 'Smart' : 'Playlist'} · {count} {count === 1 ? 'track' : 'tracks'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-8">
          {selectedPlaylist ? (
            <div className="rounded-3xl liquid-glass overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] p-6">
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    {selectedPlaylist.isSmart ? 'Smart playlist' : 'Custom playlist'}
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight">
                    {selectedPlaylist.name}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {selectedPlaylist.description}
                  </p>
                  <p className="mt-2 font-mono-num text-xs text-[var(--text-tertiary)]">
                    {resolvedTracks.length} tracks · {formatTime(totalSec)} total
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={resolvedTracks.length === 0}
                    onClick={() => onPlayList(resolvedTracks, 0, false)}
                    className="flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40"
                    style={{ backgroundColor: 'var(--accent-color)' }}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play All
                  </button>
                  <button
                    type="button"
                    disabled={resolvedTracks.length === 0}
                    onClick={() => onPlayList(resolvedTracks, 0, true)}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] disabled:opacity-40"
                    aria-label="Shuffle playlist"
                  >
                    <Shuffle className="h-4 w-4" />
                  </button>
                  {!selectedPlaylist.systemKey && (
                    <button
                      type="button"
                      onClick={() => onDeletePlaylist(selectedPlaylist.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-rose-500 transition-colors"
                      aria-label="Delete playlist"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {resolvedTracks.length === 0 ? (
                <div className="p-12 text-center text-sm text-[var(--text-secondary)]">
                  No tracks match this playlist yet. Add tracks from your Library.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {resolvedTracks.map((tr, idx) => (
                    <div
                      key={`${tr.id}-${idx}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--surface-subtle)] transition-colors"
                    >
                      <span className="w-5 text-center font-mono-num text-xs text-[var(--text-tertiary)]">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPlayList(resolvedTracks, idx, false)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <Artwork
                          src={tr.artworkUrl}
                          alt={tr.album}
                          palette={tr.palette}
                          rounded="rounded-lg"
                          className="h-10 w-10"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{tr.title}</p>
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {tr.artist} · {tr.album}
                          </p>
                        </div>
                      </button>
                      <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                        {formatTime(tr.duration)}
                      </span>
                      {!selectedPlaylist.isSmart && (
                        <button
                          type="button"
                          onClick={() => onRemoveTrackFromPlaylist(selectedPlaylist.id, tr.id)}
                          aria-label="Remove from playlist"
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-rose-500"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Create Playlist Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreate}
            className="liquid-glass-strong w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Create Playlist</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex rounded-full bg-[var(--surface-subtle)] p-1">
              <button
                type="button"
                onClick={() => setIsSmart(false)}
                className={`flex-1 rounded-full py-1.5 text-xs font-medium ${
                  !isSmart ? 'bg-[var(--surface-glass-strong)] shadow-sm' : 'text-[var(--text-secondary)]'
                }`}
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() => setIsSmart(true)}
                className={`flex-1 rounded-full py-1.5 text-xs font-medium ${
                  isSmart ? 'bg-[var(--surface-glass-strong)] shadow-sm' : 'text-[var(--text-secondary)]'
                }`}
              >
                Smart Rule
              </button>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder={isSmart ? 'High-Res Ambient' : 'Evening Focus'}
                className="mt-1 w-full rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Description</span>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note"
                className="mt-1 w-full rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
              />
            </label>

            {isSmart && (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <select
                  value={ruleField}
                  onChange={(e) => setRuleField(e.target.value as SmartPlaylistRule['field'])}
                  className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs outline-none"
                >
                  <option value="genre" className="bg-slate-900 text-white">Genre</option>
                  <option value="artist" className="bg-slate-900 text-white">Artist</option>
                  <option value="format" className="bg-slate-900 text-white">Format</option>
                  <option value="playCount" className="bg-slate-900 text-white">Play count</option>
                  <option value="year" className="bg-slate-900 text-white">Year</option>
                  <option value="isFavorite" className="bg-slate-900 text-white">Is favorite</option>
                </select>
                {ruleField !== 'isFavorite' && (
                  <select
                    value={ruleOp}
                    onChange={(e) => setRuleOp(e.target.value as SmartPlaylistRule['operator'])}
                    className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs outline-none"
                  >
                    <option value="contains" className="bg-slate-900 text-white">Contains</option>
                    <option value="equals" className="bg-slate-900 text-white">Equals</option>
                    <option value="gt" className="bg-slate-900 text-white">Greater than</option>
                    <option value="lt" className="bg-slate-900 text-white">Less than</option>
                  </select>
                )}
                {ruleField !== 'isFavorite' && (
                  <input
                    value={ruleValue}
                    onChange={(e) => setRuleValue(e.target.value)}
                    placeholder="e.g. Ambient, FLAC, 2"
                    className="col-span-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2 text-xs outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-full px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full px-5 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--accent-color)' }}
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
