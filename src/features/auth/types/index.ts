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
  roleSelected: boolean;
}

export interface LoginRequest {
  username: string; // Phone number or email
  password: string;
}

export interface SocialLoginRequest {
  token: string;
  provider: 'GOOGLE';
  phoneNumber?: string;
}

export interface RegisterRequest {
  email?: string;
  phoneNumber: string;
  password: string;
  displayName: string;
}

export interface EnterpriseRegisterRequest {
  email: string;
  phoneNumber: string;
  password: string;
  companyLegalName: string;
  taxCode: string;
  businessLicenseUrl?: string;
}

export interface CheckExistsRequest {
  email?: string;
  phoneNumber?: string;
}

export interface RoleSelectionRequest {
  role: string;
}

export interface OtpVerifyRequest {
  target: string;
  otp: string;
  registerToken?: string;
}

export type VehicleCategory = 'MOTORCYCLE' | 'PICKUP' | 'VAN' | 'TRUCK';
