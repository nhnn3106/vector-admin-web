import type { PaymentTransaction } from '../types/payment';

export type StatusTone = 'success' | 'danger' | 'pending' | 'neutral';

/**
 * Nhãn trạng thái của một dòng sổ ví doanh nghiệp.
 *
 * Dòng "Giữ tiền phí ship" (PAYMENT PENDING) giữ nguyên PENDING mãi trong DB —
 * tất toán/hoàn ghi dòng riêng, và bảng kê đối soát cần đúng dòng giữ gốc.
 * payment-service điền `holdState` (HELD / SETTLED / REFUNDED) cho dòng giữ để
 * sổ không hiện "PENDING" cho đơn đã xong (OBS-6).
 */
export function walletTransactionStatus(tx: PaymentTransaction): { label: string; tone: StatusTone } {
  if (tx.transactionType === 'PAYMENT' && tx.status === 'PENDING') {
    switch (tx.holdState) {
      case 'SETTLED':
        return { label: 'ĐÃ TẤT TOÁN', tone: 'success' };
      case 'REFUNDED':
        return { label: 'ĐÃ HOÀN', tone: 'neutral' };
      default:
        return { label: 'ĐANG GIỮ', tone: 'pending' };
    }
  }
  if (tx.status === 'SUCCESS') return { label: tx.status, tone: 'success' };
  if (tx.status === 'FAILED') return { label: tx.status, tone: 'danger' };
  return { label: tx.status, tone: 'pending' };
}

export const STATUS_TONE_CLASS: Record<StatusTone, string> = {
  success: 'bg-emerald-50 text-emerald-600',
  danger: 'bg-red-50 text-red-600',
  pending: 'bg-amber-50 text-amber-600',
  neutral: 'bg-slate-100 text-slate-500',
};
