'use client';

import { useLocale } from '@/i18n/LocaleProvider';

export function LocaleSwitcher() {
  const { locale, setLocale } = useLocale();
  return (
    <button type="button" onClick={() => setLocale(locale === 'vi' ? 'en' : 'vi')}
      className="h-9 rounded-full border border-border-strong/30 bg-surface-main px-3 text-xs font-semibold text-slate-600 shadow-lg">
      {locale === 'vi' ? 'EN' : 'VI'}
    </button>
  );
}
