import { tr, trValue } from '@/i18n/runtime';
export interface LoyaltyVoucher {
  id: string;
  code: string;
  enterpriseId: string;
  ownerUserId?: string;
  voucherAmount: number;
  minimumEligibleBaseShippingFee: number;
  historicalAverageBaseShippingFee: number;
  expiresAt: string;
  status: 'AVAILABLE' | 'USED' | 'EXPIRED' | 'REVOKED';
  /** Voucher chương trình khuyến mãi (null với voucher tri ân tháng cũ). */
  campaignName?: string | null;
  /** PERCENT: voucherAmount là mức giảm tối đa. */
  discountType?: 'PERCENT' | 'FIXED' | null;
  discountRate?: number | null;
  serviceTypes?: string[] | null;
}

const VND = new Intl.NumberFormat('vi-VN');
const SERVICE_NAMES: Record<string, string> = { STANDARD: tr('enums.serviceType.STANDARD'), EXPRESS: tr('enums.serviceType.EXPRESS') };

/** "−20.000đ" hoặc "Giảm 20%, tối đa 30.000đ". */
export function voucherDiscountText(voucher: Pick<LoyaltyVoucher, 'voucherAmount' | 'discountType' | 'discountRate'>): string {
  if (voucher.discountType === 'PERCENT' && voucher.discountRate != null) {
    const percent = Math.round(voucher.discountRate * 1000) / 10;
    return tr('lib.loyaltyOrder.percentOff', { percent: percent.toLocaleString('vi-VN'), max: VND.format(voucher.voucherAmount) });
  }
  return `−${VND.format(voucher.voucherAmount)}đ`;
}

/**
 * Lý do voucher không dùng được cho loại dịch vụ của đơn (backend cũng chặn —
 * LOYALTY_VOUCHER_SERVICE_TYPE_NOT_ALLOWED); null = dùng được.
 */
export function voucherServiceMismatch(
  voucher: Pick<LoyaltyVoucher, 'serviceTypes'>,
  serviceType: string | null | undefined,
): string | null {
  const allowed = voucher.serviceTypes ?? [];
  if (!allowed.length || !serviceType || allowed.includes(serviceType)) return null;
  return tr('lib.loyaltyOrder.serviceOnly', { services: allowed.map((s) => SERVICE_NAMES[s] ?? s).join(', ') });
}

export interface PricingQuoteData {
  shippingFee: number;
  baseShippingFee?: number;
  tier?: string;
  tierLabel?: string;
  tierDiscountRate?: number;
  tierDiscountAmount?: number;
  loyaltyVoucherId?: string;
  loyaltyVoucherCode?: string;
  loyaltyVoucherAmount?: number;
  surgeMultiplier?: number;
  surgeFee?: number;
  packageCount?: number;
  totalWeightKg?: number;
  totalVolumeCbm?: number;
  distanceKm?: number;
  durationMinutes?: number;
  peakTime?: boolean;
}

export interface SubmissionIdempotencyState {
  payload: string;
  key: string;
}

export interface PriceBreakdownLine {
  label: string;
  amount: number;
  isDiscount?: boolean;
  isSurge?: boolean;
  isTotal?: boolean;
  subtext?: string;
}

/**
 * 1. Resolves voucher selector display status.
 */
export function resolveVoucherSelectorState(options: {
  vouchers: LoyaltyVoucher[];
  isLoading: boolean;
  error: string | null;
  selectedVoucherId: string | null;
}) {
  const { vouchers, isLoading, error, selectedVoucherId } = options;
  const isEmpty = vouchers.length === 0 && !isLoading && !error;
  const shouldRenderSelector = !isEmpty || isLoading || Boolean(error);
  const selectedVoucher = vouchers.find((v) => v.id === selectedVoucherId) ?? null;

  return {
    isEmpty,
    shouldRenderSelector,
    selectedVoucher,
    count: vouchers.length,
  };
}

/**
 * 2 & 5 & 6. Builds quote request payload including or omitting loyaltyVoucherId.
 */
export function buildQuotePayload(params: {
  pickup: { center: [number, number] };
  dropoff: { center: [number, number] };
  serviceType: 'STANDARD' | 'EXPRESS';
  items: Array<{
    weight: number;
    length: number;
    width: number;
    height: number;
    quantity: number;
  }>;
  enterpriseId?: string;
  selectedVoucherId?: string | null;
}) {
  const payload: Record<string, unknown> = {
    pickup: { latitude: params.pickup.center[1], longitude: params.pickup.center[0] },
    dropoff: { latitude: params.dropoff.center[1], longitude: params.dropoff.center[0] },
    serviceType: params.serviceType,
    packages: params.items.map((item) => ({
      weight: Number(item.weight),
      length: Number(item.length),
      width: Number(item.width),
      height: Number(item.height),
      quantity: Number(item.quantity),
    })),
  };

  if (params.enterpriseId) {
    payload.enterpriseId = params.enterpriseId;
  }
  if (params.selectedVoucherId) {
    payload.loyaltyVoucherId = params.selectedVoucherId;
  }

  return payload;
}

