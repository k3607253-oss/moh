import { Disc3 } from 'lucide-react';
import { useState } from 'react';
import type { ColorPalette } from '../types/music';

interface ArtworkProps {
  src?: string;
  alt: string;
  title?: string;
  palette?: ColorPalette;
  className?: string;
  imgClassName?: string;
  rounded?: string;
}

export function Artwork({
  src,
  alt,
  title,
  palette,
  className = '',
  imgClassName = '',
  rounded = 'rounded-xl',
}: ArtworkProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  const p1 = palette?.primary ?? [64, 108, 192];
  const p2 = palette?.secondary ?? [36, 48, 86];

  return (
    <div
      className={`relative overflow-hidden shrink-0 select-none ${rounded} ${className}`}
      style={{
        background: `linear-gradient(135deg, rgba(${p1[0]}, ${p1[1]}, ${p1[2]}, 0.72), rgba(${p2[0]}, ${p2[1]}, ${p2[2]}, 0.92))`,
      }}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailedSrc(src ?? null)}
          className={`h-full w-full object-cover transition-opacity duration-300 ${imgClassName}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center text-white/80 p-3">
          <Disc3 className="h-1/3 w-1/3 min-h-[20px] min-w-[20px] opacity-80" strokeWidth={1.5} />
          {title && (
            <span className="mt-1.5 max-w-full truncate text-[10px] font-medium tracking-tight opacity-75">
              {title}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
