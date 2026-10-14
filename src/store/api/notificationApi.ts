import { baseApi } from './baseApi';

export interface AppNotification {
  _id: string;
  userId: string;
  title: string;
  body: string;
  /** Nội dung đầy đủ nhiều dòng (vd. thông báo đổi bảng giá); không có thì dùng body. */
  detail?: string;
  type: string;
  messageKey?: string;
  messageParams?: Record<string, string | number>;
  data?: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

interface NotificationListResult {
  items: AppNotification[];
  page: number;
  limit: number;
  total: number;
}

export const notificationApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotifications: builder.query<NotificationListResult, { page?: number; limit?: number } | void>({
      query: (params) => {
        const searchParams = new URLSearchParams();
        if (params?.page) searchParams.append('page', String(params.page));
        if (params?.limit) searchParams.append('limit', String(params.limit));
        const queryString = searchParams.toString();
        return `/v1/notifications${queryString ? `?${queryString}` : ''}`;
      },
      transformResponse: (response: { success?: boolean; data?: NotificationListResult }) =>
        response.data ?? { items: [], page: 1, limit: 20, total: 0 },
      providesTags: [{ type: 'Notification', id: 'LIST' }],
    }),
    getNotification: builder.query<AppNotification, string>({
      query: (id) => `/v1/notifications/${id}`,
      transformResponse: (response: { success?: boolean; data?: AppNotification }) => response.data as AppNotification,
      providesTags: (_result, _error, id) => [{ type: 'Notification', id }],
    }),
    getUnreadNotificationCount: builder.query<{ count: number }, void>({
      query: () => '/v1/notifications/unread-count',
      transformResponse: (response: { success?: boolean; data?: { count: number } }) =>
        response.data ?? { count: 0 },
      providesTags: [{ type: 'Notification', id: 'UNREAD_COUNT' }],
    }),
    markNotificationAsRead: builder.mutation<AppNotification, string>({
      query: (id) => ({
        url: `/v1/notifications/${id}/read`,
        method: 'PATCH',
      }),
      transformResponse: (response: { success?: boolean; data?: AppNotification }) => response.data as AppNotification,
      invalidatesTags: [
        { type: 'Notification', id: 'LIST' },
        { type: 'Notification', id: 'UNREAD_COUNT' },
      ],
    }),
    markAllNotificationsAsRead: builder.mutation<void, void>({
      query: () => ({
        url: '/v1/notifications/read-all',
        method: 'PATCH',
      }),
      invalidatesTags: [
        { type: 'Notification', id: 'LIST' },
        { type: 'Notification', id: 'UNREAD_COUNT' },
      ],
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useGetNotificationQuery,
  useGetUnreadNotificationCountQuery,
  useMarkNotificationAsReadMutation,
  useMarkAllNotificationsAsReadMutation,
} = notificationApi;
