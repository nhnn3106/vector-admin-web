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
