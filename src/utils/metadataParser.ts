export interface ParsedAudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  genre?: string;
  year?: number;
  trackNumber?: number;
  lyrics?: string;
  artworkBlob?: Blob;
  format: string;
  duration?: number;
  sampleRate?: number;
  channels?: number;
  bitrate?: number;
  replayGainDb?: number;
  waveformPeaks: number[];
}

function readSyncsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function decodeText(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 0) return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0+$/g, '').trim();
    if (encoding === 1) return new TextDecoder('utf-16').decode(bytes).replace(/\0+$/g, '').trim();
    if (encoding === 2) return new TextDecoder('utf-16be').decode(bytes).replace(/\0+$/g, '').trim();
    return new TextDecoder('utf-8').decode(bytes).replace(/\0+$/g, '').trim();
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\0+$/g, '').trim();
  }
}

function detectFormat(file: File): string {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'flac') return 'FLAC';
  if (ext === 'wav' || ext === 'wave') return 'WAV';
  if (ext === 'mp3') return 'MP3';
  if (ext === 'ogg' || ext === 'oga') return 'OGG';
  if (ext === 'opus') return 'OPUS';
  if (ext === 'aac') return 'AAC';
  if (ext === 'alac') return 'ALAC';
  if (ext === 'm4a' || ext === 'mp4') return 'M4A';
  if (file.type.includes('flac')) return 'FLAC';
  if (file.type.includes('wav')) return 'WAV';
  if (file.type.includes('ogg')) return 'OGG';
  if (file.type.includes('opus')) return 'OPUS';
  if (file.type.includes('aac')) return 'AAC';
  if (file.type.includes('mp4') || file.type.includes('m4a')) return 'M4A';
  return 'MP3';
}

function parseId3v2(buffer: ArrayBuffer): Partial<ParsedAudioMetadata> {
  const out: Partial<ParsedAudioMetadata> = {};
  if (buffer.byteLength < 10) return out;
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // "ID3"
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return out;

  const majorVersion = view.getUint8(3);
  const tagSize = readSyncsafeInt(view, 6);
  const end = Math.min(buffer.byteLength, 10 + tagSize);

  let offset = 10;
  // Skip extended header if flag bit 6 set
  if ((view.getUint8(5) & 0x40) !== 0 && offset + 4 <= end) {
    const extSize = majorVersion === 4 ? readSyncsafeInt(view, offset) : view.getUint32(offset);
    offset += majorVersion === 4 ? extSize : extSize + 4;
  }

  while (offset + (majorVersion === 2 ? 6 : 10) <= end) {
    let frameId = '';
    let frameSize = 0;
    let headerSize = 10;

    if (majorVersion === 2) {
      headerSize = 6;
      frameId = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2]);
      frameSize = (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5];
    } else {
      frameId = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
      frameSize =
        majorVersion === 4 ? readSyncsafeInt(view, offset + 4) : view.getUint32(offset + 4);
    }

    if (!frameId || frameId.startsWith('\0') || frameSize <= 0) break;
    const dataStart = offset + headerSize;
    const dataEnd = Math.min(end, dataStart + frameSize);
    if (dataStart >= dataEnd) break;

    const frame = bytes.subarray(dataStart, dataEnd);
    const enc = frame[0];

    if (frameId === 'TIT2' || frameId === 'TT2') {
      out.title = decodeText(frame.subarray(1), enc);
    } else if (frameId === 'TPE1' || frameId === 'TP1') {
      out.artist = decodeText(frame.subarray(1), enc);
    } else if (frameId === 'TPE2' || frameId === 'TP2') {
      out.albumArtist = decodeText(frame.subarray(1), enc);
    } else if (frameId === 'TALB' || frameId === 'TAL') {
      out.album = decodeText(frame.subarray(1), enc);
    } else if (frameId === 'TCON' || frameId === 'TCO') {
      const rawGenre = decodeText(frame.subarray(1), enc);
      out.genre = rawGenre.replace(/^\(\d+\)\s*/, '').trim() || rawGenre;
    } else if (frameId === 'TYER' || frameId === 'TDRC' || frameId === 'TYE') {
      const yr = parseInt(decodeText(frame.subarray(1), enc).slice(0, 4), 10);
      if (yr >= 1900 && yr <= 2100) out.year = yr;
    } else if (frameId === 'TRCK' || frameId === 'TRK') {
      const trk = parseInt(decodeText(frame.subarray(1), enc).split('/')[0], 10);
      if (trk > 0) out.trackNumber = trk;
    } else if (frameId === 'USLT') {
      // enc (1) + lang (3) + description (null terminated) + lyrics
      let pos = 4;
      const isUtf16 = enc === 1 || enc === 2;
      while (pos < frame.length) {
        if (isUtf16) {
          if (frame[pos] === 0 && frame[pos + 1] === 0) {
            pos += 2;
            break;
          }
          pos += 2;
        } else {
          if (frame[pos] === 0) {
            pos += 1;
            break;
          }
          pos += 1;
        }
      }
      if (pos < frame.length) {
        out.lyrics = decodeText(frame.subarray(pos), enc);
      }
    } else if (frameId === 'APIC' || frameId === 'PIC') {
      try {
        let pos = 1;
        let mime = 'image/jpeg';
        if (frameId === 'PIC') {
          const imgType = String.fromCharCode(frame[1], frame[2], frame[3]).toUpperCase();
          mime = imgType === 'PNG' ? 'image/png' : 'image/jpeg';
          pos = 4;
        } else {
          const mimeStart = pos;
          while (pos < frame.length && frame[pos] !== 0) pos++;
          mime = new TextDecoder('iso-8859-1').decode(frame.subarray(mimeStart, pos)) || 'image/jpeg';
          pos += 1;
        }
        pos += 1; // picture type byte
        const isUtf16 = enc === 1 || enc === 2;
        while (pos < frame.length) {
          if (isUtf16) {
            if (frame[pos] === 0 && frame[pos + 1] === 0) {
              pos += 2;
              break;
            }
            pos += 2;
          } else {
            if (frame[pos] === 0) {
              pos += 1;
              break;
            }
            pos += 1;
          }
        }
        if (pos < frame.length) {
          const imageBytes = frame.slice(pos);
          if (imageBytes.byteLength > 100) {
            out.artworkBlob = new Blob([imageBytes], { type: mime });
          }
        }
      } catch {
        // Ignore malformed artwork frames
      }
    }

    offset = dataEnd;
  }

  return out;
}

