import { baseApi } from './baseApi';
import {
  Wallet,
  PaymentTransaction,
  DriverAdvanceT0,
  DriverAdvanceRequest,
  CodSettlementQr,
  CodOutstanding,
  WithdrawalRequest,
  WalletDepositQr,
} from '@/types/payment';

/**
 * payment-service (cổng 8084) trả thẳng entity/DTO, không bọc trong ApiResponse,
 * nên không cần transformResponse ở đây.
 *
 * Mọi id là chuỗi: payment-service khai báo userId/driverId là String để dùng
 * chung được cho cả UUID của IAM lẫn id số của dữ liệu seed.
 */
export const paymentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // =========================================================
    // Ví
    // =========================================================
    getWalletByUserId: builder.query<Wallet, string>({
      query: (userId) => `/v1/wallets/user/${userId}`,
      providesTags: (result, error, userId) => [{ type: 'Wallet', id: userId }],
    }),

    // =========================================================
    // Sổ cái giao dịch
    // =========================================================
    getTransactionsByUserId: builder.query<PaymentTransaction[], string>({
      query: (userId) => `/v1/wallets/transactions/${userId}`,
      providesTags: (result, error, userId) => [{ type: 'WalletTransaction', id: userId }],
    }),

    // =========================================================
    // Ứng cước T+0
    // =========================================================
    getAdvanceHistoryByDriverId: builder.query<DriverAdvanceT0[], string>({
      query: (driverId) => `/v1/wallets/advance-t0/history/${driverId}`,
      providesTags: (result, error, driverId) => [{ type: 'DriverAdvance', id: driverId }],
    }),
    requestAdvanceT0: builder.mutation<DriverAdvanceT0, DriverAdvanceRequest>({
      query: (body) => ({
        url: '/v1/wallets/advance-t0',
        method: 'POST',
        body,
      }),
      // Ứng tiền vừa ghi sổ cái vừa cộng số dư ví, nên phải làm mới cả ba.
      invalidatesTags: (result, error, { driverId }) => [
        { type: 'DriverAdvance', id: driverId },
        { type: 'Wallet', id: driverId },
        { type: 'WalletTransaction', id: driverId },
      ],
    }),

    // =========================================================
    // Quyết toán COD
    // =========================================================
    getCodSettlementQr: builder.query<CodSettlementQr, string>({
      query: (driverId) => `/v1/wallets/cod/qr/${driverId}`,
      // Số tiền cần nộp đổi theo số dư COD, nên bám vào tag của ví.
      providesTags: (result, error, driverId) => [{ type: 'Wallet', id: driverId }],
    }),

    /** Bảng đối soát COD chưa nộp — chỉ vai trò back-office gọi được. */
    getCodOutstanding: builder.query<CodOutstanding[], void>({
      query: () => '/v1/wallets/cod-outstanding',
      // Mọi biến động ví đều đổi số dư COD, nên bám tag ví ở mức danh sách.
      providesTags: [{ type: 'Wallet', id: 'COD_OUTSTANDING' }],
    }),

    // =========================================================
    // Nạp ví
    // =========================================================
    getDepositQr: builder.query<WalletDepositQr, { userId: string; amount?: number }>({
      query: ({ userId, amount }) =>
        `/v1/wallets/deposit/qr/${userId}${amount ? `?amount=${amount}` : ''}`,
    }),

    // =========================================================
    // Duyệt lệnh rút
    // =========================================================
    getPendingWithdrawals: builder.query<WithdrawalRequest[], void>({
      query: () => '/v1/wallets/withdrawals/pending',
      providesTags: [{ type: 'Withdrawal', id: 'PENDING' }],
    }),
    approveWithdrawal: builder.mutation<WithdrawalRequest, number>({
      query: (id) => ({
        url: `/v1/wallets/withdrawals/${id}/approve`,
        method: 'POST',
      }),
      invalidatesTags: (result) => withdrawalTags(result),
    }),
    rejectWithdrawal: builder.mutation<WithdrawalRequest, { id: number; rejectReason: string }>({
      query: ({ id, rejectReason }) => ({
        url: `/v1/wallets/withdrawals/${id}/reject`,
        method: 'POST',
        body: { rejectReason },
      }),
      invalidatesTags: (result) => withdrawalTags(result),
    }),
  }),
});

/** Duyệt hay từ chối đều làm đổi số dư của chủ ví, nên phải nạp lại cả ví. */
function withdrawalTags(result?: WithdrawalRequest) {
  const tags: any[] = [{ type: 'Withdrawal', id: 'PENDING' }];
  if (result?.userId) {
    tags.push({ type: 'Wallet', id: result.userId });
    tags.push({ type: 'WalletTransaction', id: result.userId });
  }
  return tags;
}

export const {
  useGetWalletByUserIdQuery,
  useGetTransactionsByUserIdQuery,
  useGetAdvanceHistoryByDriverIdQuery,
  useRequestAdvanceT0Mutation,
  useGetCodSettlementQrQuery,
  useGetCodOutstandingQuery,
  useGetDepositQrQuery,
  useGetPendingWithdrawalsQuery,
  useApproveWithdrawalMutation,
  useRejectWithdrawalMutation,
} = paymentApi;
