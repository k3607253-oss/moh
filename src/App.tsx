/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BarChart3,
  FolderUp,
  Home,
  Library,
  ListMusic,
  Moon,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioLabView } from './components/AudioLabView';
import { HomeView } from './components/HomeView';
import { InsightsView } from './components/InsightsView';
import { LibraryView } from './components/LibraryView';
import { MetadataEditorModal } from './components/MetadataEditorModal';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingModal } from './components/NowPlayingModal';
import { PlaylistsView } from './components/PlaylistsView';
import { SettingsView } from './components/SettingsView';
import { audioEngine } from './services/audioEngine';
import { BUILT_IN_EQ_PRESETS, DEFAULT_APP_SETTINGS, interpolate10To32 } from './services/dspPresets';
import { generateReferenceTracks } from './services/referenceAudio';
import { computeListeningInsights, SYSTEM_SMART_PLAYLISTS } from './services/smartPlaylists';
import {
  appendHistoryEvent,
  buildBackupJson,
  clearAllStorage,
  deleteCustomPreset,
  deletePlaylistRecord,
  deleteTrackRecord,
  getAllHistory,
  getAllPlaylists,
  getAllTracks,
  getArtworkBlob,
  getAudioBlob,
  getCustomPresets,
  getMetaFlag,
  loadSettings,
  saveArtworkBlob,
  saveAudioBlob,
  saveCustomPreset,
  savePlaylist,
  saveSettings,
  saveTrack,
  setMetaFlag,
} from './services/storage';
import type {
  ActiveView,
  AppSettings,
  BackupPayload,
  DspSettings,
  EqPreset,
  ListeningEvent,
  Playlist,
  Track,
} from './types/music';
import { extractPaletteFromImage, getAccessibleAccent, rgbString } from './utils/colorExtract';
import { parseLrc } from './utils/lrcParser';
import { parseAudioFile } from './utils/metadataParser';

