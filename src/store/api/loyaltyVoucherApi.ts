import { baseApi } from './baseApi';

export type LoyaltyVoucherStatus = 'ALL' | 'AVAILABLE' | 'USED' | 'EXPIRED';
export interface LoyaltyVoucher {
  id: string; code: string; enterpriseId: string; voucherAmount: number;
  minimumEligibleBaseShippingFee: number; status: Exclude<LoyaltyVoucherStatus, 'ALL'> | 'REVOKED';
  issuedAt: string; expiresAt: string; usedAt: string | null;
  usedOrderId: string | null; usedOrderCode: string | null; appliedAmount: number | null;
  /** Có từ khi có chương trình khuyến mãi; null với voucher cũ. */
  campaignName?: string | null;
  /** PERCENT: voucherAmount là mức giảm tối đa. */
  discountType?: 'PERCENT' | 'FIXED' | null;
  discountRate?: number | null;
  serviceTypes?: string[] | null;
}

/** Tiến độ của doanh nghiệp trong một chương trình theo mốc số đơn đang chạy. */
export interface PromotionProgress {
  campaignId: string;
  name: string;
  description: string | null;
  requiredOrders: number;
  countingWindow: string;
  windowDays: number | null;
  completedOrders: number;
  vouchersReceived: number;
  maxVouchers: number;
  /** null = đã nhận đủ số voucher của chương trình. */
  ordersToNextVoucher: number | null;
  quotaExhausted: boolean;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderBaseFee: number;
  serviceTypes: string[] | null;
  endsAt: string | null;
}

export const loyaltyVoucherApi = baseApi.injectEndpoints({ endpoints: (builder) => ({
  getLoyaltyVouchers: builder.query<LoyaltyVoucher[], { status: LoyaltyVoucherStatus }>({
    query: ({ status }) => `/v1/enterprise-loyalty/vouchers?status=${status}&page=0&size=100`,
    transformResponse: (response: { data?: LoyaltyVoucher[] }) => response.data ?? [],
    providesTags: [{ type: 'LoyaltyVoucher', id: 'LIST' }],
  }),
  getPromotionProgress: builder.query<PromotionProgress[], { enterpriseId: string }>({
    query: ({ enterpriseId }) => `/v1/enterprise-loyalty/promotions/progress?enterpriseId=${enterpriseId}`,
    transformResponse: (response: { data?: PromotionProgress[] }) => response.data ?? [],
    providesTags: [{ type: 'LoyaltyVoucher', id: 'PROGRESS' }],
  }),
}) });

export const { useGetLoyaltyVouchersQuery, useGetPromotionProgressQuery } = loyaltyVoucherApi;
