import { baseApi } from '@/store/api/baseApi';
import { setCredentials, logout } from '../store/authSlice';
import type {
  AuthResponse,
  LoginRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  TokenResponse,
  RegisterRequest,
  EnterpriseRegisterRequest,
  RoleSelectionRequest,
  CheckExistsRequest,
  CurrentUser,
  UpdateProfileRequest,
  ChangePasswordRequest,
  RequestEmailChangeRequest,
  ConfirmEmailChangeRequest,
  RequestPhoneChangeRequest,
  FirebasePhoneTokenRequest,
  PhoneVerificationTokenResponse,
  UpdateEnterpriseAddressRequest,
  EnterpriseResubmitRequest,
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
    refresh: builder.mutation<AuthResponse<TokenResponse>, { refreshToken: string }>({
      query: (data) => ({
        url: '/v1/auth/refresh',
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
    forgotPassword: builder.mutation<AuthResponse<null>, ForgotPasswordRequest>({
      query: (data) => ({
        url: "/v1/auth/forgot-password",
        method: "POST",
        body: data,
      }),
    }),
    resetPassword: builder.mutation<AuthResponse<null>, ResetPasswordRequest>({
      query: (data) => ({
        url: "/v1/auth/reset-password",
        method: "POST",
        body: data,
      }),
    }),
    setRole: builder.mutation<AuthResponse<TokenResponse>, RoleSelectionRequest>({
      query: (data) => ({
        url: '/v1/auth/role',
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
    register: builder.mutation<AuthResponse<TokenResponse>, RegisterRequest>({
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
    registerEnterprise: builder.mutation<AuthResponse<TokenResponse>, EnterpriseRegisterRequest>({
      query: (data) => ({
        url: '/v1/auth/register-enterprise',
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
    // Xác minh SĐT khi đăng ký doanh nghiệp, dùng chung endpoint với đăng ký tài xế:
    // đổi Firebase ID token (đã nhập đúng mã SMS) lấy phoneVerificationToken (1 giờ)
    // để gửi kèm register-enterprise.
    verifyRegistrationPhone: builder.mutation<AuthResponse<PhoneVerificationTokenResponse>, FirebasePhoneTokenRequest>({
      query: (data) => ({
        url: '/v1/auth/register/phone-verify',
        method: 'POST',
        body: data,
      }),
    }),
    checkUserExists: builder.mutation<AuthResponse<any>, CheckExistsRequest>({
      query: (data) => ({
        url: '/v1/auth/check-exists',
        method: 'POST',
        body: data,
      }),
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
    getMe: builder.query<AuthResponse<CurrentUser>, void>({
      query: () => ({
        url: '/v1/auth/me',
        method: 'GET',
      }),
      providesTags: ['User'],
    }),
    updateProfile: builder.mutation<AuthResponse<CurrentUser>, UpdateProfileRequest>({
      query: (data) => ({
        url: '/v1/auth/profile',
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: ['User'],
    }),
    changePassword: builder.mutation<AuthResponse<null>, ChangePasswordRequest>({
      query: (data) => ({
        url: '/v1/auth/change-password',
        method: 'POST',
        body: data,
      }),
    }),
    requestEmailChange: builder.mutation<AuthResponse<null>, RequestEmailChangeRequest>({
      query: (data) => ({
        url: '/v1/auth/email/request-change',
        method: 'POST',
        body: data,
      }),
    }),
    confirmEmailChange: builder.mutation<AuthResponse<CurrentUser>, ConfirmEmailChangeRequest>({
      query: (data) => ({
        url: '/v1/auth/email/confirm-change',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['User'],
    }),
    requestPhoneChange: builder.mutation<AuthResponse<null>, RequestPhoneChangeRequest>({
      query: (data) => ({
        url: '/v1/auth/phone/request-change',
        method: 'POST',
        body: data,
      }),
    }),
    confirmPhoneChange: builder.mutation<AuthResponse<CurrentUser>, FirebasePhoneTokenRequest>({
      query: (data) => ({
        url: '/v1/auth/phone/confirm-change',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['User'],
    }),
    confirmPhoneVerification: builder.mutation<AuthResponse<CurrentUser>, FirebasePhoneTokenRequest>({
      query: (data) => ({
        url: '/v1/auth/phone/confirm-verify',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['User'],
    }),
    resubmitEnterprise: builder.mutation<AuthResponse<CurrentUser>, EnterpriseResubmitRequest>({
      query: (data) => ({
        url: '/v1/auth/enterprise/resubmit',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['User'],
    }),
    updateEnterpriseAddress: builder.mutation<AuthResponse<CurrentUser>, UpdateEnterpriseAddressRequest>({
      query: (data) => ({
        url: '/v1/auth/enterprise/address',
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: ['User'],
    }),
  }),
});

export const {
  useLoginMutation,
  useRefreshMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useRegisterMutation,
  useRegisterEnterpriseMutation,
  useLogoutApiMutation,
  useGetMeQuery,
  useCheckUserExistsMutation,
  useVerifyRegistrationPhoneMutation,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useRequestEmailChangeMutation,
  useConfirmEmailChangeMutation,
  useRequestPhoneChangeMutation,
  useConfirmPhoneChangeMutation,
  useConfirmPhoneVerificationMutation,
  useUpdateEnterpriseAddressMutation,
  useResubmitEnterpriseMutation,
} = authApi;