const NAV_ITEMS: Array<{ id: ActiveView; label: string; mobileLabel: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
  { id: 'library', label: 'Library', mobileLabel: 'Library', icon: Library },
  { id: 'playlists', label: 'Playlists', mobileLabel: 'Lists', icon: ListMusic },
  { id: 'audiolab', label: 'Audio Lab', mobileLabel: 'DSP', icon: SlidersHorizontal },
  { id: 'insights', label: 'Insights', mobileLabel: 'Stats', icon: BarChart3 },
  { id: 'settings', label: 'Settings', mobileLabel: 'More', icon: SettingsIcon },
];

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>(SYSTEM_SMART_PLAYLISTS);
  const [history, setHistory] = useState<ListeningEvent[]>([]);
  const [presets, setPresets] = useState<EqPreset[]>(BUILT_IN_EQ_PRESETS);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);

  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [nowPlayingInitialTab, setNowPlayingInitialTab] = useState<'art' | 'lyrics' | 'queue'>('art');
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  // Refs for audio engine callbacks avoiding stale closures
  const queueRef = useRef<Track[]>([]);
  const currentIndexRef = useRef(-1);
  const settingsRef = useRef(settings);
  const sessionStartRef = useRef<{ trackId: string; startedAt: number; accumulatedSec: number } | null>(null);

  queueRef.current = queue;
  currentIndexRef.current = currentIndex;
  settingsRef.current = settings;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Resolve effective dark mode
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isDark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] ?? null : tracks[0] ?? null;

  // Dynamic artwork-derived accent color CSS variables
  const accentRgb = useMemo<[number, number, number]>(
    () => getAccessibleAccent(currentTrack?.palette, isDark),
    [currentTrack?.palette, isDark]
  );
  const secondaryRgb = useMemo<[number, number, number]>(
    () => currentTrack?.palette?.secondary ?? [99, 102, 241],
    [currentTrack?.palette]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent-rgb', rgbString(accentRgb));
    root.style.setProperty('--accent-secondary-rgb', rgbString(secondaryRgb));
  }, [accentRgb, secondaryRgb]);

  // Flush listening session event to IndexedDB history
  const commitListeningSession = useCallback(async (completed = false) => {
    const sess = sessionStartRef.current;
    if (!sess) return;
    const elapsed = Math.min(3600, Math.round((Date.now() - sess.startedAt) / 1000));
    if (elapsed >= 4) {
      const ev: ListeningEvent = {
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        trackId: sess.trackId,
        timestamp: Date.now(),
        listenedSeconds: elapsed,
        completed,
      };
      setHistory((prev) => [ev, ...prev]);
      await appendHistoryEvent(ev).catch(() => undefined);
    }
    sessionStartRef.current = null;
  }, []);

  const playTrackFromQueue = useCallback(
    async (list: Track[], index: number, options: { autoplay?: boolean; useCrossfade?: boolean } = {}) => {
      const target = list[index];
      if (!target) return;

      await commitListeningSession(false);

      const blob = await getAudioBlob(target.id);
      if (!blob) {
        showToast(`Audio file missing for "${target.title}". Re-import it to play.`);
        return;
      }

      setQueue(list);
      setCurrentIndex(index);
      setCurrentTime(0);
      setDuration(target.duration);

      await audioEngine.loadAndPlay(target, blob, {
        autoplay: options.autoplay ?? true,
        useCrossfade: options.useCrossfade ?? false,
      });

      if (options.autoplay !== false) {
        const now = Date.now();
        sessionStartRef.current = { trackId: target.id, startedAt: now, accumulatedSec: 0 };
        setTracks((prev) => {
          const updated = prev.map((t) =>
            t.id === target.id
              ? { ...t, playCount: t.playCount + 1, lastPlayedAt: now }
              : t
          );
          const changed = updated.find((t) => t.id === target.id);
          if (changed) void saveTrack(changed);
          return updated;
        });
      }

      setSettings((prev) => {
        const next = { ...prev, lastTrackId: target.id };
        void saveSettings(next);
        return next;
      });
    },
    [commitListeningSession, showToast]
  );

  const pickNextIndex = useCallback((manual = false): number => {
    const q = queueRef.current;
    const idx = currentIndexRef.current;
    const { repeat, shuffle } = settingsRef.current;
    if (q.length === 0) return -1;

    if (!manual && repeat === 'one') return idx;

    if (shuffle && q.length > 1) {
      let next = idx;
      while (next === idx) {
        next = Math.floor(Math.random() * q.length);
      }
      return next;
    }

    if (idx + 1 < q.length) return idx + 1;
    if (repeat === 'all' || manual) return 0;
    return -1;
  }, []);

  const handleNext = useCallback(
    (manual = true, useCrossfade = false) => {
      const nextIdx = pickNextIndex(manual);
      if (nextIdx >= 0) {
        void playTrackFromQueue(queueRef.current, nextIdx, { autoplay: true, useCrossfade });
      } else {
        setIsPlaying(false);
        audioEngine.pause();
      }
    },
    [pickNextIndex, playTrackFromQueue]
  );

  const handlePrev = useCallback(() => {
    if (audioEngine.getCurrentTime() > 3.5) {
      audioEngine.seek(0);
      return;
    }
    const q = queueRef.current;
    const idx = currentIndexRef.current;
    if (q.length === 0) return;
    const prevIdx = idx - 1 >= 0 ? idx - 1 : q.length - 1;
    void playTrackFromQueue(q, prevIdx, { autoplay: true });
  }, [playTrackFromQueue]);

  // Wire Web Audio engine callbacks once
  useEffect(() => {
    audioEngine.setCallbacks({
      onTimeUpdate: (cur, dur) => {
        setCurrentTime(cur);
        setDuration(dur);
      },
      onTrackEnded: () => {
        void commitListeningSession(true);
        handleNext(false, false);
      },
      onCrossfadeRequest: () => {
        const nextIdx = pickNextIndex(false);
        if (nextIdx >= 0 && nextIdx !== currentIndexRef.current) {
          const nextTrack = queueRef.current[nextIdx];
          void playTrackFromQueue(queueRef.current, nextIdx, { autoplay: true, useCrossfade: true });
          return nextTrack;
        }
        return null;
      },
      onPlayStateChange: (playing) => setIsPlaying(playing),
      onError: (msg) => showToast(msg),
      onNext: () => handleNext(true, false),
      onPrev: () => handlePrev(),
    });
  }, [commitListeningSession, handleNext, handlePrev, pickNextIndex, playTrackFromQueue, showToast]);

  // Poll sleep timer countdown every second while active
  useEffect(() => {
    const id = window.setInterval(() => {
      setSleepRemainingSec(audioEngine.getSleepTimerRemainingSec());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Hydrate full offline database on startup
  useEffect(() => {
    let mounted = true;
    const hydrate = async () => {
      const [loadedSettings, savedTracks, savedPlaylists, savedHistory, savedPresets, seeded] =
        await Promise.all([
          loadSettings(),
          getAllTracks(),
          getAllPlaylists(),
          getAllHistory(),
          getCustomPresets(),
          getMetaFlag('reference_seeded'),
        ]);

      let allTracks = savedTracks;
      if (!seeded && allTracks.length === 0) {
        try {
          allTracks = await generateReferenceTracks();
          await setMetaFlag('reference_seeded', true);
        } catch {
          // Safe fallback if browser blocks OfflineAudioContext
        }
      }

      // Restore object URLs for embedded/edited artwork blobs stored in IndexedDB
      const hydratedTracks = await Promise.all(
        allTracks.map(async (t) => {
          if (t.hasArtworkBlob) {
            const artBlob = await getArtworkBlob(t.id);
            if (artBlob) {
              const url = URL.createObjectURL(artBlob);
              createdObjectUrlsRef.current.push(url);
              return { ...t, artworkUrl: url };
            }
          }
          return t;
        })
      );

      if (!mounted) return;

      const mergedPlaylists = [
        ...SYSTEM_SMART_PLAYLISTS,
        ...savedPlaylists.filter((p) => !p.systemKey),
      ];

      setSettings(loadedSettings);
      audioEngine.applyDspSettings(loadedSettings.dsp);
      audioEngine.setVolume(loadedSettings.volume, loadedSettings.muted);

      setTracks(hydratedTracks);
      setPlaylists(mergedPlaylists);
      setHistory(savedHistory);
      setPresets([...BUILT_IN_EQ_PRESETS, ...savedPresets]);

      if (hydratedTracks.length > 0) {
        setQueue(hydratedTracks);
        const lastIdx = loadedSettings.lastTrackId
          ? hydratedTracks.findIndex((t) => t.id === loadedSettings.lastTrackId)
          : 0;
        const startIdx = lastIdx >= 0 ? lastIdx : 0;
        setCurrentIndex(startIdx);
        setDuration(hydratedTracks[startIdx].duration);
        const blob = await getAudioBlob(hydratedTracks[startIdx].id);
        if (blob) {
          await audioEngine.loadAndPlay(hydratedTracks[startIdx], blob, { autoplay: false });
        }
      }

      setReady(true);
    };

    void hydrate();
    return () => {
      mounted = false;
      createdObjectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Keyboard shortcuts (Space, ArrowLeft/Right, M)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (audioEngine.isPlaying()) audioEngine.pause();
        else void audioEngine.play();
      } else if (e.key === 'ArrowRight' && (e.metaKey || e.ctrlKey)) {
        handleNext(true);
      } else if (e.key === 'ArrowLeft' && (e.metaKey || e.ctrlKey)) {
        handlePrev();
      } else if (e.key.toLowerCase() === 'm') {
        setSettings((prev) => {
          const next = { ...prev, muted: !prev.muted };
          audioEngine.setVolume(next.volume, next.muted);
          void saveSettings(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleNext, handlePrev]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      if (partial.volume !== undefined || partial.muted !== undefined) {
        audioEngine.setVolume(next.volume, next.muted);
      }
      if (partial.dsp) {
        audioEngine.applyDspSettings(next.dsp);
      }
      void saveSettings(next);
      return next;
    });
  }, []);

  const updateDsp = useCallback((nextDsp: DspSettings) => {
    audioEngine.applyDspSettings(nextDsp);
    setSettings((prev) => {
      const next = { ...prev, dsp: nextDsp };
      void saveSettings(next);
      return next;
    });
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (isPlaying) {
      audioEngine.pause();
    } else if (currentIndex < 0 && tracks.length > 0) {
      void playTrackFromQueue(tracks, 0, { autoplay: true });
    } else {
      void audioEngine.play();
    }
  }, [currentTrack, isPlaying, currentIndex, tracks, playTrackFromQueue]);

  const handlePlayTrack = useCallback(
    (track: Track, list?: Track[]) => {
      if (currentTrack?.id === track.id && currentIndex >= 0) {
        handleTogglePlay();
        return;
      }
      const nextList = list && list.length > 0 ? list : tracks;
      const idx = nextList.findIndex((t) => t.id === track.id);
      void playTrackFromQueue(nextList, idx >= 0 ? idx : 0, { autoplay: true });
    },
    [currentTrack?.id, currentIndex, handleTogglePlay, tracks, playTrackFromQueue]
  );

  const handleQueueTrack = useCallback(
    (track: Track) => {
      setQueue((prev) => [...prev, track]);
      showToast(`Added "${track.title}" to queue`);
    },
    [showToast]
  );

  const handleToggleFavorite = useCallback((id: string) => {
    setTracks((prev) => {
      const updated = prev.map((t) => (t.id === id ? { ...t, isFavorite: !t.isFavorite } : t));
      const changed = updated.find((t) => t.id === id);
      if (changed) void saveTrack(changed);
      return updated;
    });
    setQueue((prev) => prev.map((t) => (t.id === id ? { ...t, isFavorite: !t.isFavorite } : t)));
  }, []);

  // Import local audio files (MP3, FLAC, WAV, AAC, OGG, OPUS, ALAC, M4A)
  const importAudioFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const audioFiles = Array.from(fileList).filter((f) => {
        if (f.type.startsWith('audio/')) return true;
        return /\.(mp3|flac|wav|wave|aac|m4a|alac|ogg|oga|opus)$/i.test(f.name);
      });

      if (audioFiles.length === 0) {
        showToast('No supported audio files found.');
        return;
      }

      setImportProgress({ done: 0, total: audioFiles.length });
      const added: Track[] = [];

      for (let i = 0; i < audioFiles.length; i++) {
        const file = audioFiles[i];
        try {
          const parsed = await parseAudioFile(file);
          const id = `trk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

          let artworkUrl: string | undefined;
          let palette: Track['palette'];
          if (parsed.artworkBlob) {
            await saveArtworkBlob(id, parsed.artworkBlob);
            artworkUrl = URL.createObjectURL(parsed.artworkBlob);
            createdObjectUrlsRef.current.push(artworkUrl);
            palette = await extractPaletteFromImage(artworkUrl);
          }

          const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
          const folderPath = relPath.includes('/')
            ? relPath.split('/').slice(0, -1).join('/')
            : 'Local Imports';

          const track: Track = {
            id,
            title: parsed.title || file.name.replace(/\.[^/.]+$/, ''),
            artist: parsed.artist || 'Unknown Artist',
            album: parsed.album || 'Local Imports',
            albumArtist: parsed.albumArtist,
            genre: parsed.genre || 'Unclassified',
            year: parsed.year,
            trackNumber: parsed.trackNumber,
            duration: parsed.duration ?? 0,
            format: parsed.format,
            fileName: file.name,
            folderPath,
            fileSize: file.size,
            sampleRate: parsed.sampleRate,
            bitrate: parsed.bitrate,
            channels: parsed.channels,
            replayGainDb: parsed.replayGainDb,
            waveformPeaks: parsed.waveformPeaks,
            artworkUrl,
            hasArtworkBlob: Boolean(parsed.artworkBlob),
            palette,
            lrcText: parsed.lyrics,
            lyrics: parseLrc(parsed.lyrics),
            isFavorite: false,
            playCount: 0,
            skipCount: 0,
            dateAdded: Date.now(),
          };

          await saveAudioBlob(id, file);
          await saveTrack(track);
          added.push(track);
        } catch {
          // Skip unreadable file safely
        }
        setImportProgress({ done: i + 1, total: audioFiles.length });
      }

      setImportProgress(null);
      if (added.length > 0) {
        setTracks((prev) => [...added, ...prev]);
        setQueue((prev) => (prev.length === 0 ? added : prev));
        if (currentIndexRef.current < 0) {
          void playTrackFromQueue(added, 0, { autoplay: false });
        }
        showToast(`Imported ${added.length} ${added.length === 1 ? 'track' : 'tracks'} to offline library`);
      }
    },
    [playTrackFromQueue, showToast]
  );

  const handleSaveMetadata = useCallback(
    async (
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
    ) => {
      let artworkUrl: string | undefined;
      let palette: Track['palette'];

      if (newCoverBlob) {
        await saveArtworkBlob(trackId, newCoverBlob);
        artworkUrl = URL.createObjectURL(newCoverBlob);
        createdObjectUrlsRef.current.push(artworkUrl);
        palette = await extractPaletteFromImage(artworkUrl);
      }

      const lyrics = parseLrc(updates.lrcText);

      const patchTrack = (t: Track): Track => {
        if (t.id !== trackId) return t;
        return {
          ...t,
          ...updates,
          lyrics,
          ...(artworkUrl ? { artworkUrl, hasArtworkBlob: true, palette } : {}),
        };
      };

      setTracks((prev) => {
        const updated = prev.map(patchTrack);
        const found = updated.find((t) => t.id === trackId);
        if (found) void saveTrack(found);
        return updated;
      });
      setQueue((prev) => prev.map(patchTrack));
      showToast('Metadata updated');
    },
    [showToast]
  );

  const handleDeleteTrack = useCallback(
    async (id: string) => {
      await deleteTrackRecord(id);
      setTracks((prev) => prev.filter((t) => t.id !== id));
      setQueue((prev) => prev.filter((t) => t.id !== id));
      showToast('Removed track from library');
    },
    [showToast]
  );

  const handleCreatePlaylist = useCallback(
    async (data: Omit<Playlist, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = Date.now();
      const playlist: Playlist = {
        ...data,
        id: `pl-${now}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      await savePlaylist(playlist);
      setPlaylists((prev) => [...prev, playlist]);
      showToast(`Created playlist "${playlist.name}"`);
    },
    [showToast]
  );

  const handleDeletePlaylist = useCallback(
    async (id: string) => {
      await deletePlaylistRecord(id);
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
      showToast('Playlist deleted');
    },
    [showToast]
  );

  const handleAddTrackToPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId || p.isSmart || p.trackIds.includes(trackId)) return p;
          const updated = { ...p, trackIds: [...p.trackIds, trackId], updatedAt: Date.now() };
          void savePlaylist(updated);
          return updated;
        })
      );
      showToast('Added track to playlist');
    },
    [showToast]
  );

  const handleRemoveTrackFromPlaylist = useCallback(async (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        const updated = {
          ...p,
          trackIds: p.trackIds.filter((id) => id !== trackId),
          updatedAt: Date.now(),
        };
        void savePlaylist(updated);
        return updated;
      })
    );
  }, []);

  const handleSavePreset = useCallback(
    async (name: string) => {
      const preset: EqPreset = {
        id: `preset-${Date.now()}`,
        name,
        bands10: [...settings.dsp.bands10],
        bands32: [...settings.dsp.bands32],
        bassBoost: settings.dsp.bassBoostDb,
        virtualSurround: settings.dsp.virtualSurround,
        isBuiltIn: false,
      };
      await saveCustomPreset(preset);
      setPresets((prev) => [...prev, preset]);
      updateDsp({ ...settings.dsp, activePresetId: preset.id });
      showToast(`Saved preset "${name}"`);
    },
    [settings.dsp, updateDsp, showToast]
  );

  const handleDeletePreset = useCallback(
    async (id: string) => {
      await deleteCustomPreset(id);
      setPresets((prev) => prev.filter((p) => p.id !== id));
      if (settings.dsp.activePresetId === id) {
        updateDsp({ ...settings.dsp, activePresetId: 'custom' });
      }
    },
    [settings.dsp, updateDsp]
  );

  const handleExportBackup = useCallback(async () => {
    const json = await buildBackupJson(tracks, playlists, history, presets, settings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aurelia-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  }, [tracks, playlists, history, presets, settings, showToast]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text) as BackupPayload;
        if (!data || data.app !== 'Aurelia') {
          showToast('Invalid Aurelia backup file.');
          return;
        }
        if (data.settings) {
          const merged: AppSettings = {
            ...DEFAULT_APP_SETTINGS,
            ...data.settings,
            dsp: {
              ...DEFAULT_APP_SETTINGS.dsp,
              ...(data.settings.dsp ?? {}),
              bands32: data.settings.dsp?.bands32 ?? interpolate10To32(data.settings.dsp?.bands10 ?? new Array(10).fill(0)),
            },
          };
          setSettings(merged);
          audioEngine.applyDspSettings(merged.dsp);
          audioEngine.setVolume(merged.volume, merged.muted);
          await saveSettings(merged);
        }
        if (Array.isArray(data.playlists)) {
          const custom = data.playlists.filter((p) => !p.systemKey);
          for (const pl of custom) await savePlaylist(pl);
          setPlaylists([...SYSTEM_SMART_PLAYLISTS, ...custom]);
        }
        if (Array.isArray(data.presets)) {
          for (const pr of data.presets) await saveCustomPreset(pr);
          setPresets([...BUILT_IN_EQ_PRESETS, ...data.presets]);
        }
        if (Array.isArray(data.trackMetadataOverrides)) {
          const overrideMap = new Map(data.trackMetadataOverrides.map((o) => [o.id, o]));
          setTracks((prev) =>
            prev.map((t) => {
              const ov = overrideMap.get(t.id);
              if (!ov) return t;
              const next: Track = {
                ...t,
                title: ov.title,
                artist: ov.artist,
                album: ov.album,
                genre: ov.genre,
                year: ov.year,
                trackNumber: ov.trackNumber,
                isFavorite: ov.isFavorite,
                playCount: ov.playCount,
                lastPlayedAt: ov.lastPlayedAt,
                lrcText: ov.lrcText,
                lyrics: parseLrc(ov.lrcText),
              };
              void saveTrack(next);
              return next;
            })
          );
        }
        showToast('Backup restored successfully');
      } catch {
        showToast('Could not parse backup file.');
      }
    },
    [showToast]
  );

  const handleRemoveReferenceTracks = useCallback(async () => {
    const refs = tracks.filter((t) => t.isReference);
    for (const r of refs) await deleteTrackRecord(r.id);
    setTracks((prev) => prev.filter((t) => !t.isReference));
    setQueue((prev) => prev.filter((t) => !t.isReference));
    showToast('Removed reference master tracks');
  }, [tracks, showToast]);

  const handleRestoreReferenceTracks = useCallback(async () => {
    const generated = await generateReferenceTracks();
    setTracks((prev) => [...prev, ...generated]);
    if (queue.length === 0) {
      setQueue(generated);
      setCurrentIndex(0);
    }
    showToast('Loaded 4 studio reference tracks');
  }, [queue.length, showToast]);

  const handleResetLibrary = useCallback(async () => {
    audioEngine.pause();
    await clearAllStorage();
    setTracks([]);
    setQueue([]);
    setCurrentIndex(-1);
    setHistory([]);
    setPlaylists(SYSTEM_SMART_PLAYLISTS);
    setPresets(BUILT_IN_EQ_PRESETS);
    setSettings(DEFAULT_APP_SETTINGS);
    showToast('Cleared all local library data');
  }, [showToast]);

  const insights = useMemo(() => computeListeningInsights(tracks, history), [tracks, history]);
  const hasReferenceTracks = tracks.some((t) => t.isReference);

  return (
    <div
      className="relative min-h-screen w-full overflow-x-clip bg-[var(--surface-canvas)] text-[var(--text-primary)] transition-colors duration-300"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFiles) setIsDraggingFiles(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFiles(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFiles(false);
        if (e.dataTransfer.files.length > 0) void importAudioFiles(e.dataTransfer.files);
      }}
    >
      {/* Hidden File & Folder Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.flac,.wav,.aac,.m4a,.alac,.ogg,.opus"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void importAudioFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void importAudioFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Dynamic Ambient Artwork Glow behind entire app canvas */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className={`absolute -top-32 -left-24 h-[520px] w-[520px] rounded-full blur-[140px] transition-colors duration-1000 ${
            isDark ? 'opacity-22' : 'opacity-14'
          } ${!settings.reducedMotion && isPlaying ? 'animate-ambient-drift' : ''}`}
          style={{ backgroundColor: `rgb(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]})` }}
        />
        <div
          className={`absolute bottom-0 right-0 h-[440px] w-[440px] rounded-full blur-[150px] transition-colors duration-1000 ${
            isDark ? 'opacity-16' : 'opacity-10'
          }`}
          style={{ backgroundColor: `rgb(${secondaryRgb[0]}, ${secondaryRgb[1]}, ${secondaryRgb[2]})` }}
        />
      </div>

      {/* Desktop Sidebar Rail */}
      <aside className="hidden lg:flex fixed left-4 top-4 bottom-4 z-20 w-[236px] flex-col justify-between rounded-3xl liquid-glass p-4">
        <div className="space-y-6">
          <div className="px-2 pt-1">
            <span className="font-display text-xl font-semibold tracking-tight whitespace-nowrap">
              Aurelia
            </span>
          </div>

          <nav className="space-y-1" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveView(id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                  style={active ? { backgroundColor: 'var(--accent-color)' } : undefined}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] px-3.5 py-2.5 text-xs font-semibold transition-colors"
          >
            <FolderUp className="h-4 w-4" />
            Import Audio
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
            className="flex w-full items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {isDark ? 'Light mode' : 'Dark mode'}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-20 flex h-14 items-center justify-between gap-4 px-4 liquid-glass border-x-0 border-t-0">
        <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
          Aurelia
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
            aria-label="Toggle color theme"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--surface-subtle)]"
          >
            {isDark ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent-color)' }}
          >
            <FolderUp className="h-3.5 w-3.5" />
            Import
          </button>
        </div>
      </header>

      {/* Main Scrollable Content Canvas */}
      <main className="relative z-10 lg:pl-[268px] lg:pr-6 pt-5 sm:pt-7 pb-[164px] lg:pb-[116px] px-4 sm:px-6 max-w-[1600px]">
        {!ready ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <p className="text-sm text-[var(--text-secondary)]">Initializing audio engine…</p>
          </div>
        ) : activeView === 'home' ? (
          <HomeView
            tracks={tracks}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            insights={insights}
            onPlayTrack={handlePlayTrack}
            onToggleFavorite={handleToggleFavorite}
            onTriggerImport={() => fileInputRef.current?.click()}
            onNavigate={setActiveView}
            onOpenNowPlaying={() => {
              setNowPlayingInitialTab('art');
              setNowPlayingOpen(true);
            }}
          />
        ) : activeView === 'library' ? (
          <LibraryView
            tracks={tracks}
            playlists={playlists}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onPlayTrack={handlePlayTrack}
            onQueueTrack={handleQueueTrack}
            onToggleFavorite={handleToggleFavorite}
            onEditTrack={(t) => setEditingTrack(t)}
            onDeleteTrack={(id) => void handleDeleteTrack(id)}
            onAddTrackToPlaylist={(pid, tid) => void handleAddTrackToPlaylist(pid, tid)}
            onTriggerFileImport={() => fileInputRef.current?.click()}
            onTriggerFolderImport={() => folderInputRef.current?.click()}
          />
        ) : activeView === 'playlists' ? (
          <PlaylistsView
            playlists={playlists}
            tracks={tracks}
            onPlayList={(list, startIdx = 0, shouldShuffle = false) => {
              if (list.length === 0) return;
              const playList = shouldShuffle
                ? [...list].sort(() => Math.random() - 0.5)
                : list;
              void playTrackFromQueue(playList, startIdx, { autoplay: true });
            }}
            onCreatePlaylist={(p) => void handleCreatePlaylist(p)}
            onDeletePlaylist={(id) => void handleDeletePlaylist(id)}
            onRemoveTrackFromPlaylist={(pid, tid) => void handleRemoveTrackFromPlaylist(pid, tid)}
            onExportBackup={() => void handleExportBackup()}
            onImportBackup={(f) => void handleImportBackup(f)}
          />
        ) : activeView === 'audiolab' ? (
          <AudioLabView
            dsp={settings.dsp}
            presets={presets}
            isPlaying={isPlaying}
            isDark={isDark}
            accentRgb={accentRgb}
            onUpdateDsp={updateDsp}
            onSavePreset={(n) => void handleSavePreset(n)}
            onDeletePreset={(id) => void handleDeletePreset(id)}
          />
        ) : activeView === 'insights' ? (
          <InsightsView insights={insights} trackCount={tracks.length} />
        ) : (
          <SettingsView
            settings={settings}
            hasReferenceTracks={hasReferenceTracks}
            onUpdateSettings={updateSettings}
            onExportBackup={() => void handleExportBackup()}
            onImportBackup={(f) => void handleImportBackup(f)}
            onRemoveReferenceTracks={() => void handleRemoveReferenceTracks()}
            onRestoreReferenceTracks={() => void handleRestoreReferenceTracks()}
            onResetLibrary={() => void handleResetLibrary()}
          />
        )}
      </main>

      {/* Persistent Floating Mini Player */}
      <MiniPlayer
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={settings.volume}
        muted={settings.muted}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={() => handleNext(true)}
        onToggleFavorite={() => currentTrack && handleToggleFavorite(currentTrack.id)}
        onVolumeChange={(v) => updateSettings({ volume: v, muted: v === 0 })}
        onToggleMute={() => updateSettings({ muted: !settings.muted })}
        onOpenNowPlaying={(tab = 'art') => {
          setNowPlayingInitialTab(tab);
          setNowPlayingOpen(true);
        }}
        onSeek={(sec) => audioEngine.seek(sec)}
      />

      {/* Mobile Bottom Thumb Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 liquid-glass-strong border-x-0 border-b-0 grid grid-cols-5 items-center h-[64px] pb-safe"
      >
        {NAV_ITEMS.filter((n) => n.id !== 'insights').map(({ id, mobileLabel, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveView(id)}
              className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
                active ? 'text-[var(--accent-color)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} />
              <span className="text-[10px] font-medium tracking-tight">{mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Full-Screen Now Playing Experience */}
      <NowPlayingModal
        isOpen={nowPlayingOpen}
        initialTab={nowPlayingInitialTab}
        track={currentTrack}
        queue={queue}
        currentIndex={currentIndex}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={settings.volume}
        muted={settings.muted}
        shuffle={settings.shuffle}
        repeat={settings.repeat}
        settings={settings}
        sleepRemainingSec={sleepRemainingSec}
        accentRgb={accentRgb}
        secondaryRgb={secondaryRgb}
        onClose={() => setNowPlayingOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={() => handleNext(true)}
        onSeek={(sec) => audioEngine.seek(sec)}
        onToggleShuffle={() => updateSettings({ shuffle: !settings.shuffle })}
        onCycleRepeat={() =>
          updateSettings({
            repeat:
              settings.repeat === 'off' ? 'all' : settings.repeat === 'all' ? 'one' : 'off',
          })
        }
        onToggleFavorite={handleToggleFavorite}
        onVolumeChange={(v) => updateSettings({ volume: v, muted: v === 0 })}
        onToggleMute={() => updateSettings({ muted: !settings.muted })}
        onPlayQueueIndex={(idx) => void playTrackFromQueue(queue, idx, { autoplay: true })}
        onMoveQueueItem={(from, to) => {
          setQueue((prev) => {
            const copy = [...prev];
            const [item] = copy.splice(from, 1);
            copy.splice(to, 0, item);
            if (currentIndex === from) setCurrentIndex(to);
            else if (from < currentIndex && to >= currentIndex) setCurrentIndex((i) => i - 1);
            else if (from > currentIndex && to <= currentIndex) setCurrentIndex((i) => i + 1);
            return copy;
          });
        }}
        onRemoveQueueItem={(idx) => {
          setQueue((prev) => prev.filter((_, i) => i !== idx));
          if (idx < currentIndex) setCurrentIndex((i) => i - 1);
        }}
        onClearQueue={() => {
          if (currentTrack) {
            setQueue([currentTrack]);
            setCurrentIndex(0);
          }
        }}
        onSetSleepTimer={(mins) => {
          audioEngine.setSleepTimer(mins);
          setSleepRemainingSec(mins ? mins * 60 : 0);
          showToast(mins ? `Sleep timer set for ${mins} minutes` : 'Sleep timer cleared');
        }}
        onUpdateSettings={updateSettings}
        onOpenEditor={(t) => setEditingTrack(t)}
        onOpenAudioLab={() => setActiveView('audiolab')}
      />

      {/* Metadata & Lyrics Editor Modal */}
      <MetadataEditorModal
        track={editingTrack}
        onClose={() => setEditingTrack(null)}
        onSave={handleSaveMetadata}
      />

      {/* Drag & Drop Overlay */}
      {isDraggingFiles && (
        <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-md">
          <div className="rounded-3xl border border-dashed border-white/40 bg-white/10 px-12 py-10 text-center text-white">
            <FolderUp className="mx-auto h-10 w-10 mb-3" />
            <p className="font-display text-2xl font-semibold">Drop audio files to import</p>
            <p className="mt-1 text-sm text-white/70">MP3 · FLAC · WAV · AAC · OGG · OPUS · M4A</p>
          </div>
        </div>
      )}

      {/* Import Progress Toast */}
      {importProgress && (
        <div className="fixed top-5 right-5 z-[80] liquid-glass-strong rounded-2xl px-4 py-3 shadow-xl text-xs font-medium">
          Scanning audio {importProgress.done} / {importProgress.total}…
        </div>
      )}

      {/* Transient Feedback Toast */}
      {toast && !importProgress && (
        <div
          role="status"
          className="fixed top-5 right-5 z-[80] liquid-glass-strong rounded-2xl px-4 py-2.5 shadow-xl text-xs font-medium"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
