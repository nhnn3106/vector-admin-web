import { baseApi } from '@/store/api/baseApi';
import { setCredentials, logout } from '../store/authSlice';
import type { 
  AuthResponse, 
  LoginRequest, 
  TokenResponse,
  EmailRegisterRequest
} from '../types';

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<AuthResponse<TokenResponse>, LoginRequest>({
      query: (credentials) => ({
        url: '/v1/auth/login',
        method: 'POST',
        body: credentials,
      }),
      async onQueryStarted(args, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data.data) {
            dispatch(setCredentials(data.data));
          }
        } catch (error) {}
      }
    }),
    register: builder.mutation<AuthResponse<TokenResponse>, EmailRegisterRequest>({
      query: (data) => ({
        url: '/v1/auth/register',
        method: 'POST',
        body: data,
      }),
      async onQueryStarted(args, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data.data) {
            dispatch(setCredentials(data.data));
          }
        } catch (error) {}
      }
    }),
    logoutApi: builder.mutation<AuthResponse<any>, { refreshToken: string }>({
      query: (data) => ({
        url: '/v1/auth/logout',
        method: 'POST',
        body: data,
      }),
      async onQueryStarted(args, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          // Clear local state after server invalidates the token
          dispatch(logout());
        } catch (error) {
          // Even if the server request fails (e.g. token expired), we should still clear local state
          dispatch(logout());
        }
      }
    }),
  }),
});

export const { 
  useLoginMutation,
  useRegisterMutation,
  useLogoutApiMutation
} = authApi;
