import { baseApi } from '@/store/api/baseApi';
import type { AuthResponse, LoginRequest, TokenResponse } from '../types';

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<AuthResponse<TokenResponse>, LoginRequest>({
      query: (credentials) => ({
        url: '/auth/login',
        method: 'POST',
        body: credentials,
      }),
      // Handle the response to set tokens, etc. if needed
      // async onQueryStarted(args, { dispatch, queryFulfilled }) {
      //   try {
      //     const { data } = await queryFulfilled;
      //     // Setup token in local storage or redux state here
      //   } catch (error) {}
      // }
    }),
  }),
});

export const { useLoginMutation } = authApi;