function parseFlac(buffer: ArrayBuffer): Partial<ParsedAudioMetadata> {
  const out: Partial<ParsedAudioMetadata> = {};
  if (buffer.byteLength < 8) return out;
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // "fLaC"
  if (bytes[0] !== 0x66 || bytes[1] !== 0x4c || bytes[2] !== 0x61 || bytes[3] !== 0x43) return out;

  let offset = 4;
  while (offset + 4 <= buffer.byteLength) {
    const header = bytes[offset];
    const isLast = (header & 0x80) !== 0;
    const type = header & 0x7f;
    const length = (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    const start = offset + 4;
    const end = Math.min(buffer.byteLength, start + length);

    if (type === 4 && start + 8 <= end) {
      // VORBIS_COMMENT (little endian)
      let p = start;
      const vendorLen = view.getUint32(p, true);
      p += 4 + vendorLen;
      if (p + 4 <= end) {
        const count = view.getUint32(p, true);
        p += 4;
        for (let i = 0; i < count && p + 4 <= end; i++) {
          const len = view.getUint32(p, true);
          p += 4;
          if (p + len > end) break;
          const entry = new TextDecoder('utf-8').decode(bytes.subarray(p, p + len));
          p += len;
          const eqIdx = entry.indexOf('=');
          if (eqIdx < 0) continue;
          const key = entry.slice(0, eqIdx).toUpperCase();
          const value = entry.slice(eqIdx + 1).trim();
          if (key === 'TITLE') out.title = value;
          else if (key === 'ARTIST') out.artist = value;
          else if (key === 'ALBUMARTIST') out.albumArtist = value;
          else if (key === 'ALBUM') out.album = value;
          else if (key === 'GENRE') out.genre = value;
          else if (key === 'DATE' || key === 'YEAR') {
            const yr = parseInt(value.slice(0, 4), 10);
            if (yr >= 1900 && yr <= 2100) out.year = yr;
          } else if (key === 'TRACKNUMBER') {
            const trk = parseInt(value.split('/')[0], 10);
            if (trk > 0) out.trackNumber = trk;
          } else if (key === 'LYRICS' || key === 'UNSYNCEDLYRICS') {
            out.lyrics = value;
          }
        }
      }
    } else if (type === 6 && start + 32 <= end) {
      // PICTURE block (big endian)
      try {
        let p = start + 4; // skip picture type
        const mimeLen = view.getUint32(p, false);
        p += 4;
        const mime = new TextDecoder('iso-8859-1').decode(bytes.subarray(p, p + mimeLen)) || 'image/jpeg';
        p += mimeLen;
        const descLen = view.getUint32(p, false);
        p += 4 + descLen + 16; // skip width, height, depth, colors
        const dataLen = view.getUint32(p, false);
        p += 4;
        if (p + dataLen <= end && dataLen > 100) {
          out.artworkBlob = new Blob([bytes.slice(p, p + dataLen)], { type: mime });
        }
      } catch {
        // Skip malformed picture block
      }
    }

    offset = end;
    if (isLast) break;
  }

  return out;
}

function parseMp4(buffer: ArrayBuffer): Partial<ParsedAudioMetadata> {
  const out: Partial<ParsedAudioMetadata> = {};
  if (buffer.byteLength < 16) return out;
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const readStr = (start: number, len: number) =>
    String.fromCharCode(...bytes.subarray(start, Math.min(bytes.length, start + len)));

  // Check ftyp box signature
  if (readStr(4, 4) !== 'ftyp') return out;

  const parseBoxes = (start: number, end: number, depth = 0) => {
    if (depth > 8) return;
    let pos = start;
    while (pos + 8 <= end) {
      let size = view.getUint32(pos, false);
      const name = readStr(pos + 4, 4);
      let headerSize = 8;
      if (size === 1 && pos + 16 <= end) {
        size = Number(view.getBigUint64(pos + 8, false));
        headerSize = 16;
      } else if (size === 0) {
        size = end - pos;
      }
      if (size < headerSize || pos + size > end + 8) break;

      const boxStart = pos + headerSize;
      const boxEnd = Math.min(end, pos + size);

      if (name === 'moov' || name === 'udta' || name === 'ilst') {
        parseBoxes(boxStart, boxEnd, depth + 1);
      } else if (name === 'meta') {
        // meta box has 4-byte version/flags header
        parseBoxes(boxStart + 4, boxEnd, depth + 1);
      } else if (
        name === '\xa9nam' ||
        name === '\xa9ART' ||
        name === '\xa9alb' ||
        name === '\xa9gen' ||
        name === '\xa9day' ||
        name === 'aART' ||
        name === 'trkn' ||
        name === 'covr' ||
        name === '\xa9lyr'
      ) {
        // Find nested 'data' atom
        let dp = boxStart;
        while (dp + 16 <= boxEnd) {
          const dSize = view.getUint32(dp, false);
          const dName = readStr(dp + 4, 4);
          if (dSize < 16 || dp + dSize > boxEnd + 4) break;
          if (dName === 'data') {
            const typeIndicator = view.getUint32(dp + 8, false);
            const payload = bytes.subarray(dp + 16, Math.min(boxEnd, dp + dSize));
            if (name === 'covr') {
              const mime = typeIndicator === 14 ? 'image/png' : 'image/jpeg';
              if (payload.byteLength > 100) {
                out.artworkBlob = new Blob([payload.slice()], { type: mime });
              }
            } else if (name === 'trkn' && payload.length >= 4) {
              out.trackNumber = (payload[2] << 8) | payload[3];
            } else {
              const text = new TextDecoder('utf-8').decode(payload).trim();
              if (name === '\xa9nam') out.title = text;
              else if (name === '\xa9ART') out.artist = text;
              else if (name === 'aART') out.albumArtist = text;
              else if (name === '\xa9alb') out.album = text;
              else if (name === '\xa9gen') out.genre = text;
              else if (name === '\xa9lyr') out.lyrics = text;
              else if (name === '\xa9day') {
                const yr = parseInt(text.slice(0, 4), 10);
                if (yr >= 1900 && yr <= 2100) out.year = yr;
              }
            }
          }
          dp += dSize;
        }
      }

      pos += size;
    }
  };

  parseBoxes(0, buffer.byteLength);
  return out;
}

function guessFromFilename(fileName: string): { title: string; artist?: string } {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  // Strip leading track numbers like "01 - " or "01. "
  const stripped = withoutExt.replace(/^\d{1,3}\s*[-.)]\s*/, '').trim();
  const parts = stripped.split(/\s*[-–—]\s*/);
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim(),
      title: parts.slice(1).join(' - ').trim(),
    };
  }
  return { title: stripped || withoutExt };
}

