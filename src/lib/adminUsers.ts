/**
 * API quản lý tài khoản cho trang /admin/users (iam-service `/v1/admin/users`,
 * chỉ SUPER_ADMIN). Gateway định tuyến `/api/v1/admin/users/**` sang IAM.
 */
import { authFetch } from './authFetch';
import type { DriverKycResponse, EnterpriseKycResponse, PageResponse, VerifyStatus } from '../types/iam';

export type AccountType = 'BUSINESS' | 'DRIVER' | 'ADMIN' | 'DISPATCHER' | 'UNASSIGNED';
/** LOCKED = admin khoá; TEMP_LOCKED = tự khoá 15 phút do sai mật khẩu 5 lần. */
export type AccountStatus = 'ACTIVE' | 'LOCKED' | 'TEMP_LOCKED';
export type RoleFilter = 'BUSINESS' | 'DRIVER' | 'SUPER_ADMIN' | 'DISPATCHER';

export interface AdminUserSummary {
  id: string;
  displayName: string | null;
  email: string | null;
  phoneNumber: string | null;
  avatarUrl: string | null;
  roles: string[];
  accountType: AccountType;
  companyLegalName: string | null;
  taxCode: string | null;
  driverFullName: string | null;
  kycStatus: VerifyStatus | null;
  accountStatus: AccountStatus;
  lockedAt: string | null;
  lockReason: string | null;
  temporarilyLockedUntil: string | null;
  createdAt: string | null;
  deletedAt: string | null;
}

export interface AdminUserLockHistoryEntry {
  action: 'ACCOUNT_LOCKED' | 'ACCOUNT_UNLOCKED';
  reason: string | null;
  actorUserId: string | null;
  actorName: string | null;
  createdAt: string | null;
}

export interface AdminUserDetail {
  account: AdminUserSummary;
  phoneVerified: boolean;
  emailVerified: boolean;
  loginType: 'LOCAL' | 'GLOBAL' | null;
  updatedAt: string | null;
  failedLoginAttempts: number;
  lockedById: string | null;
  lockedByName: string | null;
  /** Lúc tạo phiên đăng nhập hiện tại; null nếu không có phiên nào đang mở. */
  lastLoginAt: string | null;
  activeSessions: number;
  enterprise: EnterpriseKycResponse | null;
  driver: DriverKycResponse | null;
  lockHistory: AdminUserLockHistoryEntry[];
}

export interface AdminUserQuery {
  q?: string;
  roles?: RoleFilter[];
  status?: AccountStatus;
  kycStatus?: VerifyStatus;
  page?: number;
  size?: number;
}

/** Lỗi API kèm HTTP status để trang phân biệt 403 (không phải SUPER_ADMIN). */
export class AdminUserApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const BASE = '/api/v1/admin/users';

async function readJson<T>(response: Response, fallbackMessage: string): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      response.status === 403 && !payload?.message
        ? 'Chỉ tài khoản SUPER_ADMIN mới được quản lý tài khoản người dùng.'
        : payload?.message || fallbackMessage;
    throw new AdminUserApiError(message, response.status);
  }
  return payload as T;
}

export async function fetchAdminUsers(query: AdminUserQuery): Promise<PageResponse<AdminUserSummary>> {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set('q', query.q.trim());
  query.roles?.forEach((role) => params.append('role', role));
  if (query.status) params.set('status', query.status);
  if (query.kycStatus) params.set('kycStatus', query.kycStatus);
  params.set('page', String(query.page ?? 0));
  params.set('size', String(query.size ?? 20));
  const response = await authFetch(`${BASE}?${params.toString()}`);
  return readJson(response, 'Không tải được danh sách tài khoản.');
}

export async function fetchAdminUser(userId: string): Promise<AdminUserDetail> {
  const response = await authFetch(`${BASE}/${encodeURIComponent(userId)}`);
  return readJson(response, 'Không tải được chi tiết tài khoản.');
}

export async function lockAdminUser(userId: string, reason: string): Promise<AdminUserDetail> {
  const response = await authFetch(`${BASE}/${encodeURIComponent(userId)}/lock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return readJson(response, 'Không khoá được tài khoản.');
}

export async function unlockAdminUser(userId: string, reason?: string): Promise<AdminUserDetail> {
  const response = await authFetch(`${BASE}/${encodeURIComponent(userId)}/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: reason?.trim() || null }),
  });
  return readJson(response, 'Không mở khoá được tài khoản.');
}

/** Trạng thái vận hành bên fleet (AVAILABLE/BUSY/...) để cảnh báo khi khoá tài xế đang chạy chuyến. */
export interface FleetDriverSnapshot {
  id: string;
  status: 'AVAILABLE' | 'BUSY' | 'OFFLINE' | 'INCIDENT';
  verifyStatus: VerifyStatus;
  accountLocked?: boolean;
  currentVehicleId?: string | null;
}

export async function fetchFleetDriverByUser(userId: string): Promise<FleetDriverSnapshot | null> {
  const response = await authFetch(`/api/v1/drivers/user/${encodeURIComponent(userId)}`);
  if (!response.ok) return null;
  return (await response.json().catch(() => null)) as FleetDriverSnapshot | null;
}

export interface WalletSnapshot {
  balance: number;
  holdBalance: number;
  currency: string;
}

/**
 * Chỉ gọi cho doanh nghiệp/tài xế: payment-service tự tạo ví khi chưa có, không
 * nên sinh ví rác cho tài khoản nội bộ.
 */
export async function fetchWalletByUser(userId: string): Promise<WalletSnapshot | null> {
  const response = await authFetch(`/api/v1/wallets/user/${encodeURIComponent(userId)}`);
  if (!response.ok) return null;
  return (await response.json().catch(() => null)) as WalletSnapshot | null;
}

/** Id (claim sub) của admin đang đăng nhập, để ẩn nút tự khoá chính mình. */
export function currentUserIdFromToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = localStorage.getItem('accessToken');
    const payload = token?.split('.')[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return (JSON.parse(json) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}
