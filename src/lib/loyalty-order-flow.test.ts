import { describe, expect, it } from 'vitest';
import {
  buildCreateOrderPayload,
  buildQuotePayload,
  formatPriceBreakdown,
  handleCreateOrderError,
  manageSubmissionIdempotency,
  resolveVoucherSelectorState,
  voucherDiscountText,
  voucherServiceMismatch,
  type LoyaltyVoucher,
  type PricingQuoteData,
} from './loyalty-order-flow';

describe('Business Loyalty Create-Order Flow', () => {
  const sampleVouchers: LoyaltyVoucher[] = [
    {
      id: 'v-001',
      code: 'EV-SEP-20',
      enterpriseId: 'ent-123',
      voucherAmount: 15000,
      minimumEligibleBaseShippingFee: 64000,
      historicalAverageBaseShippingFee: 80000,
      expiresAt: '2026-11-02T23:59:59',
      status: 'AVAILABLE',
    },
    {
      id: 'v-002',
      code: 'EV-SEP-30',
      enterpriseId: 'ent-123',
      voucherAmount: 24000,
      minimumEligibleBaseShippingFee: 64000,
      historicalAverageBaseShippingFee: 80000,
      expiresAt: '2026-11-02T23:59:59',
      status: 'AVAILABLE',
    },
  ];

  it('1. no vouchers -> empty state / selector shows empty indicator', () => {
    const state = resolveVoucherSelectorState({
      vouchers: [],
      isLoading: false,
      error: null,
      selectedVoucherId: null,
    });
    expect(state.isEmpty).toBe(true);
    expect(state.count).toBe(0);
    expect(state.selectedVoucher).toBeNull();
  });

  it('2. vouchers fetched successfully populates available list', () => {
    const state = resolveVoucherSelectorState({
      vouchers: sampleVouchers,
      isLoading: false,
      error: null,
      selectedVoucherId: null,
    });
    expect(state.isEmpty).toBe(false);
    expect(state.count).toBe(2);
    expect(state.shouldRenderSelector).toBe(true);
  });

  it('3. select voucher resolves selected voucher details', () => {
    const state = resolveVoucherSelectorState({
      vouchers: sampleVouchers,
      isLoading: false,
      error: null,
      selectedVoucherId: 'v-001',
    });
    expect(state.selectedVoucher).not.toBeNull();
    expect(state.selectedVoucher?.code).toBe('EV-SEP-20');
    expect(state.selectedVoucher?.voucherAmount).toBe(15000);
  });

  it('4. remove voucher clears selected voucher', () => {
    const state = resolveVoucherSelectorState({
      vouchers: sampleVouchers,
      isLoading: false,
      error: null,
      selectedVoucherId: null,
    });
    expect(state.selectedVoucher).toBeNull();
  });

  it('5. quote request contains loyaltyVoucherId when voucher is selected', () => {
    const quotePayload = buildQuotePayload({
      pickup: { center: [106.7, 10.8] },
      dropoff: { center: [106.8, 10.9] },
      serviceType: 'STANDARD',
      items: [{ weight: 2, length: 10, width: 10, height: 10, quantity: 1 }],
      enterpriseId: 'ent-123',
      selectedVoucherId: 'v-001',
    });

    expect(quotePayload.loyaltyVoucherId).toBe('v-001');
    expect(quotePayload.enterpriseId).toBe('ent-123');
    expect(quotePayload.serviceType).toBe('STANDARD');
  });

  it('6. removing voucher removes loyaltyVoucherId from quote payload', () => {
    const quotePayload = buildQuotePayload({
      pickup: { center: [106.7, 10.8] },
      dropoff: { center: [106.8, 10.9] },
      serviceType: 'STANDARD',
      items: [{ weight: 2, length: 10, width: 10, height: 10, quantity: 1 }],
      enterpriseId: 'ent-123',
      selectedVoucherId: null,
    });

    expect(quotePayload.loyaltyVoucherId).toBeUndefined();
    expect(quotePayload).not.toHaveProperty('loyaltyVoucherId');
  });

  it('7. create request contains selected loyaltyVoucherId', () => {
    const orderPayload = buildCreateOrderPayload({
      customerId: 'user-456',
      enterpriseId: 'ent-123',
      paymentMethod: 'PREPAID',
      serviceType: 'STANDARD',
      notes: 'Fragile equipment',
      selectedVoucherId: 'v-002',
      items: [{ itemName: 'Gear box', quantity: 1 }],
      contact: { senderName: 'Alice', receiverName: 'Bob' },
    });

    expect(orderPayload.loyaltyVoucherId).toBe('v-002');
    expect(orderPayload.enterpriseId).toBe('ent-123');
    expect(orderPayload.paymentMethod).toBe('PREPAID');
  });

  it('8. pricing breakdown renders backend values without browser recalculation', () => {
    const quote: PricingQuoteData = {
      baseShippingFee: 80000,
      tier: 'GOLD',
      tierLabel: 'Vàng',
      tierDiscountRate: 0.05,
      tierDiscountAmount: 4000,
      loyaltyVoucherId: 'v-001',
      loyaltyVoucherCode: 'EV-SEP-20',
      loyaltyVoucherAmount: 15000,
      shippingFee: 61000,
    };

    const breakdown = formatPriceBreakdown(quote);

    expect(breakdown).toHaveLength(4);
    // 1. Cước vận chuyển gốc
    expect(breakdown[0].label).toBe('Cước vận chuyển gốc');
    expect(breakdown[0].amount).toBe(80000);

    // 2. Ưu đãi hạng doanh nghiệp
    expect(breakdown[1].label).toContain('Ưu đãi hạng Vàng');
    expect(breakdown[1].amount).toBe(4000);
    expect(breakdown[1].isDiscount).toBe(true);

    // 3. Voucher khách hàng thân thiết
    expect(breakdown[2].label).toContain('EV-SEP-20');
    expect(breakdown[2].amount).toBe(15000);
    expect(breakdown[2].isDiscount).toBe(true);

    // 4. Tổng thanh toán
    expect(breakdown[3].label).toBe('Tổng thanh toán');
    expect(breakdown[3].amount).toBe(61000);
    expect(breakdown[3].isTotal).toBe(true);
  });

  it('9. unavailable voucher error is handled and signals voucher refresh', () => {
    const errorResult = handleCreateOrderError(400, {
      message: 'LOYALTY_VOUCHER_NOT_AVAILABLE: Voucher đã được sử dụng hoặc không khả dụng',
    });

    expect(errorResult.isVoucherConflict).toBe(true);
    expect(errorResult.shouldRefreshVouchers).toBe(true);
    expect(errorResult.shouldResetSubmissionKey).toBe(true);
  });

  it('10. retry keeps same Idempotency-Key for identical payload', () => {
    const payload = JSON.stringify({ orderId: 'temp', amount: 61000, voucherId: 'v-001' });
    const initial = manageSubmissionIdempotency(null, payload, () => 'fixed-uuid-1');

    expect(initial.key).toBe('fixed-uuid-1');

    // Simulate network retry with identical payload:
    const retried = manageSubmissionIdempotency(initial, payload, () => 'should-not-be-used');
    expect(retried.key).toBe('fixed-uuid-1');
  });

  it('11. new logical submit creates new key when payload changes', () => {
    const payload1 = JSON.stringify({ amount: 61000, voucherId: 'v-001' });
    const submission1 = manageSubmissionIdempotency(null, payload1, () => 'uuid-key-1');
    expect(submission1.key).toBe('uuid-key-1');

    // User deselects voucher or changes address, causing new payload:
    const payload2 = JSON.stringify({ amount: 76000, voucherId: null });
    const submission2 = manageSubmissionIdempotency(submission1, payload2, () => 'uuid-key-2');
    expect(submission2.key).toBe('uuid-key-2');
    expect(submission2.key).not.toBe(submission1.key);
  });
});

describe('voucher chương trình khuyến mãi', () => {
  it('hiển thị mức giảm theo kiểu voucher', () => {
    expect(voucherDiscountText({ voucherAmount: 20000 })).toBe('−20.000đ');
    expect(voucherDiscountText({ voucherAmount: 30000, discountType: 'PERCENT', discountRate: 0.15 }))
      .toBe('Giảm 15%, tối đa 30.000đ');
  });

  it('báo voucher không hợp loại dịch vụ của đơn', () => {
    expect(voucherServiceMismatch({ serviceTypes: ['STANDARD'] }, 'EXPRESS')).toBe('Chỉ áp dụng cho dịch vụ Tiêu chuẩn');
    expect(voucherServiceMismatch({ serviceTypes: ['STANDARD'] }, 'STANDARD')).toBeNull();
    expect(voucherServiceMismatch({ serviceTypes: null }, 'EXPRESS')).toBeNull();
  });
});
