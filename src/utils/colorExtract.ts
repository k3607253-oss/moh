import type { ColorPalette } from '../types/music';

const DEFAULT_PALETTE: ColorPalette = {
  primary: [76, 132, 232],
  secondary: [110, 108, 224],
  ambient: [30, 56, 108],
};

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function tuneAccent(rgb: [number, number, number], targetL: number): [number, number, number] {
  const [h, s] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const clampedS = Math.min(0.78, Math.max(0.28, s * 1.15));
  return hslToRgb(h, clampedS, targetL);
}

/**
 * Extracts a refined, tasteful dominant + secondary + ambient color palette
 * from an image URL or Blob URL via offscreen canvas pixel clustering.
 */
export async function extractPaletteFromImage(src: string): Promise<ColorPalette> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(DEFAULT_PALETTE);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Quantize into 16-value RGB buckets weighted by saturation & mid-luminance
        const buckets = new Map<string, { r: number; g: number; b: number; weight: number }>();
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;

          const [, s, l] = rgbToHsl(r, g, b);
          if (l < 0.08 || l > 0.92) continue;

          const weight = 0.25 + s * 2.2 + (1 - Math.abs(l - 0.5) * 1.8) * 0.6;
          const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
          const prev = buckets.get(key) ?? { r: 0, g: 0, b: 0, weight: 0 };
          prev.r += r * weight;
          prev.g += g * weight;
          prev.b += b * weight;
          prev.weight += weight;
          buckets.set(key, prev);
        }

        const sorted = Array.from(buckets.values())
          .sort((a, b) => b.weight - a.weight)
          .map((item) => [
            Math.round(item.r / item.weight),
            Math.round(item.g / item.weight),
            Math.round(item.b / item.weight),
          ] as [number, number, number]);

        if (sorted.length === 0) {
          resolve(DEFAULT_PALETTE);
          return;
        }

        const primaryRaw = sorted[0];
        let secondaryRaw = sorted.find((c) => {
          const dr = c[0] - primaryRaw[0];
          const dg = c[1] - primaryRaw[1];
          const db = c[2] - primaryRaw[2];
          return Math.sqrt(dr * dr + dg * dg + db * db) > 65;
        });

        if (!secondaryRaw) {
          const [h, s] = rgbToHsl(primaryRaw[0], primaryRaw[1], primaryRaw[2]);
          secondaryRaw = hslToRgb((h + 0.08) % 1, Math.min(0.65, s), 0.52);
        }

        resolve({
          primary: tuneAccent(primaryRaw, 0.56),
          secondary: tuneAccent(secondaryRaw, 0.48),
          ambient: tuneAccent(primaryRaw, 0.30),
        });
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };
    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = src;
  });
}

export function getAccessibleAccent(palette: ColorPalette | undefined, isDark: boolean): [number, number, number] {
  const base = palette?.primary ?? DEFAULT_PALETTE.primary;
  const [h, s] = rgbToHsl(base[0], base[1], base[2]);
  // Higher luminance in dark mode, deeper richer tone in light mode for crisp readability
  return hslToRgb(h, Math.min(0.82, Math.max(0.32, s)), isDark ? 0.62 : 0.42);
}

export function rgbString(rgb: [number, number, number]): string {
  return `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`;
}
