'use client';

import React from 'react';
import { animate } from 'framer-motion';
import { DURATION, EASE_OUT } from '@/lib/motion';

/**
 * Số nguyên đếm từ giá trị cũ lên giá trị mới (lần đầu: từ 0). Ghi thẳng vào
 * textContent nên không render lại React theo từng khung hình; server và lần render
 * đầu vẫn in đúng con số cuối, nên không lệch hydration và không cần JS để đọc được.
 * Bỏ qua khi máy bật "giảm chuyển động".
 */
export function CountUp({ value }: { value: number }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const previous = React.useRef(0);

  React.useEffect(() => {
    const node = ref.current;
    const from = previous.current;
    previous.current = value;
    if (!node || from === value || !Number.isFinite(value)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const controls = animate(from, value, {
      duration: DURATION.slow * 2,
      ease: EASE_OUT,
      onUpdate: (latest) => {
        node.textContent = String(Math.round(latest));
      },
    });
    return () => {
      controls.stop();
      node.textContent = String(value);
    };
  }, [value]);

  return <span ref={ref}>{value}</span>;
}
