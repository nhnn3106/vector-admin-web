import { createApi, fetchBaseQuery, BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query/react';
import { setCredentials, logout } from '@/features/auth/store/authSlice';
import type { RootState } from '../store';
import type { AuthResponse, TokenResponse } from '@/features/auth/types';
import { API_CONFIG } from '@/config/api';
import { agentUiMockBlocksWrite } from '@/lib/agentUiMock';

const baseQuery = fetchBaseQuery({ 
  baseUrl: API_CONFIG.apiBaseUrl,
  prepareHeaders: (headers, { getState }) => {
    const localToken = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const token = localToken || (getState() as RootState).auth?.accessToken;
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

// Refresh token bị rotate ở mỗi lần dùng (server cấp refresh token mới và huỷ
// cái cũ). Nhiều query 401 cùng lúc (vd unread-count, getMe, dashboard...) mà
// mỗi cái tự gọi /refresh riêng sẽ đua nhau dùng chung 1 refresh token cũ:
// request thắng thì thành công, các request thua nhận "Invalid refresh token"
// và bị hiểu nhầm là logout thật, đăng xuất luôn phiên vừa refresh xong.
// Dùng chung 1 promise cho mọi request 401 đến trong lúc đang refresh để chỉ
// gọi /refresh đúng một lần.
let refreshPromise: Promise<boolean> | null = null;

const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  if (agentUiMockBlocksWrite(typeof args === 'string' ? 'GET' : args.method ?? 'GET')) {
    return { error: { status: 'CUSTOM_ERROR', error: 'UI_MOCK_READ_ONLY', data: { message: 'Business writes are disabled during Agent UI mock testing.' } } };
  }
  let result = await baseQuery(args, api, extraOptions);

  if (result.error && result.error.status === 401) {
    const state = api.getState() as RootState;
    const localRefreshToken = typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null;
    const refreshToken = localRefreshToken || state.auth?.refreshToken;

    if (refreshToken) {
      if (!refreshPromise) {
        refreshPromise = (async () => {
          const refreshResult = await baseQuery(
            {
              url: '/v1/auth/refresh',
              method: 'POST',
              body: { refreshToken },
            },
            api,
            extraOptions
          );

          if (refreshResult.data) {
            const authData = refreshResult.data as AuthResponse<TokenResponse>;
            if (authData.status === 200 && authData.data) {
              // store the new token
              api.dispatch(setCredentials(authData.data));
              return true;
            }
          }
          api.dispatch(logout());
          // Refresh token không còn hợp lệ nữa - hoặc hết hạn thật, hoặc bị
          // thu hồi vì tài khoản vừa đăng nhập ở thiết bị khác (xem
          // revokeAllSessions bên iam-service). AuthGuard chỉ kiểm tra token
          // lúc mount nên tự nó không phản ứng ngay với logout() ở giữa
          // phiên; điều hướng cứng để không phải chờ lần chuyển trang kế tiếp.
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('authNotice', 'session-revoked');
            window.location.href = '/login';
          }
          return false;
        })().finally(() => {
          refreshPromise = null;
        });
      }

      const refreshed = await refreshPromise;
      if (refreshed) {
        // retry the initial query with the (now current) access token
        result = await baseQuery(args, api, extraOptions);
      }
    } else {
      api.dispatch(logout());
    }
  }
  return result;
};

// Create our base API slice
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  // Dữ liệu chỉ bị làm mới khi một mutation trong CÙNG trình duyệt invalidate tag.
  // Thay đổi do người/dịch vụ khác gây ra (admin duyệt KYC, dispatcher gán đơn,
  // backend tự đổi trạng thái...) không bao giờ tới được cache này, nên trước đây
  // trang giữ dữ liệu cũ cho tới khi F5. Refetch khi quay lại tab / có mạng lại,
  // và khi mount lại một query đã quá 30s tuổi.
  refetchOnFocus: true,
  refetchOnReconnect: true,
  refetchOnMountOrArgChange: 30,
  // Tags for caching/invalidation
  tagTypes: ['User', 'Dashboard', 'Driver', 'Vehicle', 'VehicleCategory', 'Task', 'VehicleBooking', 'Incident', 'Manifest', 'Order', 'Dispatch', 'Wallet', 'WalletTransaction', 'Withdrawal', 'BankAccount', 'PaymentReview', 'Notification', 'SavedAddress', 'LoyaltyVoucher'],
  endpoints: () => ({}),
});
