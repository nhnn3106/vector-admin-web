'use client';

import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { tr } from '@/i18n/runtime';

interface StarRatingProps {
  value: number;
  onChange?: (value: number) => void;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
}

const SIZE = { sm: 'h-3.5 w-3.5', md: 'h-5 w-5', lg: 'h-7 w-7' };
const LABELS = [tr('ui.stars.l1'), tr('ui.stars.l2'), tr('ui.stars.l3'), tr('ui.stars.l4'), tr('ui.stars.l5')];

/** Năm sao — chỉ hiển thị khi không có onChange, chọn được khi có. */
export function StarRating({ value, onChange, size = 'md', disabled = false }: StarRatingProps) {
  const [hovered, setHovered] = useState(0);
  const interactive = Boolean(onChange) && !disabled;
  const shown = interactive && hovered ? hovered : value;

  if (!interactive) {
    return (
      <span className="inline-flex items-center gap-0.5" aria-label={tr('ui.stars.outOfFive', { value })}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`${SIZE[size]} ${star <= shown ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
          />
        ))}
      </span>
    );
  }

  return (
    <div className="inline-flex items-center">
      {/* Không có gap giữa các sao: khoảng cách nằm trong padding của từng nút,
          nên chuột luôn đang ở trên một ngôi sao — không có khe "trống" làm
          nhãn nhảy qua lại khi rê chuột giữa hai sao. */}
      <div
        className="inline-flex items-center"
        role="radiogroup"
        aria-label={tr('ui.stars.rate')}
        onMouseLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} sao — ${LABELS[star - 1]}`}
            title={LABELS[star - 1]}
            onMouseEnter={() => setHovered(star)}
            onFocus={() => setHovered(star)}
            onBlur={() => setHovered(0)}
            onClick={() => onChange?.(star)}
            className="group rounded-md px-1 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Star
              className={`${SIZE[size]} transition-[color,fill,transform] duration-150 group-hover:scale-110 ${star <= shown ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
            />
          </button>
        ))}
      </div>
      {/* Ô nhãn rộng cố định, luôn giữ chỗ: "Tốt" hay "Rất tốt" đều không đẩy hàng sao. */}
      <span className="ml-3 inline-block w-[5.5rem] text-xs font-medium text-slate-500" aria-hidden="true">
        {shown > 0 ? LABELS[shown - 1] : ''}
      </span>
    </div>
  );
}
