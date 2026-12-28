import { useEffect, useRef } from 'react';
import { audioEngine } from '../services/audioEngine';
import type { DspSettings } from '../types/music';

interface EqCurveCanvasProps {
  dsp: DspSettings;
  isPlaying: boolean;
  accentRgb: [number, number, number];
  isDark: boolean;
}

const GRID_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const MIN_FREQ = 20;
const MAX_FREQ = 20000;
const MAX_DB = 15;

export function EqCurveCanvas({ dsp, isPlaying, accentRgb, isDark }: EqCurveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const bins = 180;
    const freqs = new Float32Array(new ArrayBuffer(bins * 4));
    for (let i = 0; i < bins; i++) {
      const t = i / (bins - 1);
      freqs[i] = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, t);
    }
    const fft = new Uint8Array(new ArrayBuffer(512));

    const freqToX = (f: number, w: number) =>
      ((Math.log10(f) - Math.log10(MIN_FREQ)) / (Math.log10(MAX_FREQ) - Math.log10(MIN_FREQ))) * w;

    const dbToY = (db: number, h: number) =>
      h / 2 - (Math.max(-MAX_DB, Math.min(MAX_DB, db)) / MAX_DB) * (h * 0.44);

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }

      const w = rect.width;
      const h = rect.height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)';
      const labelColor = isDark ? 'rgba(255,255,255,0.38)' : 'rgba(15,23,42,0.45)';

      // Horizontal dB lines
      ctx.font = '10px "JetBrains Mono", monospace';
      [-12, -6, 0, 6, 12].forEach((db) => {
        const y = dbToY(db, h);
        ctx.strokeStyle = db === 0 ? (isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.18)') : gridColor;
        ctx.lineWidth = db === 0 ? 1 : 0.75;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();

        ctx.fillStyle = labelColor;
        ctx.textAlign = 'left';
        ctx.fillText(db > 0 ? `+${db}` : `${db}`, 6, y - 3);
      });

      // Vertical frequency grid
      GRID_FREQS.forEach((f) => {
        const x = freqToX(f, w);
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();

        ctx.fillStyle = labelColor;
        ctx.textAlign = 'center';
        const lbl = f >= 1000 ? `${f / 1000}k` : `${f}`;
        ctx.fillText(lbl, x, h - 6);
      });

      // Live FFT spectrum behind EQ curve
      if (isPlaying && audioEngine.getFrequencyData(fft)) {
        const nyquist = 22050;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i < bins; i++) {
          const f = freqs[i];
          const binIdx = Math.min(fft.length - 1, Math.max(0, Math.round((f / nyquist) * fft.length)));
          const amp = fft[binIdx] / 255;
          const x = freqToX(f, w);
          const y = h - amp * h * 0.72;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${isDark ? 0.14 : 0.10})`;
        ctx.fill();
      }

      // Real mathematical BiquadFilterNode frequency response curve
      const curveDb = audioEngine.getEqResponseCurve(freqs);

      ctx.beginPath();
      for (let i = 0; i < bins; i++) {
        const x = freqToX(freqs[i], w);
        const y = dbToY(dsp.eqEnabled ? curveDb[i] : 0, h);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${dsp.eqEnabled ? 1 : 0.4})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Subtle curve fill under/over 0dB line
      const zeroY = dbToY(0, h);
      ctx.lineTo(w, zeroY);
      ctx.lineTo(0, zeroY);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, 0, 0, h);
      fill.addColorStop(0, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${dsp.eqEnabled ? 0.24 : 0.04})`);
      fill.addColorStop(0.5, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.03)`);
      fill.addColorStop(1, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${dsp.eqEnabled ? 0.24 : 0.04})`);
      ctx.fillStyle = fill;
      ctx.fill();

      if (isPlaying) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [dsp, isPlaying, accentRgb, isDark]);

  return (
    <canvas
      ref={canvasRef}
      className="h-[180px] sm:h-[210px] w-full rounded-2xl bg-[var(--surface-subtle)]"
      aria-label="Live equalizer frequency response curve and spectrum analyzer"
    />
  );
}
