import { baseApi } from './baseApi';
import {
  Wallet,
  DriverAdvanceT0,
  PaymentTransaction,
  CodSettlementQrDto,
  DriverAdvanceRequestDto,
} from '@/types/payment';

export const paymentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ── Wallet ──────────────────────────────────────────────────────────
    getWalletByUserId: builder.query<Wallet, number>({
      query: (userId) => `/v1/wallets/user/${userId}`,
      providesTags: (result, _err, userId) => [{ type: 'User', id: `WALLET-${userId}` }],
    }),

    // ── Advance T+0 ─────────────────────────────────────────────────────
    requestAdvanceT0: builder.mutation<DriverAdvanceT0, DriverAdvanceRequestDto>({
      query: (body) => ({
        url: '/v1/wallets/advance-t0',
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _err, arg) => [
        { type: 'User', id: `WALLET-${arg.driverId}` },
        { type: 'User', id: `ADVANCES-${arg.driverId}` },
        { type: 'User', id: `TRANSACTIONS-${arg.driverId}` },
      ],
    }),

    getAdvanceHistoryByDriverId: builder.query<DriverAdvanceT0[], number>({
      query: (driverId) => `/v1/wallets/advance-t0/history/${driverId}`,
      providesTags: (_result, _err, driverId) => [{ type: 'User', id: `ADVANCES-${driverId}` }],
    }),

    // ── Transactions ────────────────────────────────────────────────────
    getTransactionsByUserId: builder.query<PaymentTransaction[], number>({
      query: (userId) => `/v1/wallets/transactions/${userId}`,
      providesTags: (_result, _err, userId) => [{ type: 'User', id: `TRANSACTIONS-${userId}` }],
    }),

    // ── COD Settlement QR ───────────────────────────────────────────────
    getCodSettlementQr: builder.query<CodSettlementQrDto, number>({
      query: (driverId) => `/v1/wallets/cod/qr/${driverId}`,
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetWalletByUserIdQuery,
  useRequestAdvanceT0Mutation,
  useGetAdvanceHistoryByDriverIdQuery,
  useGetTransactionsByUserIdQuery,
  useGetCodSettlementQrQuery,
} = paymentApi;