/**
 * 7. Builds order creation payload with selected voucher if present.
 */
export function buildCreateOrderPayload(params: {
  customerId?: string;
  enterpriseId?: string;
  paymentMethod: 'COD' | 'PREPAID';
  serviceType: string;
  notes?: string;
  selectedVoucherId?: string | null;
  items: Array<Record<string, unknown>>;
  contact: Record<string, unknown>;
}) {
  const payload: Record<string, unknown> = {
    customerId: params.customerId,
    enterpriseId: params.enterpriseId,
    paymentMethod: params.paymentMethod,
    serviceType: params.serviceType,
    priorityType: 'NORMAL',
    notes: params.notes,
    items: params.items,
    contact: params.contact,
  };

  if (params.selectedVoucherId) {
    payload.loyaltyVoucherId = params.selectedVoucherId;
  }

  return payload;
}

/**
 * 8. Formats price breakdown using authoritative backend values without recalculation.
 */
export function formatPriceBreakdown(quote: PricingQuoteData): PriceBreakdownLine[] {
  const lines: PriceBreakdownLine[] = [];

  const baseFare = quote.baseShippingFee ?? quote.shippingFee;
  lines.push({
    label: tr('lib.loyaltyOrder.baseFare'),
    amount: baseFare,
  });

  if ((quote.surgeMultiplier ?? 1) > 1 && (quote.surgeFee ?? 0) > 0) {
    lines.push({
      label: tr('lib.loyaltyOrder.surge', { multiplier: quote.surgeMultiplier ?? 1 }),
      amount: quote.surgeFee!,
      isSurge: true,
    });
  }

  if ((quote.tierDiscountAmount ?? 0) > 0) {
    const ratePercent = quote.tierDiscountRate ? Math.round(quote.tierDiscountRate * 100) : 0;
    lines.push({
      label: tr('lib.loyaltyOrder.tierDiscount', { tier: trValue('enums.tier', quote.tier, quote.tierLabel) || tr('lib.loyaltyOrder.tierFallback'), rate: ratePercent }),
      amount: quote.tierDiscountAmount!,
      isDiscount: true,
    });
  }

  if ((quote.loyaltyVoucherAmount ?? 0) > 0) {
    lines.push({
      label: `${tr('lib.loyaltyOrder.loyaltyVoucher')}${quote.loyaltyVoucherCode ? ` (${quote.loyaltyVoucherCode})` : ''}`,
      amount: quote.loyaltyVoucherAmount!,
      isDiscount: true,
    });
  }

  lines.push({
    label: tr('lib.loyaltyOrder.total'),
    amount: quote.shippingFee,
    isTotal: true,
  });

  return lines;
}

/**
 * 9. Error response handling for voucher conflict or terminal failure.
 */
export function handleCreateOrderError(
  responseStatus: number,
  responseData?: { message?: string; data?: { operationStatus?: string } } | null
) {
  const message = responseData?.message || '';
  const isVoucherConflict =
    responseStatus === 409 ||
    message.includes('LOYALTY_VOUCHER_NOT_AVAILABLE') ||
    message.includes('LOYALTY_VOUCHER') ||
    message.toLowerCase().includes('voucher không');

  const isTerminalFailure =
    responseData?.data?.operationStatus === 'FAILED_TERMINAL' || isVoucherConflict;

  return {
    isVoucherConflict,
    isTerminalFailure,
    shouldRefreshVouchers: isVoucherConflict,
    shouldResetSubmissionKey: isTerminalFailure,
    userMessage: message || (isVoucherConflict ? tr('lib.loyaltyOrder.voucherUnavailable') : tr('lib.loyaltyOrder.createFailed')),
  };
}

/**
 * 10 & 11. Manages Idempotency-Key lifecycle:
 * - Same payload (network retry) -> reuses existing key.
 * - New or altered payload -> generates a brand new key.
 */
export function manageSubmissionIdempotency(
  current: SubmissionIdempotencyState | null,
  serializedPayload: string,
  keyGenerator: () => string = () => crypto.randomUUID()
): SubmissionIdempotencyState {
  if (current && current.payload === serializedPayload) {
    return current;
  }
  return {
    payload: serializedPayload,
    key: keyGenerator(),
  };
}
