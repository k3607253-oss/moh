import type { LyricLine } from '../types/music';

const TIME_TAG_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET_RE = /\[offset:\s*(-?\d+)\s*\]/i;

/**
 * Parses standard synchronized LRC text into chronologically sorted lyric lines.
 * Supports multiple timestamps per line and [offset:+/-ms].
 */
export function parseLrc(lrcText?: string): LyricLine[] {
  if (!lrcText || !lrcText.trim()) return [];

  let offsetSec = 0;
  const offsetMatch = lrcText.match(OFFSET_RE);
  if (offsetMatch) {
    offsetSec = parseInt(offsetMatch[1], 10) / 1000;
  }

  const lines: LyricLine[] = [];
  const rawLines = lrcText.split(/\r?\n/);

  for (const raw of rawLines) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    TIME_TAG_RE.lastIndex = 0;
    while ((match = TIME_TAG_RE.exec(raw)) !== null) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const fracStr = match[3] ?? '0';
      const frac = parseInt(fracStr, 10) / Math.pow(10, fracStr.length);
      timestamps.push(Math.max(0, minutes * 60 + seconds + frac + offsetSec));
    }

    const cleanedText = raw.replace(TIME_TAG_RE, '').trim();
    if (timestamps.length > 0 && cleanedText) {
      for (const time of timestamps) {
        lines.push({ time, text: cleanedText });
      }
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

/**
 * Returns the index of the active lyric line for a given playback time.
 */
export function findActiveLyricIndex(lyrics: LyricLine[] | undefined, currentTime: number): number {
  if (!lyrics || lyrics.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (lyrics[i].time <= currentTime + 0.12) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatDurationLong(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0m';
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m`;
  return `${Math.round(seconds)}s`;
}
