/**
 * Hồ sơ thiếu/mất kiện (order-service `ParcelClaimController`, PLAN_BaoThieuKien.md).
 * - Doanh nghiệp: báo thiếu trên đơn đã giao, xem/bổ sung hồ sơ.
 * - Người nhận: báo qua trang tra cứu công khai (không đăng nhập).
 * - Admin (SUPER_ADMIN): xét duyệt, chốt bên chịu và mức xử lý tài xế.
 */
import { authFetch } from './authFetch';
import { API_CONFIG } from '../config/api';
import { tr } from '@/i18n/runtime';

export type ClaimStatus =
  | 'AWAITING_BUSINESS'
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'NEED_INFO'
  | 'APPROVED'
  | 'APPROVED_PLATFORM'
  | 'REJECTED'
  | 'DISMISSED';
export type ClaimSource = 'DRIVER_DECLARED' | 'BUSINESS' | 'RECIPIENT' | 'PICKUP_DISPUTE';
export type ClaimOutcome = 'DRIVER_FAULT' | 'PLATFORM' | 'REJECTED';
export type DriverSanction = 'NONE' | 'WARNING' | 'SUSPEND_7D' | 'SUSPEND_30D' | 'BAN';

export const OPEN_CLAIM_STATUSES: ClaimStatus[] = ['AWAITING_BUSINESS', 'OPEN', 'UNDER_REVIEW', 'NEED_INFO'];
export const SANCTIONS: DriverSanction[] = ['NONE', 'WARNING', 'SUSPEND_7D', 'SUSPEND_30D', 'BAN'];
/** Số ngày khoá ứng với mức xử lý; null = khoá tới khi admin mở; undefined = không khoá. */
export interface ParcelClaimUnit {
  shipmentUnitId: string;
  unitCode: string | null;
  itemName: string | null;
  driverId: string | null;
  declaredValue: number | null;
  goodsPaid: boolean;
  fareShare: number | null;
  escrowStillHeld: boolean;
}

export interface ParcelClaimEvent {
  actorType: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  createdAt: string;
}

export interface ParcelClaimEvidence {
  shipmentUnitId: string | null;
  taskType: string | null;
  taskStatus: string | null;
  eventType: string | null;
  status: string | null;
  description: string | null;
  evidenceImageUrl: string | null;
  driverId: string | null;
  createdAt: string;
}

export interface ParcelClaim {
  id: string;
  claimCode: string;
  orderId: string;
  orderCode: string | null;
  source: ClaimSource;
  status: ClaimStatus;
  liability: string | null;
  reason: string | null;
  description: string | null;
  evidenceUrls: string[];
  requestedAmount: number | null;
  approvedAmount: number | null;
  fareRefundAmount: number | null;
  driverSanction: DriverSanction | null;
  decisionNote: string | null;
  decidedAt: string | null;
  dueAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  units: ParcelClaimUnit[];
  events: ParcelClaimEvent[];
  evidence: ParcelClaimEvidence[];
  reputation: Record<string, number>;
  totalUnits: number | null;
  deliveredAt: string | null;
  paymentMethod: string | null;
  /** Chỉ admin / tài xế thấy: NONE, PENDING (chờ xong chuyến), APPLIED. */
  sanctionStatus?: 'NONE' | 'PENDING' | 'APPLIED' | null;
  sanctionAppliedAt?: string | null;
  driverExplanation?: string | null;
  driverExplainedAt?: string | null;
}

export class ClaimApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function readData<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ClaimApiError(payload?.message || tr('claims.failed'), response.status);
  }
  return (payload?.data ?? payload) as T;
}

function post(url: string, body?: unknown) {
  return authFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
}

const ORDERS = '/api/v1/orders';

// ---------------------------------------------------------------- doanh nghiệp

export async function createClaim(
  orderId: string,
  unitIds: string[],
  description: string,
  evidenceUrls: string[],
): Promise<ParcelClaim> {
  return readData(await post(`${ORDERS}/${encodeURIComponent(orderId)}/claims`, { unitIds, description, evidenceUrls }));
}

