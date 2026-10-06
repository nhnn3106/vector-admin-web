import { describe, expect, it } from 'vitest';
import {
  buildOrderRows,
  buildStatementCsv,
  buildWalletRows,
  formatSignedMoney,
  monthRange,
  ORDER_EXPORT_HEADER,
  todayInVietnam,
  visibleWalletCategories,
  type BusinessStatement,
} from './business-statement';

const balances = (available: number, held = 0) => ({ available, held, total: available + held });

const statement: BusinessStatement = {
  statementNumber: 'BKDS-202610-3F2A9C1B',
  customerId: '3f2a9c1b-0000-4000-8000-000000000000',
  fromDate: '2026-10-01',
  toDate: '2026-10-31',
  timeZone: 'Asia/Ho_Chi_Minh',
  periodStart: '2026-09-30T17:00:00Z',
  periodEnd: '2026-10-31T17:00:00Z',
  generatedAt: '2026-10-06T03:00:00Z',
  periodClosed: false,
  dateBasis: 'FINALIZED_AT',
  currency: 'VND',
  orders: [{
    orderId: 'o1', orderCode: 'ORD-1', createdAt: '2026-10-02T01:00:00Z', finalizedAt: '2026-10-02T05:00:00Z',
    status: 'DELIVERED', serviceType: 'STANDARD', paymentMethod: 'PREPAID', paymentStatus: 'PAID',
    pickupDistrict: 'Quận 1', dropoffDistrict: 'Quận 7', units: 1,
    baseFare: 26000, peakSurcharge: 13000, rainSurcharge: 3000, demandSurcharge: 5000, listPrice: 47000,
    tierDiscount: 2400, voucherDiscount: 0, voucherCode: null, shippingFee: 44600, cancelledBeforePickupShare: 0,
    shippingFeePayer: 'BUSINESS_WALLET', recipientPaidShippingFee: 0, prepaidHeld: 44600, prepaidSettled: 44600,
    prepaidRefunded: 0, failedDeliveryFee: 0, returnFee: 0, walletCharged: 44600, stillHeld: 0,
    codCollected: 0, codCredited: 0, flags: [],
  }],
  orderTotals: {
    orders: 1, delivered: 1, partiallyDelivered: 0, returned: 0, canceled: 0, flaggedOrders: 0,
    baseFare: 26000, peakSurcharge: 13000, rainSurcharge: 3000, demandSurcharge: 5000, listPrice: 47000,
    tierDiscount: 2400, voucherDiscount: 0, shippingFee: 44600, recipientPaidShippingFee: 0, prepaidSettled: 44600,
    prepaidRefunded: 0, failedDeliveryFee: 0, returnFee: 0, walletCharged: 44600, stillHeld: 0, codCollected: 0,
    codCredited: 0,
  },
  inProgress: { orders: 2, prepaidAmount: 30000 },
  wallet: {
    walletFound: true, currency: 'VND', periodStart: '2026-09-30T17:00:00Z', periodEnd: '2026-10-31T17:00:00Z',
    generatedAt: '2026-10-06T03:00:00Z',
    opening: balances(1000000), closing: balances(955400), walletClosing: balances(955400),
    currentWallet: balances(955400), difference: balances(0), unrecordedAdjustments: 0, balanced: true,
    categories: [
      { category: 'TOP_UP', count: 0, amount: 0, availableDelta: 0, heldDelta: 0, totalDelta: 0 },
      { category: 'PREPAID_HOLD', count: 1, amount: 44600, availableDelta: -44600, heldDelta: 44600, totalDelta: 0 },
      { category: 'FEE_SETTLED', count: 1, amount: 44600, availableDelta: 0, heldDelta: -44600, totalDelta: -44600 },
      { category: 'OTHER', count: 0, amount: 0, availableDelta: 0, heldDelta: 0, totalDelta: 0 },
    ],
    movements: [],
  },
  crossCheck: [],
  warnings: ['PERIOD_OPEN'],
};

describe('business statement helpers', () => {
  it('computes calendar month ranges including leap years', () => {
    expect(monthRange('2026-10')).toEqual({ fromDate: '2026-10-01', toDate: '2026-10-31' });
    expect(monthRange('2028-02')).toEqual({ fromDate: '2028-02-01', toDate: '2028-02-29' });
  });

  it('uses the Vietnam calendar day for "today"', () => {
    // 18:00 UTC ngày 30/09 đã là 01:00 ngày 01/10 ở Việt Nam.
    expect(todayInVietnam(new Date('2026-09-30T18:00:00Z'))).toBe('2026-10-01');
  });

  it('formats signed movements', () => {
    expect(formatSignedMoney(44600)).toBe('+44.600đ');
    expect(formatSignedMoney(-13000)).toBe('−13.000đ');
    expect(formatSignedMoney(0)).toBe('0đ');
  });

  it('keeps core wallet categories and hides empty extras', () => {
    expect(visibleWalletCategories(statement.wallet.categories).map((line) => line.category))
      .toEqual(['TOP_UP', 'PREPAID_HOLD', 'FEE_SETTLED']);
  });

  it('builds order export rows with a totals row aligned to the header', () => {
    const rows = buildOrderRows(statement);
    expect(rows[0]).toEqual(ORDER_EXPORT_HEADER);
    expect(rows).toHaveLength(3);
    rows.forEach((row) => expect(row).toHaveLength(ORDER_EXPORT_HEADER.length));
    expect(rows[1][1]).toBe('ORD-1');
    expect(rows[1][13]).toBe(47000);
    expect(rows[2][17]).toBe(44600);
  });

  it('reports the wallet reconciliation result', () => {
    const rows = buildWalletRows(statement);
    expect(rows[1]).toEqual(['Số dư đầu kỳ', null, 1000000, 0, 1000000]);
    expect(rows[rows.length - 1]).toEqual(['Kết quả đối soát', 'Khớp']);
  });

  it('exports one CSV with BOM, the not-a-VAT-invoice note and every section', () => {
    const csv = buildStatementCsv(statement, { companyLegalName: 'Công ty TNHH A, B', taxCode: '0312345678' });
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"Công ty TNHH A, B"');
    expect(csv).toContain('không phải hoá đơn giá trị gia tăng');
    expect(csv).toContain('I. BẢNG KÊ ĐƠN HÀNG (VND)');
    expect(csv).toContain('II. ĐỐI SOÁT VÍ (VND)');
    expect(csv).toContain('III. CHI TIẾT GIAO DỊCH VÍ TRONG KỲ (VND)');
  });
});
