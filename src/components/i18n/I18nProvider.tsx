'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { activeLocale, activeMessages, TIME_ZONE, tr } from '@/i18n/runtime';

const subscribe = () => () => {};

/**
 * Cấp bộ chữ cho `useTranslations`. Ngôn ngữ chỉ biết được ở trình duyệt (cookie), nên
 * HTML dựng sẵn không chứa nội dung trang: nếu dựng sẵn bằng tiếng Việt thì người chọn
 * tiếng Anh sẽ bị lệch khi hydrate. Mọi trang sau đăng nhập vốn đã chờ AuthGuard ở client.
 */
export function I18nProvider({ children }: { children: React.ReactNode }) {
  const isClient = useSyncExternalStore(subscribe, () => true, () => false);

  useEffect(() => {
    document.documentElement.lang = activeLocale;
    document.title = tr('common.meta.title');
  }, []);

  if (!isClient) return null;
  return (
    <NextIntlClientProvider locale={activeLocale} messages={activeMessages} timeZone={TIME_ZONE}>
      {children}
    </NextIntlClientProvider>
  );
}
