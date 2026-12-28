import { ImagePlus, Save, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Track } from '../types/music';
import { Artwork } from './Artwork';

interface MetadataEditorModalProps {
  track: Track | null;
  onClose: () => void;
  onSave: (
    trackId: string,
    updates: {
      title: string;
      artist: string;
      album: string;
      genre: string;
      year?: number;
      trackNumber?: number;
      lrcText?: string;
    },
    newCoverBlob?: Blob
  ) => Promise<void>;
}

export function MetadataEditorModal({ track, onClose, onSave }: MetadataEditorModalProps) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState('');
  const [year, setYear] = useState('');
  const [trackNumber, setTrackNumber] = useState('');
  const [lrcText, setLrcText] = useState('');
  const [coverPreview, setCoverPreview] = useState<string | undefined>(undefined);
  const [coverBlob, setCoverBlob] = useState<Blob | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const lrcInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setArtist(track.artist);
    setAlbum(track.album);
    setGenre(track.genre);
    setYear(track.year ? String(track.year) : '');
    setTrackNumber(track.trackNumber ? String(track.trackNumber) : '');
    setLrcText(track.lrcText ?? '');
    setCoverPreview(track.artworkUrl);
    setCoverBlob(undefined);
  }, [track]);

  useEffect(() => {
    return () => {
      if (coverPreview && coverPreview.startsWith('blob:') && coverBlob) {
        URL.revokeObjectURL(coverPreview);
      }
    };
  }, [coverPreview, coverBlob]);

  if (!track) return null;

  const handleCoverPick = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCoverBlob(file);
    setCoverPreview(url);
  };

  const handleLrcImport = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setLrcText(text);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(
        track.id,
        {
          title: title.trim() || track.title,
          artist: artist.trim() || 'Unknown Artist',
          album: album.trim() || 'Unknown Album',
          genre: genre.trim() || 'Unclassified',
          year: year ? parseInt(year, 10) : undefined,
          trackNumber: trackNumber ? parseInt(trackNumber, 10) : undefined,
          lrcText: lrcText.trim() || undefined,
        },
        coverBlob
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Track Metadata"
    >
      <form
        onSubmit={handleSubmit}
        className="liquid-glass-strong relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Edit Metadata</h2>
            <p className="text-xs text-[var(--text-secondary)] truncate max-w-[360px]">
              {track.fileName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-subtle)] transition-colors"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-subtle">
          <div className="flex flex-col sm:flex-row gap-6">
            {/* Cover Art Uploader */}
            <div className="flex flex-col items-center gap-3 shrink-0">
              <Artwork
                src={coverPreview}
                alt={album}
                title={title}
                palette={track.palette}
                rounded="rounded-2xl"
                className="h-36 w-36 shadow-md"
              />
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleCoverPick(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] px-3.5 py-2 text-xs font-medium transition-colors"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Change cover
              </button>
            </div>

            {/* Metadata Fields */}
            <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="sm:col-span-2 block">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Title</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                  required
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Artist</span>
                <input
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Album</span>
                <input
                  value={album}
                  onChange={(e) => setAlbum(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Genre</span>
                <input
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Year</span>
                  <input
                    type="number"
                    min={1900}
                    max={2100}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[var(--surface-subtle)] px-3 py-2.5 text-sm font-mono-num outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Track #</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={trackNumber}
                    onChange={(e) => setTrackNumber(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[var(--surface-subtle)] px-3 py-2.5 text-sm font-mono-num outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Synchronized LRC Lyrics Editor */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Synchronized Lyrics (LRC format)
              </span>
              <input
                ref={lrcInputRef}
                type="file"
                accept=".lrc,.txt"
                className="hidden"
                onChange={(e) => void handleLrcImport(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => lrcInputRef.current?.click()}
                className="flex items-center gap-1.5 text-xs font-medium text-[var(--accent-color)] hover:underline"
              >
                <Upload className="h-3.5 w-3.5" />
                Import .lrc file
              </button>
            </div>
            <textarea
              value={lrcText}
              onChange={(e) => setLrcText(e.target.value)}
              rows={6}
              placeholder={'[00:00.50]First synchronized lyric line\n[00:06.20]Second line synced to playback'}
              className="w-full rounded-2xl bg-[var(--surface-subtle)] p-3.5 font-mono-num text-xs leading-relaxed outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
            style={{ backgroundColor: 'var(--accent-color)' }}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
