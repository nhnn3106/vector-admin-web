import { baseApi } from './baseApi';

export type LoyaltyVoucherStatus = 'ALL' | 'AVAILABLE' | 'USED' | 'EXPIRED';
export interface LoyaltyVoucher {
  id: string; code: string; enterpriseId: string; voucherAmount: number;
  minimumEligibleBaseShippingFee: number; status: Exclude<LoyaltyVoucherStatus, 'ALL'>;
  issuedAt: string; expiresAt: string; usedAt: string | null;
  usedOrderId: string | null; usedOrderCode: string | null; appliedAmount: number | null;
}

export const loyaltyVoucherApi = baseApi.injectEndpoints({ endpoints: (builder) => ({
  getLoyaltyVouchers: builder.query<LoyaltyVoucher[], { status: LoyaltyVoucherStatus }>({
    query: ({ status }) => `/v1/enterprise-loyalty/vouchers?status=${status}&page=0&size=100`,
    transformResponse: (response: { data?: LoyaltyVoucher[] }) => response.data ?? [],
    providesTags: [{ type: 'LoyaltyVoucher', id: 'LIST' }],
  }),
}) });

export const { useGetLoyaltyVouchersQuery } = loyaltyVoucherApi;