export async function fetchOrderClaims(orderId: string): Promise<ParcelClaim[]> {
  return readData(await authFetch(`${ORDERS}/${encodeURIComponent(orderId)}/claims`));
}

export async function fetchMyClaims(): Promise<ParcelClaim[]> {
  return readData(await authFetch(`${ORDERS}/claims/mine`));
}

export async function fetchClaim(claimId: string): Promise<ParcelClaim> {
  return readData(await authFetch(`${ORDERS}/claims/${encodeURIComponent(claimId)}`));
}

export async function replyClaim(claimId: string, note: string, evidenceUrls: string[]): Promise<ParcelClaim> {
  return readData(await post(`${ORDERS}/claims/${encodeURIComponent(claimId)}/reply`, { note, evidenceUrls }));
}

/** Chi tiết đơn (kèm kiện) để DN chọn kiện thiếu khi xác nhận báo của người nhận. */
export async function fetchOrderForClaim(orderId: string): Promise<any> {
  return readData(await authFetch(`${ORDERS}/${encodeURIComponent(orderId)}`));
}

export async function dismissClaim(claimId: string): Promise<ParcelClaim> {
  return readData(await post(`${ORDERS}/claims/${encodeURIComponent(claimId)}/dismiss`));
}

// ---------------------------------------------------------------- người nhận

export async function reportMissingAsRecipient(
  token: string,
  phoneLast4: string,
  receivedCount: number | null,
  description: string,
): Promise<void> {
  const response = await fetch(`${ORDERS}/track/${encodeURIComponent(token)}/missing-report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneLast4, receivedCount, description }),
  });
  await readData(response);
}

// ---------------------------------------------------------------- admin

export async function fetchAdminClaims(status: string): Promise<ParcelClaim[]> {
  return readData(await authFetch(`${ORDERS}/admin/claims?status=${encodeURIComponent(status)}`));
}

export async function fetchAdminClaim(claimId: string): Promise<ParcelClaim> {
  return readData(await authFetch(`${ORDERS}/admin/claims/${encodeURIComponent(claimId)}`));
}

export async function startClaimReview(claimId: string): Promise<ParcelClaim> {
  return readData(await post(`${ORDERS}/admin/claims/${encodeURIComponent(claimId)}/review`));
}

export async function requestClaimInfo(claimId: string, note: string): Promise<ParcelClaim> {
  return readData(await post(`${ORDERS}/admin/claims/${encodeURIComponent(claimId)}/need-info`, { note }));
}

export async function decideClaim(
  claimId: string,
  decision: { outcome: ClaimOutcome; approvedAmount: number | null; sanction: DriverSanction; note: string },
): Promise<ParcelClaim> {
  return readData(await post(`${ORDERS}/admin/claims/${encodeURIComponent(claimId)}/decision`, decision));
}

/** Tách link ảnh (mỗi dòng một link, chỉ https) từ ô nhập. */
/**
 * Tải một ảnh bằng chứng của doanh nghiệp lên S3 (bucket private) qua URL ký sẵn
 * của storage-service; trả fileUrl gốc để gửi kèm hồ sơ. Xem ảnh phải qua
 * getEvidenceViewUrl.
 */
export async function uploadClaimEvidence(file: File): Promise<string> {
  const query = new URLSearchParams({
    fileName: file.name || 'evidence.jpg',
    contentType: file.type || 'image/jpeg',
  });
  const presign = await authFetch(`${API_CONFIG.apiBaseUrl}/v1/upload/business/claim-evidence/presigned-url?${query.toString()}`);
  if (!presign.ok) {
    const payload = await presign.json().catch(() => null);
    throw new Error(payload?.message || tr('claims.photoUploadFailed'));
  }
  const { uploadUrl, fileUrl } = await presign.json();
  const put = await fetch(uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type || 'image/jpeg' },
  });
  if (!put.ok) throw new Error(tr('claims.photoUploadFailed'));
  return fileUrl as string;
}
