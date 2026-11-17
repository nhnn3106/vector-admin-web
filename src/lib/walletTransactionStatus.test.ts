import { describe, expect, it } from 'vitest';
import type { PaymentTransaction } from '../types/payment';
import { walletTransactionStatus } from './walletTransactionStatus';

const tx = (overrides: Partial<PaymentTransaction>): PaymentTransaction => ({
  id: 1,
  amount: 20_000,
  balanceBefore: null,
  balanceAfter: null,
  referenceId: null,
  referenceType: 'PREPAID_ORDER_HOLD',
  transactionType: 'PAYMENT',
  status: 'PENDING',
  orderId: 'order-1',
  description: 'Prepaid hold for ORD-1',
  referenceCode: null,
  createdAt: '2026-10-11T15:16:45.925Z',
  updatedAt: '2026-10-11T15:16:45.925Z',
  ...overrides,
});

describe('walletTransactionStatus', () => {
  it('dòng giữ phí ship hiện theo kết cục của đơn, không còn PENDING khi đơn đã xong', () => {
    expect(walletTransactionStatus(tx({ holdState: 'SETTLED' }))).toEqual({ label: 'Đã tất toán', tone: 'success' });
    expect(walletTransactionStatus(tx({ holdState: 'REFUNDED' }))).toEqual({ label: 'Đã hoàn', tone: 'neutral' });
    expect(walletTransactionStatus(tx({ holdState: 'HELD' }))).toEqual({ label: 'Đang giữ', tone: 'pending' });
  });

  it('server cũ chưa có holdState thì vẫn là đang giữ', () => {
    expect(walletTransactionStatus(tx({})).label).toBe('Đang giữ');
  });

  it('các dòng khác hiện nhãn theo trạng thái gốc', () => {
    expect(walletTransactionStatus(tx({ status: 'SUCCESS' }))).toEqual({ label: 'Thành công', tone: 'success' });
    expect(walletTransactionStatus(tx({ transactionType: 'WITHDRAWAL', status: 'PENDING' }))).toEqual({
      label: 'Đang xử lý',
      tone: 'pending',
    });
    // Trạng thái lạ từ backend: hiện nguyên giá trị.
    expect(walletTransactionStatus(tx({ transactionType: 'WITHDRAWAL', status: 'ON_HOLD' as never })).label).toBe('ON_HOLD');
    expect(walletTransactionStatus(tx({ transactionType: 'DEPOSIT', status: 'FAILED' })).tone).toBe('danger');
  });
});
