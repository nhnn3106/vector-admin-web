export interface AuthResponse<T = any> {
  status: number;
  message: string;
  data: T;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface LoginRequest {
  username: string; // Phone number or email
  password: string;
}

export interface SocialLoginRequest {
  token: string;
  provider: 'GOOGLE';
}

export interface PhoneRegisterRequest {
  phoneNumber: string;
  password: string;
  displayName: string;
}

export interface EmailRegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

export interface OtpVerifyRequest {
  target: string;
  otp: string;
  registerToken?: string;
}
