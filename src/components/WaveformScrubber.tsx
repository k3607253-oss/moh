import { useRef, useState } from 'react';
import { formatTime } from '../utils/lrcParser';

interface WaveformScrubberProps {
  peaks: number[];
  currentTime: number;
  duration: number;
  onSeek: (timeSec: number) => void;
  height?: number;
  compact?: boolean;
  className?: string;
}

export function WaveformScrubber({
  peaks,
  currentTime,
  duration,
  onSeek,
  height = 56,
  compact = false,
  className = '',
}: WaveformScrubberProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const safePeaks = peaks && peaks.length > 0 ? peaks : new Array(64).fill(0.4);
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  const ratioFromEvent = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    const ratio = ratioFromEvent(e.clientX);
    setHoverRatio(ratio);
    if (duration > 0) onSeek(ratio * duration);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ratio = ratioFromEvent(e.clientX);
    setHoverRatio(ratio);
    if (isDragging && duration > 0) {
      onSeek(ratio * duration);
    }
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const displayRatio = isDragging && hoverRatio !== null ? hoverRatio : progress;
  const barCount = compact ? 52 : safePeaks.length;
  const sampled: number[] = [];
  for (let i = 0; i < barCount; i++) {
    const idx = Math.floor((i / barCount) * safePeaks.length);
    sampled.push(safePeaks[idx] ?? 0.35);
  }

  return (
    <div className={`relative w-full select-none ${className}`}>
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label="Track playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onSeek(Math.min(duration, currentTime + 5));
          if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 5));
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (!isDragging) setHoverRatio(null);
        }}
        style={{ height }}
        className="group relative flex w-full cursor-pointer items-center gap-[2px] sm:gap-[3px] touch-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-color)] rounded-lg"
      >
        {sampled.map((peak, idx) => {
          const barPos = (idx + 0.5) / barCount;
          const isPlayed = barPos <= displayRatio;
          const isHovered =
            hoverRatio !== null &&
            ((hoverRatio > displayRatio && barPos > displayRatio && barPos <= hoverRatio) ||
              (hoverRatio < displayRatio && barPos >= hoverRatio && barPos < displayRatio));

          const barHeightPct = Math.max(16, Math.round(peak * 94));
          return (
            <div
              key={idx}
              className="flex-1 rounded-full transition-colors duration-100"
              style={{
                height: `${barHeightPct}%`,
                backgroundColor: isPlayed
                  ? 'var(--accent-color)'
                  : isHovered
                    ? 'rgba(var(--accent-rgb), 0.48)'
                    : 'currentColor',
                opacity: isPlayed ? 1 : isHovered ? 0.9 : 0.16,
              }}
            />
          );
        })}

        {hoverRatio !== null && !compact && duration > 0 && (
          <div
            className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded-md bg-black/80 px-2 py-0.5 text-[11px] font-mono-num text-white shadow-sm backdrop-blur-md"
            style={{ left: `${Math.max(6, Math.min(94, hoverRatio * 100))}%` }}
          >
            {formatTime(hoverRatio * duration)}
          </div>
        )}
      </div>
    </div>
  );
}
