import { baseApi } from './baseApi';
import {
  Wallet,
  PaymentTransaction,
  DriverAdvanceT0,
  DriverAdvanceRequest,
  WithdrawalRequest,
  WalletDepositQr,
  BankAccount,
  BankAccountCreate,
  WithdrawalCreate,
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
    getPaymentReviews: builder.query<PaymentTransaction[], void>({
      query: () => '/v1/wallets/reviews',
      providesTags: [{ type: 'PaymentReview', id: 'LIST' }],
    }),
    dismissPaymentReview: builder.mutation<PaymentTransaction, { id: number; reason: string }>({
      query: ({ id, reason }) => ({
        url: `/v1/wallets/reviews/${id}/dismiss`,
        method: 'POST',
        body: { reason },
      }),
      invalidatesTags: [{ type: 'PaymentReview', id: 'LIST' }],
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

    // =========================================================
    // Tài khoản ngân hàng nhận tiền của chính mình
    // =========================================================
    getMyBankAccounts: builder.query<BankAccount[], void>({
      query: () => '/v1/wallets/bank-accounts',
      providesTags: [{ type: 'BankAccount', id: 'MINE' }],
    }),
    addBankAccount: builder.mutation<BankAccount, BankAccountCreate>({
      query: (body) => ({
        url: '/v1/wallets/bank-accounts',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'BankAccount', id: 'MINE' }],
    }),
    setDefaultBankAccount: builder.mutation<BankAccount, number>({
      query: (id) => ({
        url: `/v1/wallets/bank-accounts/${id}/default`,
        method: 'PATCH',
      }),
      invalidatesTags: [{ type: 'BankAccount', id: 'MINE' }],
    }),
    deleteBankAccount: builder.mutation<void, number>({
      query: (id) => ({
        url: `/v1/wallets/bank-accounts/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: [{ type: 'BankAccount', id: 'MINE' }],
    }),

    // =========================================================
    // Lệnh rút tiền của chính mình
    // =========================================================
    getMyWithdrawals: builder.query<WithdrawalRequest[], void>({
      query: () => '/v1/wallets/withdrawals',
      providesTags: [{ type: 'Withdrawal', id: 'MINE' }],
    }),
    requestWithdrawal: builder.mutation<WithdrawalRequest, WithdrawalCreate>({
      query: (body) => ({
        url: '/v1/wallets/withdrawals',
        method: 'POST',
        body,
      }),
      // Tạo lệnh rút chuyển tiền từ balance sang holdBalance ngay lập tức, nên
      // phải nạp lại cả ví và sổ giao dịch, không chỉ danh sách lệnh rút.
      invalidatesTags: (result) => [
        { type: 'Withdrawal', id: 'MINE' },
        ...(result?.userId
          ? [
              { type: 'Wallet' as const, id: result.userId },
              { type: 'WalletTransaction' as const, id: result.userId },
            ]
          : []),
      ],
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
  useGetPaymentReviewsQuery,
  useDismissPaymentReviewMutation,
  useGetAdvanceHistoryByDriverIdQuery,
  useRequestAdvanceT0Mutation,
  useGetDepositQrQuery,
  useGetPendingWithdrawalsQuery,
  useApproveWithdrawalMutation,
  useRejectWithdrawalMutation,
  useGetMyBankAccountsQuery,
  useAddBankAccountMutation,
  useSetDefaultBankAccountMutation,
  useDeleteBankAccountMutation,
  useGetMyWithdrawalsQuery,
  useRequestWithdrawalMutation,
} = paymentApi;
