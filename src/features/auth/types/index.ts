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
  refreshTokenExpiresAt: number;
  roleSelected: boolean;
}

export type UserStatus = 'ACTIVE' | 'LOCKED';
export type LoginType = 'LOCAL' | 'GLOBAL';
export type VerifyStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type IamDriverStatus = 'NONE' | 'INCOMPLETE' | 'PENDING_APPROVAL' | 'ACTIVE';

export interface DriverProfile {
  id: string;
  fullName: string;
  verifyStatus: VerifyStatus;
  driverStatus: IamDriverStatus;
}

export interface EnterpriseProfile {
  id: string;
  companyLegalName: string;
  taxCode: string;
  longitude?: number;
  latitude?: number;
  streetAddress: string;
  verifyStatus: VerifyStatus;
  /** Lý do admin từ chối KYC (chỉ có khi verifyStatus = REJECTED). */
  rejectReason?: string | null;
}

export interface EnterpriseResubmitRequest {
  businessLicenseUrl: string;
  companyLegalName?: string;
  taxCode?: string;
}

export interface CurrentUser {
  id: string;
  phoneNumber: string | null;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  roleSelected: boolean;
  status: UserStatus;
  loginType: LoginType;
  driverStatus: IamDriverStatus;
  driverProfile: DriverProfile | null;
  enterpriseProfile: EnterpriseProfile | null;
  roles: string[];
}

export interface UpdateProfileRequest {
  displayName?: string;
  avatarUrl?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface RequestEmailChangeRequest {
  newEmail: string;
}

export interface ConfirmEmailChangeRequest {
  newEmail: string;
  otp: string;
}

export interface RequestPhoneChangeRequest {
  newPhoneNumber: string;
}

/** Firebase ID token lấy sau khi nhập đúng mã SMS (Firebase Phone Auth). */
export interface FirebasePhoneTokenRequest {
  firebaseIdToken: string;
}

export interface UpdateEnterpriseAddressRequest {
  streetAddress: string;
  longitude: number;
  latitude: number;
}

export interface LoginRequest {
  username: string; // Phone number or email
  password: string;
  /**
   * Vai trò cổng web yêu cầu. iam-service từ chối (403, data.code = WRONG_APP) trước
   * khi tạo phiên, nên đăng nhập nhầm cổng không đá văng phiên ở app/cổng đúng.
   */
  requiredRole?: 'BUSINESS' | 'SUPER_ADMIN';
}

export interface ForgotPasswordRequest {
  username: string;
}

export interface ResetPasswordRequest {
  username: string;
  /** Mã gửi qua email (username là email). */
  otp?: string;
  /** Firebase ID token (username là số điện thoại). */
  firebaseIdToken?: string;
  newPassword: string;
}

export interface RegisterRequest {
  email?: string;
  phoneNumber: string;
  password: string;
  displayName: string;
}

export interface EnterpriseRegisterRequest {
  phoneNumber: string;
  /** Từ POST /v1/auth/register/phone-verify (Firebase xác minh SĐT), như đăng ký tài xế. */
  phoneVerificationToken: string;
  password: string;
  companyLegalName: string;
  taxCode: string;
  longitude?: number;
  latitude?: number;
  streetAddress: string;
  businessLicenseUrl?: string;
}

export interface PhoneVerificationTokenResponse {
  phoneVerificationToken: string;
  expiresInSeconds: number;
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
