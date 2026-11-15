import type { PaymentTransaction } from '../types/payment';
import { tr, trValue } from '@/i18n/runtime';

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
        return { label: tr('lib.walletTx.settled'), tone: 'success' };
      case 'REFUNDED':
        return { label: tr('lib.walletTx.refunded'), tone: 'neutral' };
      default:
        return { label: tr('lib.walletTx.held'), tone: 'pending' };
    }
  }
  if (tx.status === 'SUCCESS') return { label: trValue('enums.txStatus', tx.status), tone: 'success' };
  if (tx.status === 'FAILED') return { label: trValue('enums.txStatus', tx.status), tone: 'danger' };
  return { label: trValue('enums.txStatus', tx.status), tone: 'pending' };
}

export const STATUS_TONE_CLASS: Record<StatusTone, string> = {
  success: 'bg-white text-emerald-700 border border-slate-200',
  danger: 'bg-white text-red-700 border border-slate-200',
  pending: 'bg-white text-amber-700 border border-slate-200',
  neutral: 'bg-white text-slate-600 border border-slate-200',
};
