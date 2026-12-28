import { useEffect, useRef } from 'react';
import { audioEngine } from '../services/audioEngine';
import type { VisualizerMode } from '../types/music';

interface LiveVisualizerProps {
  mode: VisualizerMode;
  isPlaying: boolean;
  accentRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  reducedMotion?: boolean;
  className?: string;
}

export function LiveVisualizer({
  mode,
  isPlaying,
  accentRgb,
  secondaryRgb,
  reducedMotion = false,
  className = '',
}: LiveVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode === 'minimal') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const freqData = new Uint8Array(new ArrayBuffer(256));
    const timeData = new Uint8Array(new ArrayBuffer(256));
    const smoothBars = new Float32Array(48);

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

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const hasFreq = isPlaying && !reducedMotion && audioEngine.getFrequencyData(freqData);
      const hasTime = isPlaying && !reducedMotion && audioEngine.getTimeDomainData(timeData);

      const grad = ctx.createLinearGradient(0, 0, rect.width, 0);
      grad.addColorStop(0, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.92)`);
      grad.addColorStop(1, `rgba(${secondaryRgb[0]}, ${secondaryRgb[1]}, ${secondaryRgb[2]}, 0.88)`);

      if (mode === 'bars') {
        const barCount = 44;
        const gap = Math.max(2, rect.width * 0.008);
        const barW = (rect.width - gap * (barCount - 1)) / barCount;
        const midY = rect.height * 0.5;

        ctx.fillStyle = grad;
        for (let i = 0; i < barCount; i++) {
          // Logarithmic-ish mapping so sub-bass and mids feel musical
          const bin = Math.min(freqData.length - 1, Math.floor(Math.pow(i / barCount, 1.55) * 96));
          const raw = hasFreq ? freqData[bin] / 255 : 0.08 + Math.sin(i * 0.45) * 0.03;
          smoothBars[i] += (raw - smoothBars[i]) * (isPlaying ? 0.24 : 0.12);
          const h = Math.max(3, smoothBars[i] * rect.height * 0.9);
          const x = i * (barW + gap);
          const y = midY - h * 0.5;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, h, Math.min(barW / 2, 4));
          ctx.fill();
        }
      } else if (mode === 'wave') {
        ctx.beginPath();
        ctx.lineWidth = 2.25;
        ctx.strokeStyle = grad;
        const points = 128;
        const midY = rect.height * 0.5;
        for (let i = 0; i < points; i++) {
          const idx = Math.floor((i / points) * timeData.length);
          const sample = hasTime ? (timeData[idx] - 128) / 128 : 0;
          const x = (i / (points - 1)) * rect.width;
          const edgeFade = Math.sin((i / (points - 1)) * Math.PI);
          const y = midY + sample * rect.height * 0.44 * edgeFade;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Subtle mirrored translucent fill
        ctx.lineTo(rect.width, midY);
        ctx.lineTo(0, midY);
        ctx.closePath();
        const fillGrad = ctx.createLinearGradient(0, 0, 0, rect.height);
        fillGrad.addColorStop(0, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.18)`);
        fillGrad.addColorStop(0.5, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.04)`);
        fillGrad.addColorStop(1, `rgba(${secondaryRgb[0]}, ${secondaryRgb[1]}, ${secondaryRgb[2]}, 0.16)`);
        ctx.fillStyle = fillGrad;
        ctx.fill();
      } else if (mode === 'radial') {
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const radius = Math.min(rect.width, rect.height) * 0.28;
        const spokes = 48;

        ctx.strokeStyle = grad;
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < spokes; i++) {
          const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2;
          const bin = Math.min(freqData.length - 1, Math.floor(Math.pow(i / spokes, 1.4) * 90));
          const raw = hasFreq ? freqData[bin] / 255 : 0.06;
          smoothBars[i] += (raw - smoothBars[i]) * 0.22;
          const len = 4 + smoothBars[i] * radius * 0.72;

          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
          ctx.lineTo(cx + Math.cos(angle) * (radius + len), cy + Math.sin(angle) * (radius + len));
          ctx.stroke();
        }
      }

      if (isPlaying && !reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [mode, isPlaying, accentRgb, secondaryRgb, reducedMotion]);

  if (mode === 'minimal') return null;

  return (
    <canvas
      ref={canvasRef}
      className={`block w-full ${className}`}
      aria-hidden="true"
    />
  );
}
