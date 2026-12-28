import type { ListeningEvent, Playlist, SmartPlaylistRule, Track } from '../types/music';

export const SYSTEM_SMART_PLAYLISTS: Playlist[] = [
  {
    id: 'smart-favorites',
    name: 'Favorites',
    description: 'Tracks marked with a heart across your library.',
    trackIds: [],
    isSmart: true,
    systemKey: 'favorites',
    ruleMatch: 'all',
    rules: [{ field: 'isFavorite', operator: 'isTrue', value: true }],
    sortBy: 'lastPlayedAt',
    sortDir: 'desc',
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'smart-most-played',
    name: 'Most Played',
    description: 'Automatically ranked by play count.',
    trackIds: [],
    isSmart: true,
    systemKey: 'most-played',
    ruleMatch: 'all',
    rules: [{ field: 'playCount', operator: 'gt', value: 0 }],
    sortBy: 'playCount',
    sortDir: 'desc',
    limit: 50,
    createdAt: 2,
    updatedAt: 2,
  },
  {
    id: 'smart-lossless',
    name: 'Lossless & Hi-Res',
    description: 'Uncompressed and lossless audio files (FLAC, WAV, ALAC).',
    trackIds: [],
    isSmart: true,
    systemKey: 'lossless',
    ruleMatch: 'any',
    rules: [
      { field: 'format', operator: 'equals', value: 'FLAC' },
      { field: 'format', operator: 'equals', value: 'WAV' },
      { field: 'format', operator: 'equals', value: 'ALAC' },
    ],
    sortBy: 'title',
    sortDir: 'asc',
    createdAt: 3,
    updatedAt: 3,
  },
  {
    id: 'smart-recent',
    name: 'Recently Added',
    description: 'Newest imports ready for first listen.',
    trackIds: [],
    isSmart: true,
    systemKey: 'recent',
    ruleMatch: 'all',
    rules: [],
    sortBy: 'dateAdded',
    sortDir: 'desc',
    limit: 40,
    createdAt: 4,
    updatedAt: 4,
  },
];

function evaluateRule(track: Track, rule: SmartPlaylistRule): boolean {
  const val = track[rule.field];
  switch (rule.operator) {
    case 'isTrue':
      return Boolean(val) === true;
    case 'equals':
      return String(val ?? '').toLowerCase() === String(rule.value ?? '').toLowerCase();
    case 'contains':
      return String(val ?? '').toLowerCase().includes(String(rule.value ?? '').toLowerCase());
    case 'gt':
      return Number(val ?? 0) > Number(rule.value ?? 0);
    case 'lt':
      return Number(val ?? 0) < Number(rule.value ?? 0);
    default:
      return false;
  }
}

export function resolvePlaylistTracks(playlist: Playlist, allTracks: Track[]): Track[] {
  if (!playlist.isSmart) {
    const map = new Map(allTracks.map((t) => [t.id, t]));
    return playlist.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
  }

  const rules = playlist.rules ?? [];
  let matches = allTracks.filter((track) => {
    if (rules.length === 0) return true;
    return playlist.ruleMatch === 'any'
      ? rules.some((r) => evaluateRule(track, r))
      : rules.every((r) => evaluateRule(track, r));
  });

  const sortBy = playlist.sortBy ?? 'dateAdded';
  const dir = playlist.sortDir === 'asc' ? 1 : -1;

  matches = [...matches].sort((a, b) => {
    if (sortBy === 'title' || sortBy === 'artist') {
      return a[sortBy].localeCompare(b[sortBy]) * dir;
    }
    return ((Number(a[sortBy] ?? 0) - Number(b[sortBy] ?? 0)) * dir);
  });

  if (playlist.limit && playlist.limit > 0) {
    matches = matches.slice(0, playlist.limit);
  }
  return matches;
}

export interface DuplicateGroup {
  key: string;
  label: string;
  tracks: Track[];
}

export function findDuplicateTracks(tracks: Track[]): DuplicateGroup[] {
  const groups = new Map<string, Track[]>();
  for (const t of tracks) {
    const normTitle = t.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normArtist = t.artist.toLowerCase().replace(/[^a-z0-9]/g, '');
    const durBucket = Math.round(t.duration / 3) * 3;
    const key = `${normArtist}::${normTitle}::${durBucket}`;
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  }

  return Array.from(groups.entries())
    .filter(([, list]) => list.length > 1)
    .map(([key, list]) => ({
      key,
      label: `${list[0].title} — ${list[0].artist}`,
      tracks: list.sort((a, b) => b.fileSize - a.fileSize),
    }));
}

