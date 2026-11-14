// Cấu hình ngôn ngữ dùng chung cho server (request.ts) và client (LocaleSwitcher).
// Không dùng tiền tố URL: ngôn ngữ lưu trong cookie, URL /admin, /dashboard giữ nguyên.
export const locales = ['vi', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'vi';
export const LOCALE_COOKIE = 'NEXT_LOCALE';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value);
}
