import { Utensils } from 'lucide-react';
import { useState } from 'react';
import { getCategoryPalette } from '../utils/categoryTheme';

interface DishVisualProps {
  src: string;
  alt: string;
  category?: string;
  className?: string;
}

function getSafeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed;
  } catch {
    return '';
  }
  return '';
}

export function DishVisual({ src, alt, category, className = 'aspect-[4/3]' }: DishVisualProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = getSafeUrl(src);
  const palette = getCategoryPalette(category || 'All');

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center overflow-hidden ${palette.softBg} ${palette.text} ${className}`}
      >
        <Utensils className="h-6 w-6 opacity-85" strokeWidth={1.7} />
        {category && (
          <span className="mt-1.5 text-[11px] font-semibold tracking-wide">
            {category}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`group overflow-hidden ${palette.softBg} ${className}`}>
      <img
        src={safeSrc}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
      />
    </div>
  );
}