/**
 * Computes normalized waveform peak envelope (96 buckets) and approximate ReplayGain dB
 * from an AudioBuffer without blocking playback.
 */
export function analyzeAudioBuffer(buffer: AudioBuffer, peakCount = 96): {
  waveformPeaks: number[];
  replayGainDb: number;
} {
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  const totalSamples = left.length;
  const blockSize = Math.max(1, Math.floor(totalSamples / peakCount));

  const peaks: number[] = [];
  let maxPeak = 0.001;
  let sumSq = 0;
  let sampleStep = Math.max(1, Math.floor(totalSamples / 40000));
  let countSq = 0;

  for (let i = 0; i < peakCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 180));
    let bucketPeak = 0;
    for (let j = start; j < end; j += step) {
      const val = (Math.abs(left[j]) + Math.abs(right[j])) * 0.5;
      if (val > bucketPeak) bucketPeak = val;
    }
    peaks.push(bucketPeak);
    if (bucketPeak > maxPeak) maxPeak = bucketPeak;
  }

  for (let i = 0; i < totalSamples; i += sampleStep) {
    const m = (left[i] + right[i]) * 0.5;
    sumSq += m * m;
    countSq++;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, countSq));
  const targetRms = 0.178; // approx -15 dBFS balanced loudness target
  const rawDb = rms > 0.0005 ? 20 * Math.log10(targetRms / rms) : 0;
  const replayGainDb = Math.max(-10, Math.min(8, Math.round(rawDb * 10) / 10));

  const normalized = peaks.map((p) => Math.max(0.12, Math.min(1, p / maxPeak)));
  return { waveformPeaks: normalized, replayGainDb };
}

