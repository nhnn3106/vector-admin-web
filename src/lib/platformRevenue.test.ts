import { describe, expect, it } from 'vitest';
import {
  buildRevenueXlsx,
  feeRateLabel,
  revenueLabel,
  revenueWaterfall,
  type PlatformRevenueReport,
  type RevenueSummary,
} from './platformRevenue';

const summary: RevenueSummary = {
  grossFare: 690_600,
  promotionSubsidy: 4_500,
  paidFare: 686_100,
  driverShare: 622_116,
  tripRevenue: 63_984,
  withdrawalFees: 5_500,
  totalRevenue: 69_484,
  marginRate: 0.0933,
  orderCount: 42,
  deliveredOrderCount: 42,
  returnedOrderCount: 0,
  tripEntryCount: 42,
  withdrawalCount: 1,
  estimatedEntryCount: 0,
};

describe('revenueWaterfall', () => {
  it('đi từ cước niêm yết tới tổng doanh thu và các bước cộng lại khớp', () => {
    const steps = revenueWaterfall(summary);
    expect(steps.at(-1)).toMatchObject({ label: 'Tổng doanh thu nền tảng', amount: 69_484, total: true });

    const [gross, discount, paid, driver, trip, withdrawal, total] = steps.map((step) => step.amount);
    expect(gross + discount).toBe(paid);
    expect(paid + driver).toBe(trip);
    expect(trip + withdrawal).toBe(total);
  });
});

describe('labels', () => {
  it('diễn giải nhóm và tỉ lệ phí', () => {
    expect(revenueLabel('COD')).toBe('Thu hộ (COD)');
    expect(revenueLabel('UNKNOWN')).toBe('Không rõ');
    expect(revenueLabel(null)).toBe('—');
    expect(feeRateLabel('0.1')).toBe('Phí 10%');
    expect(feeRateLabel('0.075')).toBe('Phí 7.5%');
  });
});

describe('buildRevenueXlsx', () => {
  it('dựng được file .xlsx 4 trang từ báo cáo và chi tiết', async () => {
    const report: PlatformRevenueReport = {
      fromDate: '2026-09-01',
      toDate: '2026-09-30',
      groupBy: 'day',
      generatedAt: '2026-10-10T10:00:00Z',
      summary,
      series: [{ period: '2026-09-23', paidFare: 133_000, driverShare: 119_700, tripRevenue: 13_300, withdrawalFees: 0, totalRevenue: 13_300, orderCount: 4 }],
      breakdowns: { byPaymentMethod: [], byServiceType: [], byFeeRate: [], byOutcome: [] },
      topBusinesses: [{ key: 'biz-1', orderCount: 16, grossFare: 515_000, promotionSubsidy: 0, paidFare: 515_000, driverShare: 463_500, revenue: 51_500, marginRate: 0.1, businessUserId: 'biz-1' }],
      reconciliation: { unmatchedTransferCount: 0, unmatchedTransferAmount: 0, negativeWalletCount: 0, negativeWalletAmount: 0, pendingWithdrawalCount: 0, pendingWithdrawalAmount: 0, driverEscrowHeld: 0 },
    };
    const blob = await buildRevenueXlsx(
      report,
      [{
        occurredAt: '2026-09-23T05:00:00Z', kind: 'TRIP_FEE', orderId: 'o1', orderCode: 'ORD-1', referenceCode: null,
        businessUserId: 'biz-1', driverUserId: 'd1', payerUserId: null, paymentMethod: 'PREPAID', serviceType: 'STANDARD',
        grossFare: 33_000, promotionSubsidy: 0, paidFare: 33_000, feeRate: 0.1, driverShare: 29_700, platformAmount: 3_300, estimated: false,
      }],
      { 'biz-1': 'Vector Demo Business 01' },
    );
    expect(blob.size).toBeGreaterThan(1000);
  });
});
