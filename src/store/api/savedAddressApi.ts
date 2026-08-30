import { baseApi } from './baseApi';

export interface SavedAddress {
  id: string;
  label: string | null;
  recipientName: string;
  recipientPhone: string;
  address: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
  createdAt: string;
}

export interface SavedAddressRequest {
  label?: string;
  recipientName: string;
  recipientPhone: string;
  address: string;
  latitude: number;
  longitude: number;
}

interface ApiResponse<T> {
  status: number;
  message: string;
  data: T;
}

export const savedAddressApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSavedAddresses: builder.query<SavedAddress[], void>({
      query: () => '/v1/auth/saved-addresses',
      transformResponse: (response: ApiResponse<SavedAddress[]>) => response.data,
      providesTags: (result) =>
        result
          ? [...result.map(({ id }) => ({ type: 'SavedAddress' as const, id })), { type: 'SavedAddress', id: 'LIST' }]
          : [{ type: 'SavedAddress', id: 'LIST' }],
    }),
    createSavedAddress: builder.mutation<SavedAddress, SavedAddressRequest>({
      query: (data) => ({
        url: '/v1/auth/saved-addresses',
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<SavedAddress>) => response.data,
      invalidatesTags: [{ type: 'SavedAddress', id: 'LIST' }],
    }),
    updateSavedAddress: builder.mutation<SavedAddress, { id: string } & SavedAddressRequest>({
      query: ({ id, ...data }) => ({
        url: `/v1/auth/saved-addresses/${id}`,
        method: 'PUT',
        body: data,
      }),
      transformResponse: (response: ApiResponse<SavedAddress>) => response.data,
      invalidatesTags: (result, error, { id }) => [{ type: 'SavedAddress', id }, { type: 'SavedAddress', id: 'LIST' }],
    }),
    deleteSavedAddress: builder.mutation<void, string>({
      query: (id) => ({
        url: `/v1/auth/saved-addresses/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, id) => [{ type: 'SavedAddress', id }, { type: 'SavedAddress', id: 'LIST' }],
    }),
    setDefaultSavedAddress: builder.mutation<SavedAddress, string>({
      query: (id) => ({
        url: `/v1/auth/saved-addresses/${id}/default`,
        method: 'POST',
      }),
      transformResponse: (response: ApiResponse<SavedAddress>) => response.data,
      // Đặt mặc định có thể đổi cờ isDefault của một địa chỉ khác (địa chỉ cũ) —
      // phải refetch cả danh sách chứ không chỉ item vừa đổi.
      invalidatesTags: [{ type: 'SavedAddress', id: 'LIST' }],
    }),
  }),
});

export const {
  useGetSavedAddressesQuery,
  useCreateSavedAddressMutation,
  useUpdateSavedAddressMutation,
  useDeleteSavedAddressMutation,
  useSetDefaultSavedAddressMutation,
} = savedAddressApi;
