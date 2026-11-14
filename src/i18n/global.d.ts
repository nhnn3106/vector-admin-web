import type messages from '../../messages/vi.json';
import type { Locale } from './config';

// Khoá dịch được kiểm tra lúc biên dịch theo messages/vi.json (bản gốc).
// en.json phải có đúng bộ khoá đó — xem src/i18n/messages.test.ts.
declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
