import { baseApi } from './baseApi';
import type { 
  VerifyStatus, 
  DriverKycResponse, 
  EnterpriseKycResponse, 
  VerifyRequest, 
  PageResponse 
} from '@/types/iam';

export const iamApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getKycDrivers: builder.query<PageResponse<DriverKycResponse>, { status?: VerifyStatus; page?: number; size?: number }>({
      query: (params) => {
        const query = new URLSearchParams();
        if (params.status) query.append('status', params.status);
        if (params.page !== undefined) query.append('page', params.page.toString());
        if (params.size !== undefined) query.append('size', params.size.toString());
        return `/v1/admin/kyc/drivers?${query.toString()}`;
      },
      providesTags: ['Driver'],
    }),

    getKycEnterprises: builder.query<PageResponse<EnterpriseKycResponse>, { status?: VerifyStatus; page?: number; size?: number }>({
      query: (params) => {
        const query = new URLSearchParams();
        if (params.status) query.append('status', params.status);
        if (params.page !== undefined) query.append('page', params.page.toString());
        if (params.size !== undefined) query.append('size', params.size.toString());
        return `/v1/admin/kyc/enterprises?${query.toString()}`;
      },
      providesTags: ['User'], // Enterprises are basically users
    }),

    verifyKycDriver: builder.mutation<DriverKycResponse, { id: string; body: VerifyRequest }>({
      query: ({ id, body }) => ({
        url: `/v1/admin/kyc/drivers/${id}/verify`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['Driver'],
      // iam-service chỉ trả về sau khi lưu kết quả duyệt; verifyStatus bên
      // fleet-service được cập nhật bất đồng bộ qua queue user.driver.verified.
      // Lần refetch ngay sau invalidate có thể chạy trước khi fleet kịp nhận, nên
      // invalidate thêm vài lần để danh sách tài xế của fleet bắt kịp.
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          return;
        }
        for (const delayMs of [2_000, 6_000]) {
          setTimeout(() => dispatch(baseApi.util.invalidateTags(['Driver'])), delayMs);
        }
      },
    }),

    verifyKycEnterprise: builder.mutation<EnterpriseKycResponse, { id: string; body: VerifyRequest }>({
      query: ({ id, body }) => ({
        url: `/v1/admin/kyc/enterprises/${id}/verify`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['User'],
    }),
  }),
});

export const {
  useGetKycDriversQuery,
  useGetKycEnterprisesQuery,
  useVerifyKycDriverMutation,
  useVerifyKycEnterpriseMutation,
} = iamApi;