function generateFallbackWaveform(seedStr: string, count = 96): number[] {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const rand = (seed & 0xffff) / 0xffff;
    const env = Math.sin((i / count) * Math.PI);
    out.push(Math.max(0.16, Math.min(1, 0.25 + env * 0.52 + rand * 0.25)));
  }
  return out;
}

export async function parseAudioFile(file: File): Promise<ParsedAudioMetadata> {
  const format = detectFormat(file);
  const guessed = guessFromFilename(file.name);

  let tagMeta: Partial<ParsedAudioMetadata> = {};
  try {
    // Read header chunk for fast ID3 / FLAC / MP4 metadata extraction (first 2MB)
    const slice = file.slice(0, Math.min(file.size, 2 * 1024 * 1024));
    const headerBuf = await slice.arrayBuffer();
    if (format === 'FLAC') {
      tagMeta = parseFlac(headerBuf);
    } else if (format === 'M4A' || format === 'ALAC' || format === 'AAC') {
      tagMeta = parseMp4(headerBuf);
      if (!tagMeta.title) tagMeta = { ...parseId3v2(headerBuf), ...tagMeta };
    } else {
      tagMeta = parseId3v2(headerBuf);
    }
  } catch {
    // Fallback cleanly to filename parsing
  }

  let duration: number | undefined;
  let sampleRate: number | undefined;
  let channels: number | undefined;
  let replayGainDb = 0;
  let waveformPeaks = generateFallbackWaveform(file.name + file.size);

  // Decode audio for exact duration, sample rate, ReplayGain, and real waveform peaks
  if (file.size <= 45 * 1024 * 1024) {
    try {
      const fullBuf = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(fullBuf.slice(0));
        duration = decoded.duration;
        sampleRate = decoded.sampleRate;
        channels = decoded.numberOfChannels;
        const analysis = analyzeAudioBuffer(decoded, 96);
        waveformPeaks = analysis.waveformPeaks;
        replayGainDb = analysis.replayGainDb;
      } finally {
        await ctx.close().catch(() => undefined);
      }
    } catch {
      // Fallback: get duration via HTMLAudioElement metadata if decodeAudioData unsupported
      duration = await new Promise<number | undefined>((resolve) => {
        const url = URL.createObjectURL(file);
        const audio = new Audio();
        audio.preload = 'metadata';
        audio.onloadedmetadata = () => {
          const d = Number.isFinite(audio.duration) ? audio.duration : undefined;
          URL.revokeObjectURL(url);
          resolve(d);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(undefined);
        };
        audio.src = url;
      });
    }
  }

  const bitrate =
    duration && duration > 0 ? Math.round((file.size * 8) / duration / 1000) : undefined;

  return {
    ...tagMeta,
    title: tagMeta.title || guessed.title,
    artist: tagMeta.artist || guessed.artist || 'Unknown Artist',
    album: tagMeta.album || 'Single & Local Imports',
    genre: tagMeta.genre || 'Unclassified',
    format,
    duration,
    sampleRate,
    channels,
    bitrate,
    replayGainDb,
    waveformPeaks,
  };
}
