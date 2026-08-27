import { createApi, fetchBaseQuery, BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query/react';
import { setCredentials, logout } from '@/features/auth/store/authSlice';
import type { RootState } from '../store';
import type { AuthResponse, TokenResponse } from '@/features/auth/types';
import { API_CONFIG } from '@/config/api';

const baseQuery = fetchBaseQuery({ 
  baseUrl: API_CONFIG.apiBaseUrl,
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth?.accessToken;
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    } else if (typeof window !== 'undefined') {
      const localToken = localStorage.getItem('accessToken');
      if (localToken) {
        headers.set('authorization', `Bearer ${localToken}`);
      }
    }
    return headers;
  },
});

const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  let result = await baseQuery(args, api, extraOptions);

  if (result.error && result.error.status === 401) {
    const state = api.getState() as RootState;
    const refreshToken = state.auth?.refreshToken || (typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null);

    if (refreshToken) {
      // try to get a new token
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
          // retry the initial query
          result = await baseQuery(args, api, extraOptions);
        } else {
          api.dispatch(logout());
        }
      } else {
        api.dispatch(logout());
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
  // Tags for caching/invalidation
  tagTypes: ['User', 'Dashboard', 'Driver', 'Vehicle', 'VehicleCategory', 'Task', 'VehicleBooking', 'Incident', 'Manifest', 'Order', 'Dispatch', 'Wallet', 'WalletTransaction', 'DriverAdvance', 'Withdrawal'],
  endpoints: () => ({}),
});
