'use client';

import { useLocale, useTranslations } from 'next-intl';
import { LOCALE_COOKIE, type Locale } from '@/i18n/config';

interface LocaleSwitcherProps {
  /** `light`: web doanh nghiệp và trang đăng nhập chỉ có giao diện sáng, không theo dark mode của máy. */
  tone?: 'adaptive' | 'light';
  className?: string;
}

const DARK_CLASSES = 'dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';

/** Nút VI/EN — chữ trên nút là ngôn ngữ ĐANG hiển thị, bấm để đổi sang ngôn ngữ kia: ghi cookie rồi tải lại trang; ngôn ngữ được đọc một lần lúc tải (src/i18n/runtime.ts). */
export function LocaleSwitcher({ tone = 'adaptive', className = '' }: LocaleSwitcherProps) {
  const locale = useLocale() as Locale;
  const t = useTranslations('common.locale');
  const next: Locale = locale === 'vi' ? 'en' : 'vi';

  const switchLocale = () => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  };

  return (
    <button
      type="button"
      onClick={switchLocale}
      aria-label={t('switchTo', { language: t(next) })}
      title={t('switchTo', { language: t(next) })}
      className={`flex h-8 min-w-10 items-center justify-center rounded-full border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-600 shadow-sm transition-colors hover:bg-slate-50 ${tone === 'adaptive' ? DARK_CLASSES : ''} ${className}`}
    >
      {locale.toUpperCase()}
    </button>
  );
}
