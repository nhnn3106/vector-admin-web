'use client';

import React from 'react';
import { vi } from './messages/vi';
import { en } from './messages/en';

export type SupportedLocale = 'vi' | 'en';
type MessageKey = keyof typeof vi;
const catalogs = { vi, en };

const LocaleContext = React.createContext<{
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
} | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = React.useState<SupportedLocale>('vi');
  React.useEffect(() => {
    const stored = localStorage.getItem('vector.locale');
    if (stored === 'vi' || stored === 'en') {
      document.documentElement.lang = stored;
      setLocaleState(stored);
    }
  }, []);
  const setLocale = (next: SupportedLocale) => {
    localStorage.setItem('vector.locale', next);
    document.documentElement.lang = next;
    setLocaleState(next);
  };
  const t = React.useCallback((key: MessageKey, params: Record<string, string | number> = {}) => {
    let message: string = catalogs[locale][key] ?? vi[key];
    for (const [name, value] of Object.entries(params)) message = message.replaceAll(`{${name}}`, String(value));
    return message;
  }, [locale]);
  return <LocaleContext.Provider value={{ locale, setLocale, t }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = React.useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used within LocaleProvider');
  return value;
}
