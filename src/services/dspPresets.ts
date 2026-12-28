import type { AppSettings, DspSettings, EqPreset } from '../types/music';

export const EQ_FREQS_10: number[] = [
  31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
];

export const EQ_LABELS_10: string[] = [
  '31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k',
];

export const EQ_FREQS_32: number[] = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
  800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000,
  12500, 16000, 18000, 20000,
];

export const EQ_LABELS_32: string[] = EQ_FREQS_32.map((f) =>
  f >= 1000 ? `${f / 1000 >= 10 ? Math.round(f / 1000) : (f / 1000).toFixed(f % 1000 === 0 ? 0 : 1)}k` : `${f}`
);

/**
 * Smoothly interpolates a 10-band curve onto 32 ISO third-octave bands (log-frequency domain).
 */
export function interpolate10To32(bands10: number[]): number[] {
  const log10 = EQ_FREQS_10.map((f) => Math.log10(f));
  return EQ_FREQS_32.map((f) => {
    const lf = Math.log10(f);
    if (lf <= log10[0]) return Math.round(bands10[0] * 10) / 10;
    if (lf >= log10[log10.length - 1]) return Math.round(bands10[bands10.length - 1] * 10) / 10;
    for (let i = 0; i < log10.length - 1; i++) {
      if (lf >= log10[i] && lf <= log10[i + 1]) {
        const t = (lf - log10[i]) / (log10[i + 1] - log10[i]);
        const val = bands10[i] + (bands10[i + 1] - bands10[i]) * t;
        return Math.round(val * 10) / 10;
      }
    }
    return 0;
  });
}

/**
 * Downsamples a 32-band curve to 10 representative octave points.
 */
export function downsample32To10(bands32: number[]): number[] {
  const indices = [2, 5, 8, 11, 14, 17, 20, 23, 26, 29];
  return indices.map((idx) => Math.round((bands32[idx] ?? 0) * 10) / 10);
}

export const BUILT_IN_EQ_PRESETS: EqPreset[] = [
  {
    id: 'flat',
    name: 'Flat Reference',
    bands10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bassBoost: 0,
    virtualSurround: 0,
    isBuiltIn: true,
  },
  {
    id: 'studio-warmth',
    name: 'Analog Warmth',
    bands10: [2.5, 2, 1.5, 0.5, -0.5, 0, 0.5, 1.2, 1.8, 1.5],
    bassBoost: 2,
    virtualSurround: 25,
    isBuiltIn: true,
  },
  {
    id: 'deep-bass',
    name: 'Deep Bass',
    bands10: [6.5, 5.5, 3.5, 1, -0.5, -0.5, 0.5, 1.5, 2, 1.5],
    bassBoost: 5,
    virtualSurround: 15,
    isBuiltIn: true,
  },
  {
    id: 'vocal-clarity',
    name: 'Vocal Presence',
    bands10: [-1.5, -1, -0.5, 1, 2.5, 3.5, 3, 2, 1, 0],
    bassBoost: 0,
    virtualSurround: 20,
    isBuiltIn: true,
  },
  {
    id: 'acoustic',
    name: 'Acoustic Hall',
    bands10: [2, 1.5, 1, 0.5, 1.5, 1.5, 2, 2.5, 2, 1.5],
    bassBoost: 1,
    virtualSurround: 40,
    isBuiltIn: true,
  },
  {
    id: 'electronic',
    name: 'Electronic',
    bands10: [5, 4, 1.5, -1, -1.5, 0.5, 2, 3.5, 4.5, 4],
    bassBoost: 3.5,
    virtualSurround: 35,
    isBuiltIn: true,
  },
  {
    id: 'classical',
    name: 'Classical Stage',
    bands10: [1.5, 1, 0.5, 0, -0.5, 0, 1, 2, 2.5, 2],
    bassBoost: 0,
    virtualSurround: 55,
    isBuiltIn: true,
  },
  {
    id: 'late-night',
    name: 'Late Night',
    bands10: [3.5, 2.5, 1, 0, 0.5, 1, 0, -1, -2, -3],
    bassBoost: 2,
    virtualSurround: 15,
    isBuiltIn: true,
  },
];

export const DEFAULT_DSP_SETTINGS: DspSettings = {
  eqEnabled: true,
  eqMode: 10,
  bands10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bands32: new Array(32).fill(0),
  activePresetId: 'flat',
  preampDb: 0,
  bassBoostDb: 0,
  virtualSurround: 0,
  stereoBalance: 0,
  replayGainEnabled: true,
  limiterEnabled: true,
  gaplessEnabled: true,
  crossfadeSeconds: 2.5,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'dark',
  visualizerMode: 'bars',
  vinylMode: false,
  particlesEnabled: true,
  reducedMotion: false,
  swipeGesturesEnabled: true,
  hapticsEnabled: true,
  volume: 0.82,
  muted: false,
  shuffle: false,
  repeat: 'off',
  dsp: DEFAULT_DSP_SETTINGS,
};
