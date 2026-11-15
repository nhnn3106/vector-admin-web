import { tr } from '@/i18n/runtime';
/** Báo trước khi GPLX / đăng kiểm còn ít ngày hơn mốc này (khớp mốc nhắc 30 ngày của iam-service). */
export const DOCUMENT_EXPIRY_WARNING_DAYS = 30;

export type DocumentExpiryStatus =
  | { tone: 'missing'; label: string }
  | { tone: 'expired'; label: string }
  | { tone: 'soon'; label: string }
  | { tone: 'ok'; label: string };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Đọc hạn GPLX / đăng kiểm dạng dd/MM/yyyy (hoặc "Không thời hạn") như iam-service
 * lưu, để admin thấy ngay giấy tờ đã hết hạn / sắp hết hạn khi duyệt KYC.
 * Giấy tờ còn giá trị hết ngày ghi trên giấy.
 */
export function documentExpiryStatus(raw: string | null | undefined, now: Date = new Date()): DocumentExpiryStatus {
  const text = (raw ?? '').trim();
  if (!text) return { tone: 'missing', label: tr('lib.documentExpiry.missing') };
  if (/không\s*thời\s*hạn/i.test(text.normalize('NFC'))) return { tone: 'ok', label: tr('lib.documentExpiry.noExpiry') };

  const match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return { tone: 'missing', label: tr('lib.documentExpiry.unreadable', { text }) };
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const expiry = new Date(year, month - 1, day);
  if (expiry.getFullYear() !== year || expiry.getMonth() !== month - 1 || expiry.getDate() !== day) {
    return { tone: 'missing', label: tr('lib.documentExpiry.unreadable', { text }) };
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round((expiry.getTime() - today.getTime()) / DAY_MS);
  if (daysLeft < 0) return { tone: 'expired', label: tr('lib.documentExpiry.expired') };
  if (daysLeft === 0) return { tone: 'soon', label: tr('lib.documentExpiry.expiresToday') };
  if (daysLeft <= DOCUMENT_EXPIRY_WARNING_DAYS) return { tone: 'soon', label: tr('lib.documentExpiry.daysLeft', { days: daysLeft }) };
  return { tone: 'ok', label: tr('lib.documentExpiry.valid') };
}
