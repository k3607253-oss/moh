import { Download, Monitor, Moon, RotateCcw, Sun, Trash2, Upload } from 'lucide-react';
import { useRef } from 'react';
import type { AppSettings, ThemeMode } from '../types/music';

interface SettingsViewProps {
  settings: AppSettings;
  hasReferenceTracks: boolean;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onRemoveReferenceTracks: () => void;
  onRestoreReferenceTracks: () => void;
  onResetLibrary: () => void;
}

export function SettingsView({
  settings,
  hasReferenceTracks,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onRemoveReferenceTracks,
  onRestoreReferenceTracks,
  onResetLibrary,
}: SettingsViewProps) {
  const backupRef = useRef<HTMLInputElement>(null);

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="space-y-6 pb-8 max-w-3xl">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Appearance, playback gestures, performance, and offline storage
        </p>
      </div>

      {/* Appearance */}
      <section className="rounded-3xl liquid-glass p-6 space-y-5">
        <h2 className="font-display text-lg font-semibold">Appearance</h2>
        <div className="flex flex-wrap gap-2">
          {themeOptions.map(({ id, label, icon: Icon }) => {
            const active = settings.theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateSettings({ theme: id })}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                  active ? 'text-white' : 'bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)]'
                }`}
                style={active ? { backgroundColor: 'var(--accent-color)' } : undefined}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="space-y-4 pt-2">
          {[
            {
              label: 'Rotating Vinyl Mode',
              desc: 'Display a spinning vinyl record and tonearm on the Now Playing screen',
              value: settings.vinylMode,
              toggle: () => onUpdateSettings({ vinylMode: !settings.vinylMode }),
            },
            {
              label: 'Ambient Light Particles',
              desc: 'Subtle floating atmospheric dust particles behind album artwork',
              value: settings.particlesEnabled,
              toggle: () => onUpdateSettings({ particlesEnabled: !settings.particlesEnabled }),
            },
            {
              label: 'Reduced Motion (Battery Saver)',
              desc: 'Pauses ambient background animations and live visualizer loops',
              value: settings.reducedMotion,
              toggle: () => onUpdateSettings({ reducedMotion: !settings.reducedMotion }),
            },
            {
              label: 'Swipe Gestures',
              desc: 'Swipe left/right on artwork to skip tracks, swipe down to minimize',
              value: settings.swipeGesturesEnabled,
              toggle: () => onUpdateSettings({ swipeGesturesEnabled: !settings.swipeGesturesEnabled }),
            },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">{item.label}</p>
                <p className="text-xs text-[var(--text-secondary)]">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.value}
                onClick={item.toggle}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  item.value ? '' : 'bg-[var(--border-hairline)]'
                }`}
                style={item.value ? { backgroundColor: 'var(--accent-color)' } : undefined}
              >
                <span
                  className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    item.value ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Library & Backup */}
      <section className="rounded-3xl liquid-glass p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold">Library & Backup</h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          All audio files, extracted ID3/FLAC/MP4 metadata, custom covers, playlists, EQ presets, and
          listening history are persisted locally in IndexedDB so playback continues offline.
        </p>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={onExportBackup}
            className="flex items-center gap-2 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] px-4 py-2 text-xs font-medium transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Export Backup JSON
          </button>

          <input
            ref={backupRef}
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
            onClick={() => backupRef.current?.click()}
            className="flex items-center gap-2 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] px-4 py-2 text-xs font-medium transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            Restore Backup
          </button>

          {hasReferenceTracks ? (
            <button
              type="button"
              onClick={onRemoveReferenceTracks}
              className="flex items-center gap-2 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] px-4 py-2 text-xs font-medium transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Reference Masters
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestoreReferenceTracks}
              className="flex items-center gap-2 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] px-4 py-2 text-xs font-medium transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Load Reference Masters
            </button>
          )}

          <button
            type="button"
            onClick={onResetLibrary}
            className="flex items-center gap-2 rounded-full bg-rose-500/12 text-rose-500 hover:bg-rose-500 hover:text-white px-4 py-2 text-xs font-medium transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All Local Data
          </button>
        </div>
      </section>

      {/* Supported Formats & Capabilities */}
      <section className="rounded-3xl liquid-glass p-6 space-y-2.5">
        <h2 className="font-display text-lg font-semibold">Audio Engine Architecture</h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Dual-deck Web Audio API pipeline with real 10-band and 32-band ISO peaking filters, 78 Hz low-shelf
          bass boost, Mid/Side Haas spatial cross-feed matrix, stereo panner balance, ReplayGain RMS
          normalization, soft brickwall limiter, and MediaSession lock-screen / headset controls.
        </p>
        <p className="text-xs text-[var(--text-tertiary)] leading-relaxed">
          Supported formats depend on browser codecs: MP3, WAV, FLAC, AAC/M4A, OGG, and OPUS are supported
          in modern Chromium browsers; ALAC plays natively in Safari/macOS. Android Auto and native OS
          home-screen widgets require a companion native Kotlin/Media3 build.
        </p>
      </section>
    </div>
  );
}