export function getRecommendedTracks(tracks: Track[], limit = 8): Track[] {
  if (tracks.length === 0) return [];
  const genreAffinity = new Map<string, number>();
  const artistAffinity = new Map<string, number>();

  for (const t of tracks) {
    const score = t.playCount * 2 + (t.isFavorite ? 5 : 0);
    genreAffinity.set(t.genre, (genreAffinity.get(t.genre) ?? 0) + score);
    artistAffinity.set(t.artist, (artistAffinity.get(t.artist) ?? 0) + score);
  }

  return [...tracks]
    .map((track) => {
      const gScore = genreAffinity.get(track.genre) ?? 0;
      const aScore = artistAffinity.get(track.artist) ?? 0;
      const noveltyBonus = track.playCount === 0 ? 4 : Math.max(0, 3 - track.playCount * 0.4);
      const favBonus = track.isFavorite ? 2 : 0;
      return { track, score: gScore * 0.5 + aScore * 0.6 + noveltyBonus + favBonus };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.track);
}

export interface ListeningInsights {
  todaySeconds: number;
  weekSeconds: number;
  totalPlays: number;
  streakDays: number;
  dailyBars: Array<{ label: string; minutes: number; isToday: boolean }>;
  hourlyCounts: number[]; // 24 buckets
  topGenres: Array<{ genre: string; seconds: number; count: number }>;
  topArtists: Array<{ artist: string; plays: number; tracksCount: number }>;
  formatBreakdown: Array<{ format: string; count: number; isLossless: boolean }>;
}

const LOSSLESS_FORMATS = new Set(['FLAC', 'WAV', 'ALAC', 'AIFF']);

export function computeListeningInsights(tracks: Track[], history: ListeningEvent[]): ListeningInsights {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86400 * 1000;
  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  let todaySeconds = 0;
  let weekSeconds = 0;
  const hourlyCounts = new Array(24).fill(0);
  const genreSec = new Map<string, { seconds: number; count: number }>();
  const activeDays = new Set<string>();

  const dailyTotals = new Map<string, number>();

  for (const ev of history) {
    const dt = new Date(ev.timestamp);
    const dayKey = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
    activeDays.add(dayKey);
    dailyTotals.set(dayKey, (dailyTotals.get(dayKey) ?? 0) + ev.listenedSeconds);

    if (ev.timestamp >= startOfToday) todaySeconds += ev.listenedSeconds;
    if (ev.timestamp >= startOfToday - 6 * dayMs) weekSeconds += ev.listenedSeconds;

    hourlyCounts[dt.getHours()] += Math.max(1, Math.round(ev.listenedSeconds / 30));

    const tr = trackMap.get(ev.trackId);
    if (tr) {
      const prev = genreSec.get(tr.genre) ?? { seconds: 0, count: 0 };
      prev.seconds += ev.listenedSeconds;
      prev.count += 1;
      genreSec.set(tr.genre, prev);
    }
  }

  // Fallback genre representation from library play counts when history is freshly initialized
  if (genreSec.size === 0) {
    for (const t of tracks) {
      const prev = genreSec.get(t.genre) ?? { seconds: 0, count: 0 };
      prev.seconds += t.playCount * Math.max(15, Math.round(t.duration));
      prev.count += Math.max(1, t.playCount);
      genreSec.set(t.genre, prev);
    }
  }

  // 7-day rolling bars
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dailyBars: ListeningInsights['dailyBars'] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(startOfToday - i * dayMs);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    dailyBars.push({
      label: dayNames[d.getDay()],
      minutes: Math.round((dailyTotals.get(key) ?? 0) / 60 * 10) / 10,
      isToday: i === 0,
    });
  }

  // Streak calculation
  let streakDays = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(startOfToday - i * dayMs);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (activeDays.has(key)) {
      streakDays++;
    } else if (i > 0) {
      break;
    }
  }

  const artistMap = new Map<string, { plays: number; tracksCount: number }>();
  const formatMap = new Map<string, number>();
  let totalPlays = 0;

  for (const t of tracks) {
    totalPlays += t.playCount;
    const prevA = artistMap.get(t.artist) ?? { plays: 0, tracksCount: 0 };
    prevA.plays += t.playCount;
    prevA.tracksCount += 1;
    artistMap.set(t.artist, prevA);

    formatMap.set(t.format, (formatMap.get(t.format) ?? 0) + 1);
  }

  return {
    todaySeconds,
    weekSeconds,
    totalPlays,
    streakDays,
    dailyBars,
    hourlyCounts,
    topGenres: Array.from(genreSec.entries())
      .map(([genre, v]) => ({ genre, ...v }))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 6),
    topArtists: Array.from(artistMap.entries())
      .map(([artist, v]) => ({ artist, ...v }))
      .sort((a, b) => b.plays - a.plays || b.tracksCount - a.tracksCount)
      .slice(0, 6),
    formatBreakdown: Array.from(formatMap.entries())
      .map(([format, count]) => ({
        format,
        count,
        isLossless: LOSSLESS_FORMATS.has(format.toUpperCase()),
      }))
      .sort((a, b) => b.count - a.count),
  };
}
