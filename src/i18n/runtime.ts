import { createTranslator } from 'next-intl';
import vi from '../../messages/vi.json';
import en from '../../messages/en.json';
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from './config';

/*
 * Ngôn ngữ được chọn ở phía client, một lần lúc tải trang, từ cookie NEXT_LOCALE.
 * Server không đọc cookie nên mọi trang là static và được prefetch: bấm tab không
 * phải chờ server. Đổi ngôn ngữ = ghi cookie rồi tải lại trang (xem LocaleSwitcher),
 * nên trong một lần tải trang ngôn ngữ không bao giờ đổi — `tr` gọi được ở mọi nơi:
 * component, hàm thuần trong src/lib, hằng số ở phạm vi module, toast.
 */
export const TIME_ZONE = 'Asia/Ho_Chi_Minh';

function readLocale(): Locale {
  if (typeof document === 'undefined') return defaultLocale;
  const value = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]+)`))?.[1];
  return isLocale(value) ? value : defaultLocale;
}

export const activeLocale: Locale = readLocale();
// en.json có đúng bộ khoá của vi.json (src/i18n/messages.test.ts) nên dùng chung kiểu.
export const activeMessages: typeof vi = activeLocale === 'en' ? (en as typeof vi) : vi;

/** Dịch theo khoá trong messages/*.json; khoá được kiểm tra lúc biên dịch. */
export const tr = createTranslator({ locale: activeLocale, messages: activeMessages, timeZone: TIME_ZONE });

/**
 * Dịch giá trị do hệ thống trả về (mã trạng thái, loại xe, hạng thành viên...) theo
 * nhóm khoá `prefix`. Giá trị chưa có bản dịch thì trả `fallback` (mặc định: chính nó)
 * thay vì báo lỗi, vì backend có thể thêm giá trị mới trước giao diện.
 */
export function trValue(prefix: string, value: string | null | undefined, fallback?: string): string {
  if (!value) return fallback ?? '';
  const key = `${prefix}.${value}`;
  const translate = tr as unknown as { (key: string): string; has(key: string): boolean };
  return translate.has(key) ? translate(key) : fallback ?? value;
}

/** Locale cho Intl/toLocale*: chữ tháng, thứ theo ngôn ngữ đang chọn; số vẫn kiểu Việt Nam. */
export const dateLocale = activeLocale === 'en' ? 'en-GB' : 'vi-VN';
