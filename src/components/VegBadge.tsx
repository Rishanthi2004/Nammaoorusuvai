import type { DietaryType } from '../types';

interface VegBadgeProps {
  type: DietaryType;
}

export function VegBadge({ type }: VegBadgeProps) {
  const isVeg = type === 'veg';

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
        isVeg ? 'text-[#15803D]' : 'text-[#BE123C]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border ${
          isVeg ? 'border-[#15803D] bg-[#ECFDF3]' : 'border-[#BE123C] bg-[#FFF1F2]'
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            isVeg ? 'bg-[#15803D]' : 'bg-[#BE123C]'
          }`}
        />
      </span>
      <span>{isVeg ? 'Veg' : 'Non-Veg'}</span>
    </span>
  );
}
