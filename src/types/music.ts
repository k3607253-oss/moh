export type RepeatMode = 'off' | 'all' | 'one';
export type ThemeMode = 'dark' | 'light' | 'system';
export type EqBandCount = 10 | 32;
export type VisualizerMode = 'bars' | 'wave' | 'radial' | 'minimal';
export type ActiveView = 'home' | 'library' | 'playlists' | 'audiolab' | 'insights' | 'settings';
export type LibraryTab = 'songs' | 'albums' | 'artists' | 'genres' | 'folders' | 'duplicates';

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface ColorPalette {
  primary: [number, number, number];
  secondary: [number, number, number];
  ambient: [number, number, number];
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArtist?: string;
  genre: string;
  year?: number;
  trackNumber?: number;
  duration: number; // seconds
  format: string; // MP3, FLAC, WAV, AAC, OGG, OPUS, ALAC, M4A
  fileName: string;
  folderPath: string;
  fileSize: number; // bytes
  sampleRate?: number; // Hz
  bitDepth?: number;
  bitrate?: number; // kbps
  channels?: number;
  replayGainDb?: number; // computed loudness offset to target -14 LUFS approx
  waveformPeaks: number[]; // normalized 0..1 array (96 samples)
  artworkUrl?: string; // static asset path or transient object URL
  hasArtworkBlob?: boolean;
  palette?: ColorPalette;
  lrcText?: string;
  lyrics?: LyricLine[];
  isFavorite: boolean;
  playCount: number;
  skipCount: number;
  lastPlayedAt?: number;
  dateAdded: number;
  isReference?: boolean;
  fingerprint?: string; // duplicate detection key
}

export interface SmartPlaylistRule {
  field: 'genre' | 'artist' | 'album' | 'format' | 'year' | 'duration' | 'playCount' | 'isFavorite' | 'dateAdded';
  operator: 'equals' | 'contains' | 'gt' | 'lt' | 'isTrue';
  value: string | number | boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  isSmart: boolean;
  rules?: SmartPlaylistRule[];
  ruleMatch?: 'all' | 'any';
  sortBy?: 'dateAdded' | 'playCount' | 'title' | 'artist' | 'duration' | 'lastPlayedAt';
  sortDir?: 'asc' | 'desc';
  limit?: number;
  createdAt: number;
  updatedAt: number;
  systemKey?: string;
}

export interface ListeningEvent {
  id: string;
  trackId: string;
  timestamp: number;
  listenedSeconds: number;
  completed: boolean;
}

export interface EqPreset {
  id: string;
  name: string;
  bands10: number[]; // dB -12..+12
  bands32?: number[]; // dB -12..+12
  bassBoost: number; // dB 0..12
  virtualSurround: number; // 0..100
  isBuiltIn?: boolean;
}

export interface DspSettings {
  eqEnabled: boolean;
  eqMode: EqBandCount;
  bands10: number[];
  bands32: number[];
  activePresetId: string;
  preampDb: number; // -12..+12
  bassBoostDb: number; // 0..12
  virtualSurround: number; // 0..100
  stereoBalance: number; // -1..+1
  replayGainEnabled: boolean;
  limiterEnabled: boolean;
  gaplessEnabled: boolean;
  crossfadeSeconds: number; // 0..12
}

export interface AppSettings {
  theme: ThemeMode;
  visualizerMode: VisualizerMode;
  vinylMode: boolean;
  particlesEnabled: boolean;
  reducedMotion: boolean;
  swipeGesturesEnabled: boolean;
  hapticsEnabled: boolean;
  volume: number; // 0..1
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  dsp: DspSettings;
  lastTrackId?: string;
  lastPositionSec?: number;
}

export interface BackupPayload {
  version: number;
  exportedAt: number;
  app: string;
  settings: AppSettings;
  presets: EqPreset[];
  playlists: Playlist[];
  history: ListeningEvent[];
  trackMetadataOverrides: Array<{
    id: string;
    title: string;
    artist: string;
    album: string;
    genre: string;
    year?: number;
    trackNumber?: number;
    isFavorite: boolean;
    playCount: number;
    lastPlayedAt?: number;
    lrcText?: string;
  }>;
}
