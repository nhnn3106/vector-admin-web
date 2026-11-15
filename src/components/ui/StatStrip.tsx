import React from 'react';
import Link from 'next/link';
import { CountUp } from '@/components/motion/CountUp';

/**
 * Dải số liệu dùng chung (tổng quan admin, chi tiết khuyến mãi…): một khối, các ô chia
 * bằng đường kẻ mảnh, không icon trang trí. Con số dùng font chữ thường với số thẳng cột;
 * màu chỉ xuất hiện khi con số hoặc ghi chú cần người xem làm gì.
 */
export type StatTone = 'neutral' | 'warning' | 'danger';

const NOTE_TONE: Record<StatTone, string> = {
  neutral: 'text-slate-500 dark:text-slate-400',
  warning: 'text-amber-700 dark:text-amber-400',
  danger: 'text-red-700 dark:text-red-400',
};

/** Khu doanh nghiệp chỉ có giao diện sáng: bỏ các lớp dark: (Tailwind đổi theo chế độ tối của máy). */
const light = (className: string, enabled?: boolean) => (enabled ? className.replace(/s*dark:S+/g, '') : className);

const COLS: Record<number, string> = {
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
  5: 'lg:grid-cols-5',
};

export function StatStrip({
  label,
  columns = 4,
  lightOnly,
  children,
}: {
  label: string;
  columns?: 3 | 4 | 5;
  /** Khu doanh nghiệp: luôn nền sáng, không theo chế độ tối của máy. */
  lightOnly?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className={light(`grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x lg:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 ${COLS[columns]}`, lightOnly)}
    >
      {children}
    </section>
  );
}

export function StatItem({
  href,
  label,
  value,
  unit,
  valueTone = 'neutral',
  notes = [],
  lightOnly,
}: {
  /** Có href thì cả ô là link tới trang xử lý con số đó. */
  href?: string;
  label: string;
  value: React.ReactNode;
  unit?: string;
  valueTone?: StatTone;
  notes?: { text: string; tone?: StatTone }[];
  lightOnly?: boolean;
}) {
  const t = (className: string) => light(className, lightOnly);
  const body = (
    <>
      <span className={t('text-sm text-slate-500 dark:text-slate-400')}>{label}</span>
      <span className="flex flex-wrap items-baseline gap-x-1.5">
        <span
          className={t(`text-3xl font-semibold tabular-nums ${
            valueTone === 'danger' ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
          }`)}
        >
          {/* Số nguyên thì đếm lên; chuỗi đã định dạng (tiền, %, '…') in nguyên văn. */}
          {typeof value === 'number' && Number.isInteger(value) ? <CountUp value={value} /> : value}
        </span>
        {unit && <span className={t('text-sm text-slate-500 dark:text-slate-400')}>{unit}</span>}
      </span>
      {notes.map((note) => (
        <span key={note.text} className={t(`text-xs ${NOTE_TONE[note.tone ?? 'neutral']}`)}>
          {note.text}
        </span>
      ))}
    </>
  );
  const className = 'flex min-w-0 flex-col gap-1 px-5 py-4';
  return href ? (
    <Link href={href} className={t(`${className} transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50`)}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
