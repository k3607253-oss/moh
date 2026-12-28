import type {
  AppSettings,
  BackupPayload,
  EqPreset,
  ListeningEvent,
  Playlist,
  Track,
} from '../types/music';
import { DEFAULT_APP_SETTINGS } from './dspPresets';

const DB_NAME = 'aurelia_music_db';
const DB_VERSION = 1;

const STORES = {
  TRACKS: 'tracks',
  AUDIO_BLOBS: 'audioBlobs',
  ARTWORK_BLOBS: 'artworkBlobs',
  PLAYLISTS: 'playlists',
  HISTORY: 'history',
  PRESETS: 'presets',
  META: 'meta',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.TRACKS)) {
        db.createObjectStore(STORES.TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.AUDIO_BLOBS)) {
        db.createObjectStore(STORES.AUDIO_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORES.ARTWORK_BLOBS)) {
        db.createObjectStore(STORES.ARTWORK_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORES.PLAYLISTS)) {
        db.createObjectStore(STORES.PLAYLISTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.HISTORY)) {
        db.createObjectStore(STORES.HISTORY, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.PRESETS)) {
        db.createObjectStore(STORES.PRESETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getAllTracks(): Promise<Track[]> {
  const db = await openDb();
  const tx = db.transaction(STORES.TRACKS, 'readonly');
  const rows = await reqToPromise(tx.objectStore(STORES.TRACKS).getAll());
  return (rows as Track[]) ?? [];
}

export async function saveTrack(track: Track): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.TRACKS, 'readwrite');
  // Avoid persisting transient blob: object URLs
  const cleanTrack: Track = {
    ...track,
    artworkUrl: track.artworkUrl?.startsWith('blob:') ? undefined : track.artworkUrl,
  };
  tx.objectStore(STORES.TRACKS).put(cleanTrack);
  await txDone(tx);
}

export async function saveTracksBatch(tracks: Track[]): Promise<void> {
  if (tracks.length === 0) return;
  const db = await openDb();
  const tx = db.transaction(STORES.TRACKS, 'readwrite');
  const store = tx.objectStore(STORES.TRACKS);
  for (const track of tracks) {
    store.put({
      ...track,
      artworkUrl: track.artworkUrl?.startsWith('blob:') ? undefined : track.artworkUrl,
    });
  }
  await txDone(tx);
}

export async function deleteTrackRecord(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORES.TRACKS, STORES.AUDIO_BLOBS, STORES.ARTWORK_BLOBS], 'readwrite');
  tx.objectStore(STORES.TRACKS).delete(id);
  tx.objectStore(STORES.AUDIO_BLOBS).delete(id);
  tx.objectStore(STORES.ARTWORK_BLOBS).delete(id);
  await txDone(tx);
}

export async function saveAudioBlob(trackId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.AUDIO_BLOBS, 'readwrite');
  tx.objectStore(STORES.AUDIO_BLOBS).put(blob, trackId);
  await txDone(tx);
}

export async function getAudioBlob(trackId: string): Promise<Blob | undefined> {
  const db = await openDb();
  const tx = db.transaction(STORES.AUDIO_BLOBS, 'readonly');
  const res = await reqToPromise(tx.objectStore(STORES.AUDIO_BLOBS).get(trackId));
  return res as Blob | undefined;
}

export async function saveArtworkBlob(trackId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.ARTWORK_BLOBS, 'readwrite');
  tx.objectStore(STORES.ARTWORK_BLOBS).put(blob, trackId);
  await txDone(tx);
}

export async function getArtworkBlob(trackId: string): Promise<Blob | undefined> {
  const db = await openDb();
  const tx = db.transaction(STORES.ARTWORK_BLOBS, 'readonly');
  const res = await reqToPromise(tx.objectStore(STORES.ARTWORK_BLOBS).get(trackId));
  return res as Blob | undefined;
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  const db = await openDb();
  const tx = db.transaction(STORES.PLAYLISTS, 'readonly');
  const rows = await reqToPromise(tx.objectStore(STORES.PLAYLISTS).getAll());
  return (rows as Playlist[]) ?? [];
}

export async function savePlaylist(playlist: Playlist): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.PLAYLISTS, 'readwrite');
  tx.objectStore(STORES.PLAYLISTS).put(playlist);
  await txDone(tx);
}

export async function deletePlaylistRecord(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.PLAYLISTS, 'readwrite');
  tx.objectStore(STORES.PLAYLISTS).delete(id);
  await txDone(tx);
}

export async function getAllHistory(): Promise<ListeningEvent[]> {
  const db = await openDb();
  const tx = db.transaction(STORES.HISTORY, 'readonly');
  const rows = await reqToPromise(tx.objectStore(STORES.HISTORY).getAll());
  return ((rows as ListeningEvent[]) ?? []).sort((a, b) => b.timestamp - a.timestamp);
}

export async function appendHistoryEvent(event: ListeningEvent): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.HISTORY, 'readwrite');
  tx.objectStore(STORES.HISTORY).put(event);
  await txDone(tx);
}

export async function getCustomPresets(): Promise<EqPreset[]> {
  const db = await openDb();
  const tx = db.transaction(STORES.PRESETS, 'readonly');
  const rows = await reqToPromise(tx.objectStore(STORES.PRESETS).getAll());
  return (rows as EqPreset[]) ?? [];
}

export async function saveCustomPreset(preset: EqPreset): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.PRESETS, 'readwrite');
  tx.objectStore(STORES.PRESETS).put(preset);
  await txDone(tx);
}

export async function deleteCustomPreset(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.PRESETS, 'readwrite');
  tx.objectStore(STORES.PRESETS).delete(id);
  await txDone(tx);
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORES.META, 'readonly');
    const saved = (await reqToPromise(tx.objectStore(STORES.META).get('settings'))) as Partial<AppSettings> | undefined;
    if (!saved) return DEFAULT_APP_SETTINGS;
    return {
      ...DEFAULT_APP_SETTINGS,
      ...saved,
      dsp: {
        ...DEFAULT_APP_SETTINGS.dsp,
        ...(saved.dsp ?? {}),
      },
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.META, 'readwrite');
  tx.objectStore(STORES.META).put(settings, 'settings');
  await txDone(tx);
}

export async function getMetaFlag(key: string): Promise<boolean> {
  const db = await openDb();
  const tx = db.transaction(STORES.META, 'readonly');
  return Boolean(await reqToPromise(tx.objectStore(STORES.META).get(key)));
}

export async function setMetaFlag(key: string, value: boolean): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.META, 'readwrite');
  tx.objectStore(STORES.META).put(value, key);
  await txDone(tx);
}

export async function buildBackupJson(
  tracks: Track[],
  playlists: Playlist[],
  history: ListeningEvent[],
  presets: EqPreset[],
  settings: AppSettings
): Promise<string> {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: Date.now(),
    app: 'Aurelia',
    settings,
    presets: presets.filter((p) => !p.isBuiltIn),
    playlists,
    history: history.slice(0, 2000),
    trackMetadataOverrides: tracks.map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.album,
      genre: t.genre,
      year: t.year,
      trackNumber: t.trackNumber,
      isFavorite: t.isFavorite,
      playCount: t.playCount,
      lastPlayedAt: t.lastPlayedAt,
      lrcText: t.lrcText,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export async function clearAllStorage(): Promise<void> {
  const db = await openDb();
  const storeNames = Object.values(STORES);
  const tx = db.transaction(storeNames, 'readwrite');
  for (const name of storeNames) {
    tx.objectStore(name).clear();
  }
  await txDone(tx);
}
