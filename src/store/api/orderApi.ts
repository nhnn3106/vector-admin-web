import { baseApi } from './baseApi';
import { Order, OrderStatus } from '@/types/order';

export interface PageResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  statusCode?: number;
}

export const orderApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOrders: builder.query<
      PageResponse<Order>,
      { status?: OrderStatus; page?: number; size?: number; sortBy?: string; sortDir?: string } | void
    >({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params?.status) queryParams.append('status', params.status);
        if (params?.page !== undefined) queryParams.append('page', params.page.toString());
        if (params?.size !== undefined) queryParams.append('size', params.size.toString());
        if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
        if (params?.sortDir) queryParams.append('sortDir', params.sortDir);

        const qs = queryParams.toString();
        return `/v1/orders${qs ? `?${qs}` : ''}`;
      },
      transformResponse: (response: ApiResponse<PageResponse<Order>> | PageResponse<Order>) => {
        if ('data' in response && response.data) {
          return response.data;
        }
        return response as PageResponse<Order>;
      },
      providesTags: (result) =>
        result
          ? [
              ...result.content.map(({ id }) => ({ type: 'Order' as const, id })),
              { type: 'Order', id: 'LIST' },
            ]
          : [{ type: 'Order', id: 'LIST' }],
    }),

    getOrderById: builder.query<Order, string>({
      query: (id) => `/v1/orders/${id}`,
      transformResponse: (response: ApiResponse<Order> | Order) => {
        if ('data' in response && response.data) {
          return response.data;
        }
        return response as Order;
      },
      providesTags: (result, error, id) => [{ type: 'Order', id }],
    }),
  }),
});

export const { useGetOrdersQuery, useGetOrderByIdQuery } = orderApi;
