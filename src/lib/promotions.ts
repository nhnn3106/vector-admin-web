/**
 * Chương trình khuyến mãi do admin tạo (order-service
 * `/api/v1/enterprise-loyalty/admin/promotions`, xem PLAN_KhuyenMai_Admin.md).
 * Chỉ SUPER_ADMIN đọc và ghi.
 */
import { authFetch } from './authFetch';

export type PromotionStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED';
export type PromotionTrigger = 'ORDER_MILESTONE' | 'BULK_GRANT' | 'MONTHLY_LOYALTY';
export type PromotionDiscountType = 'PERCENT' | 'FIXED';
export type PromotionWindow = 'CAMPAIGN_PERIOD' | 'PREVIOUS_MONTH' | 'LAST_N_DAYS' | 'LIFETIME';

export interface PromotionMilestone {
  orders: number;
  rate: number;
}

export interface PromotionCampaign {
  id: string;
  name: string;
  description: string | null;
  status: PromotionStatus;
  triggerType: PromotionTrigger;
  requiredCompletedOrders: number | null;
  countingWindow: PromotionWindow | null;
  windowDays: number | null;
  minCountedBaseFee: number;
  repeatable: boolean;
  eligibleTiers: string[];
  newEnterpriseOnly: boolean;
  targetEnterpriseIds: string[];
  discountType: PromotionDiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderBaseFee: number;
  serviceTypes: string[];
  totalQuota: number | null;
  maxPerEnterprise: number;
  budgetAmount: number | null;
  startsAt: string;
  endsAt: string | null;
  voucherValidDays: number;
  voucherExpiresAt: string | null;
  loyaltyMilestones: PromotionMilestone[];
  minRedemptionRatio: number | null;
  issuedCount: number;
  issuedValue: number;
  usedCount: number;
  usedAmount: number;
  availableCount: number;
  revokedCount: number;
  enterpriseCount: number;
  conditionsLocked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PromotionPreview {
  eligibleEnterprises: number;
  vouchersToIssue: number;
  estimatedMaxCost: number;
  quotaRemaining: number | null;
  budgetRemaining: number | null;
}

export interface GrantResult {
  issued: number;
  eligibleEnterprises: number;
  stoppedByQuotaOrBudget: boolean;
}

export interface PromotionVoucher {
  id: string;
  code: string;
  enterpriseId: string;
  ownerUserId: string;
  voucherAmount: number;
  minimumEligibleBaseShippingFee: number;
  status: string;
  issuedAt: string;
  expiresAt: string;
  usedAt: string | null;
  usedOrderCode: string | null;
  appliedAmount: number | null;
  discountType: PromotionDiscountType | null;
  discountRate: number | null;
  deliveredOrderCount: number | null;
  milestoneOrderCount: number | null;
  revokedAt: string | null;
}

/** Body gửi lên khi tạo / sửa (khớp PromotionCampaignRequest bên order-service). */
export interface PromotionRequest {
  name: string;
  description?: string | null;
  triggerType?: PromotionTrigger;
  requiredCompletedOrders?: number | null;
  countingWindow?: PromotionWindow | null;
  windowDays?: number | null;
  minCountedBaseFee?: number;
  repeatable?: boolean;
  eligibleTiers?: string[];
  newEnterpriseOnly?: boolean;
  targetEnterpriseIds?: string[];
  discountType?: PromotionDiscountType;
  discountValue?: number;
  maxDiscountAmount?: number | null;
  minOrderBaseFee?: number;
  serviceTypes?: string[];
  totalQuota?: number | null;
  maxPerEnterprise?: number;
  budgetAmount?: number | null;
  startsAt?: string;
  endsAt?: string | null;
  voucherValidDays?: number;
  voucherExpiresAt?: string | null;
  loyaltyMilestones?: PromotionMilestone[];
  minRedemptionRatio?: number;
}

export class PromotionApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const BASE = '/api/v1/enterprise-loyalty/admin/promotions';

/** Mã lỗi nghiệp vụ backend → câu tiếng Việt cho admin. */
const ERROR_CODES: Record<string, string> = {
  PROMOTION_ENDED: 'Chương trình đã kết thúc, không sửa được nữa.',
  PROMOTION_CANNOT_ACTIVATE: 'Chỉ kích hoạt được chương trình nháp hoặc đang tạm dừng.',
  PROMOTION_NOT_ACTIVE: 'Chỉ tạm dừng được chương trình đang chạy.',
  PROMOTION_MONTHLY_CANNOT_END: 'Chương trình tri ân hằng tháng chỉ tạm dừng được, không kết thúc.',
  PROMOTION_ONLY_EMPTY_DRAFT_CAN_BE_DELETED: 'Chỉ xoá được bản nháp chưa phát voucher nào.',
  PROMOTION_NOT_BULK_GRANT: 'Chỉ chương trình "Phát hàng loạt" mới phát ngay được.',
  PROMOTION_NOT_RUNNING: 'Chương trình chưa chạy (chưa kích hoạt, chưa tới ngày bắt đầu hoặc đã hết hạn).',
  VOUCHER_NOT_REVOCABLE: 'Voucher đã dùng hoặc đã bị thu hồi.',
};

export function promotionErrorMessage(status: number, payload: { message?: string; error?: string } | null,
  fallback: string): string {
  if (status === 403) return 'Chỉ tài khoản SUPER_ADMIN mới quản lý được khuyến mãi.';
  const raw = payload?.message || payload?.error || '';
  return ERROR_CODES[raw] ?? (raw || fallback);
}

async function readData<T>(response: Response, fallback: string): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new PromotionApiError(promotionErrorMessage(response.status, payload, fallback), response.status);
  }
  return (payload?.data ?? payload) as T;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export async function fetchPromotions(status: PromotionStatus | 'ALL' = 'ALL'): Promise<PromotionCampaign[]> {
  return readData(await authFetch(`${BASE}?status=${status}`), 'Không tải được danh sách khuyến mãi.');
}

export async function fetchPromotion(id: string): Promise<PromotionCampaign> {
  return readData(await authFetch(`${BASE}/${id}`), 'Không tải được chương trình.');
}

export async function fetchPromotionVouchers(id: string): Promise<PromotionVoucher[]> {
  return readData(await authFetch(`${BASE}/${id}/vouchers?page=0&size=100`), 'Không tải được danh sách voucher.');
}

export async function createPromotion(request: PromotionRequest): Promise<PromotionCampaign> {
  return readData(await authFetch(BASE, json('POST', request)), 'Không tạo được chương trình.');
}

export async function updatePromotion(id: string, request: PromotionRequest): Promise<PromotionCampaign> {
  return readData(await authFetch(`${BASE}/${id}`, json('PUT', request)), 'Không lưu được chương trình.');
}

export async function deletePromotion(id: string): Promise<void> {
  await readData(await authFetch(`${BASE}/${id}`, json('DELETE')), 'Không xoá được chương trình.');
}

export async function previewPromotionDraft(request: PromotionRequest): Promise<PromotionPreview> {
  return readData(await authFetch(`${BASE}/preview`, json('POST', request)), 'Không xem trước được.');
}

export async function previewPromotion(id: string): Promise<PromotionPreview> {
  return readData(await authFetch(`${BASE}/${id}/preview`, json('POST')), 'Không xem trước được.');
}

export type PromotionAction = 'activate' | 'pause' | 'end';

export async function changePromotionStatus(id: string, action: PromotionAction): Promise<PromotionCampaign> {
  return readData(await authFetch(`${BASE}/${id}/${action}`, json('POST')), 'Không đổi được trạng thái.');
}

export async function grantPromotion(id: string): Promise<GrantResult> {
  return readData(await authFetch(`${BASE}/${id}/grant`, json('POST')), 'Không phát được voucher.');
}

export async function revokePromotionVoucher(voucherId: string): Promise<void> {
  await readData(await authFetch(`${BASE}/vouchers/${voucherId}/revoke`, json('POST')), 'Không thu hồi được voucher.');
}

// ── Nhãn hiển thị ───────────────────────────────────────────────────────────

const VND = new Intl.NumberFormat('vi-VN');
export const formatVnd = (value: number | null | undefined) => `${VND.format(Math.round(value ?? 0))}đ`;
export const formatRate = (rate: number | null | undefined) =>
  `${((rate ?? 0) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

export const STATUS_LABELS: Record<PromotionStatus, string> = {
  DRAFT: 'Nháp',
  ACTIVE: 'Đang chạy',
  PAUSED: 'Tạm dừng',
  ENDED: 'Đã kết thúc',
};

// Badge trạng thái: nền trung tính, màu chỉ ở chữ (không dùng nền nhạt cùng màu chữ).
const BADGE_BASE = 'border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900';
export const STATUS_STYLES: Record<PromotionStatus, string> = {
  DRAFT: `${BADGE_BASE} text-slate-600 dark:text-slate-300`,
  ACTIVE: `${BADGE_BASE} text-green-700 dark:text-green-400`,
  PAUSED: `${BADGE_BASE} text-amber-700 dark:text-amber-400`,
  ENDED: `${BADGE_BASE} text-slate-500 dark:text-slate-400`,
};

export const TRIGGER_LABELS: Record<PromotionTrigger, string> = {
  ORDER_MILESTONE: 'Theo mốc số đơn',
  BULK_GRANT: 'Phát hàng loạt',
  MONTHLY_LOYALTY: 'Tri ân hằng tháng',
};

export const WINDOW_LABELS: Record<PromotionWindow, string> = {
  CAMPAIGN_PERIOD: 'trong thời gian chương trình',
  PREVIOUS_MONTH: 'trong tháng trước',
  LAST_N_DAYS: 'trong N ngày gần nhất',
  LIFETIME: 'từ trước tới nay',
};

export const TIER_LABELS: Record<string, string> = {
  DONG: 'Đồng',
  BAC: 'Bạc',
  VANG: 'Vàng',
  KIM_CUONG: 'Kim cương',
};

export const SERVICE_LABELS: Record<string, string> = {
  STANDARD: 'Tiêu chuẩn',
  EXPRESS: 'Hoả tốc',
};

export const VOUCHER_STATUS_LABELS: Record<string, string> = {
  AVAILABLE: 'Chưa dùng',
  USED: 'Đã dùng',
  EXPIRED: 'Hết hạn',
  REVOKED: 'Đã thu hồi',
  SUPERSEDED: 'Đã thay thế',
};

/** "Giảm 20%, tối đa 30.000đ" / "Giảm 25.000đ". */
export function discountSummary(c: Pick<PromotionCampaign, 'discountType' | 'discountValue' | 'maxDiscountAmount' | 'triggerType' | 'loyaltyMilestones'>): string {
  if (c.triggerType === 'MONTHLY_LOYALTY') {
    const rates = c.loyaltyMilestones.map((m) => formatRate(m.rate)).join(' / ');
    return `${rates} cước trung bình, tối đa ${formatVnd(c.maxDiscountAmount)}`;
  }
  return c.discountType === 'PERCENT'
    ? `Giảm ${formatRate(c.discountValue)}, tối đa ${formatVnd(c.maxDiscountAmount)}`
    : `Giảm ${formatVnd(c.discountValue)}`;
}

/** Điều kiện nhận tóm tắt một dòng cho bảng danh sách. */
export function conditionSummary(c: PromotionCampaign): string {
  if (c.triggerType === 'MONTHLY_LOYALTY') {
    return `Mốc ${c.loyaltyMilestones.map((m) => m.orders).join(' / ')} đơn giao thành công tháng trước`;
  }
  const parts: string[] = [];
  if (c.requiredCompletedOrders) {
    const window = c.countingWindow === 'LAST_N_DAYS'
      ? `trong ${c.windowDays} ngày gần nhất`
      : c.countingWindow ? WINDOW_LABELS[c.countingWindow] : '';
    parts.push(`${c.repeatable ? 'Mỗi' : 'Đủ'} ${c.requiredCompletedOrders} đơn hoàn thành ${window}`.trim());
  } else {
    parts.push('Mọi doanh nghiệp');
  }
  if (c.eligibleTiers.length) parts.push(`hạng ${c.eligibleTiers.map((t) => TIER_LABELS[t] ?? t).join(', ')}`);
  if (c.newEnterpriseOnly) parts.push('chỉ doanh nghiệp mới');
  if (c.targetEnterpriseIds.length) parts.push(`${c.targetEnterpriseIds.length} doanh nghiệp chỉ định`);
  return parts.join(' · ');
}

export function quotaSummary(c: PromotionCampaign): string {
  return c.totalQuota == null ? `${c.issuedCount} / không giới hạn` : `${c.issuedCount} / ${c.totalQuota}`;
}

export function budgetSummary(c: PromotionCampaign): string {
  return c.budgetAmount == null
    ? `${formatVnd(c.issuedValue)} / không giới hạn`
    : `${formatVnd(c.issuedValue)} / ${formatVnd(c.budgetAmount)}`;
}

/** "2026-10-20T08:00:00" → "20/10/2026 08:00"; null → "—". */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Các nút thao tác được phép theo trạng thái. */
export function availableActions(c: Pick<PromotionCampaign, 'status' | 'triggerType' | 'issuedCount'>) {
  const monthly = c.triggerType === 'MONTHLY_LOYALTY';
  return {
    activate: c.status === 'DRAFT' || c.status === 'PAUSED',
    pause: c.status === 'ACTIVE',
    end: !monthly && c.status !== 'ENDED',
    grant: c.triggerType === 'BULK_GRANT' && c.status === 'ACTIVE',
    edit: c.status !== 'ENDED',
    remove: !monthly && c.status === 'DRAFT' && c.issuedCount === 0,
  };
}

// ── Form ────────────────────────────────────────────────────────────────────

/** Trạng thái form: giữ chuỗi như ô nhập, chỉ đổi sang số lúc gửi. */
export interface PromotionForm {
  name: string;
  description: string;
  triggerType: Exclude<PromotionTrigger, 'MONTHLY_LOYALTY'>;
  requiredCompletedOrders: string;
  countingWindow: PromotionWindow;
  windowDays: string;
  minCountedBaseFee: string;
  repeatable: boolean;
  maxPerEnterprise: string;
  eligibleTiers: string[];
  newEnterpriseOnly: boolean;
  targetEnterpriseIds: string;
  discountType: PromotionDiscountType;
  discountPercent: string;
  discountAmount: string;
  maxDiscountAmount: string;
  minOrderBaseFee: string;
  serviceTypes: string[];
  totalQuota: string;
  budgetAmount: string;
  startsAt: string;
  endsAt: string;
  voucherValidDays: string;
  voucherExpiresAt: string;
}

/** "2026-10-20T08:00:00" → giá trị cho &lt;input type="datetime-local"&gt;. */
export const toInputDateTime = (value: string | null | undefined) => (value ? value.slice(0, 16) : '');

const pad = (n: number) => String(n).padStart(2, '0');
const localInput = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

export function emptyPromotionForm(now: Date = new Date()): PromotionForm {
  const start = new Date(now);
  start.setSeconds(0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 30);
  return {
    name: '',
    description: '',
    triggerType: 'ORDER_MILESTONE',
    requiredCompletedOrders: '10',
    countingWindow: 'CAMPAIGN_PERIOD',
    windowDays: '30',
    minCountedBaseFee: '0',
    repeatable: false,
    maxPerEnterprise: '1',
    eligibleTiers: [],
    newEnterpriseOnly: false,
    targetEnterpriseIds: '',
    discountType: 'FIXED',
    discountPercent: '10',
    discountAmount: '20000',
    maxDiscountAmount: '30000',
    minOrderBaseFee: '0',
    serviceTypes: [],
    totalQuota: '',
    budgetAmount: '',
    startsAt: localInput(start),
    endsAt: localInput(end),
    voucherValidDays: '30',
    voucherExpiresAt: '',
  };
}

export function promotionFormFrom(c: PromotionCampaign): PromotionForm {
  return {
    name: c.name,
    description: c.description ?? '',
    triggerType: c.triggerType === 'BULK_GRANT' ? 'BULK_GRANT' : 'ORDER_MILESTONE',
    requiredCompletedOrders: c.requiredCompletedOrders?.toString() ?? '',
    countingWindow: c.countingWindow ?? 'LIFETIME',
    windowDays: c.windowDays?.toString() ?? '30',
    minCountedBaseFee: String(c.minCountedBaseFee ?? 0),
    repeatable: c.repeatable,
    maxPerEnterprise: String(c.maxPerEnterprise),
    eligibleTiers: c.eligibleTiers,
    newEnterpriseOnly: c.newEnterpriseOnly,
    targetEnterpriseIds: c.targetEnterpriseIds.join('\n'),
    discountType: c.discountType,
    discountPercent: c.discountType === 'PERCENT' ? String(Math.round(c.discountValue * 10000) / 100) : '10',
    discountAmount: c.discountType === 'FIXED' ? String(c.discountValue) : '20000',
    maxDiscountAmount: c.maxDiscountAmount?.toString() ?? '30000',
    minOrderBaseFee: String(c.minOrderBaseFee ?? 0),
    serviceTypes: c.serviceTypes,
    totalQuota: c.totalQuota?.toString() ?? '',
    budgetAmount: c.budgetAmount?.toString() ?? '',
    startsAt: toInputDateTime(c.startsAt),
    endsAt: toInputDateTime(c.endsAt),
    voucherValidDays: String(c.voucherValidDays),
    voucherExpiresAt: toInputDateTime(c.voucherExpiresAt),
  };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Danh sách mã doanh nghiệp nhập tay (mỗi dòng hoặc cách nhau bởi dấu phẩy). */
export function parseEnterpriseIds(raw: string): { ids: string[]; invalid: string[] } {
  const tokens = raw.split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean);
  const ids = [...new Set(tokens.filter((t) => UUID_PATTERN.test(t)).map((t) => t.toLowerCase()))];
  return { ids, invalid: tokens.filter((t) => !UUID_PATTERN.test(t)) };
}

const num = (value: string) => (value.trim() === '' ? null : Number(value));
const isWhole = (value: number | null) => value != null && Number.isInteger(value);

/**
 * Kiểm tra form phía trình duyệt (backend vẫn kiểm lại). Trả danh sách lỗi
 * tiếng Việt; rỗng = hợp lệ.
 */
export function validatePromotionForm(form: PromotionForm): string[] {
  const errors: string[] = [];
  if (!form.name.trim()) errors.push('Nhập tên chương trình.');
  const required = num(form.requiredCompletedOrders);
  if (form.triggerType === 'ORDER_MILESTONE' && (!isWhole(required) || required! < 1)) {
    errors.push('Số đơn hoàn thành cần đạt phải là số nguyên từ 1 trở lên.');
  }
  if (form.triggerType === 'BULK_GRANT' && required != null && (!isWhole(required) || required < 1)) {
    errors.push('Số đơn tối thiểu phải là số nguyên từ 1 trở lên (hoặc để trống).');
  }
  if (form.countingWindow === 'LAST_N_DAYS' && (!isWhole(num(form.windowDays)) || num(form.windowDays)! < 1)) {
    errors.push('Số ngày gần nhất phải là số nguyên từ 1 trở lên.');
  }
  if (form.discountType === 'PERCENT') {
    const percent = num(form.discountPercent);
    if (percent == null || percent <= 0 || percent > 100) errors.push('Phần trăm giảm phải trong khoảng 0–100.');
    const cap = num(form.maxDiscountAmount);
    if (cap == null || cap <= 0) errors.push('Giảm theo % cần mức giảm tối đa lớn hơn 0.');
  } else {
    const amount = num(form.discountAmount);
    if (amount == null || amount <= 0) errors.push('Số tiền giảm phải lớn hơn 0.');
  }
  const perEnterprise = num(form.maxPerEnterprise);
  if ((form.repeatable || form.triggerType === 'BULK_GRANT') && (!isWhole(perEnterprise) || perEnterprise! < 1)) {
    errors.push('Số voucher tối đa mỗi doanh nghiệp phải từ 1 trở lên.');
  }
  const quota = num(form.totalQuota);
  if (quota != null && (!isWhole(quota) || quota < 1)) errors.push('Tổng số voucher phải là số nguyên từ 1 (hoặc để trống).');
  const budget = num(form.budgetAmount);
  if (budget != null && budget <= 0) errors.push('Ngân sách phải lớn hơn 0 (hoặc để trống).');
  for (const [label, value] of [['Cước tối thiểu để tính đơn', form.minCountedBaseFee], ['Cước tối thiểu để dùng voucher', form.minOrderBaseFee]] as const) {
    const v = num(value);
    if (v != null && v < 0) errors.push(`${label} không được âm.`);
  }
  if (!form.startsAt) errors.push('Chọn ngày bắt đầu.');
  if (form.endsAt && form.startsAt && form.endsAt <= form.startsAt) errors.push('Ngày kết thúc phải sau ngày bắt đầu.');
  const validDays = num(form.voucherValidDays);
  if (!isWhole(validDays) || validDays! < 1) errors.push('Hạn dùng voucher phải là số ngày từ 1 trở lên.');
  const { invalid } = parseEnterpriseIds(form.targetEnterpriseIds);
  if (invalid.length) errors.push(`Mã doanh nghiệp không hợp lệ: ${invalid.slice(0, 3).join(', ')}${invalid.length > 3 ? '…' : ''}`);
  return errors;
}

/** Form → body gửi backend (giá trị % đổi sang tỉ lệ 0–1). */
export function promotionRequestFrom(form: PromotionForm): PromotionRequest {
  const percent = form.discountType === 'PERCENT';
  const required = num(form.requiredCompletedOrders);
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    triggerType: form.triggerType,
    requiredCompletedOrders: required,
    countingWindow: required == null && form.triggerType === 'BULK_GRANT' ? null : form.countingWindow,
    windowDays: form.countingWindow === 'LAST_N_DAYS' ? num(form.windowDays) : null,
    minCountedBaseFee: num(form.minCountedBaseFee) ?? 0,
    repeatable: form.triggerType === 'ORDER_MILESTONE' && form.repeatable,
    eligibleTiers: form.eligibleTiers,
    newEnterpriseOnly: form.newEnterpriseOnly,
    targetEnterpriseIds: parseEnterpriseIds(form.targetEnterpriseIds).ids,
    discountType: form.discountType,
    discountValue: percent ? Number(form.discountPercent) / 100 : Number(form.discountAmount),
    maxDiscountAmount: percent ? num(form.maxDiscountAmount) : null,
    minOrderBaseFee: num(form.minOrderBaseFee) ?? 0,
    serviceTypes: form.serviceTypes,
    totalQuota: num(form.totalQuota),
    maxPerEnterprise: num(form.maxPerEnterprise) ?? 1,
    budgetAmount: num(form.budgetAmount),
    startsAt: form.startsAt,
    endsAt: form.endsAt || null,
    voucherValidDays: num(form.voucherValidDays) ?? 30,
    voucherExpiresAt: form.voucherExpiresAt || null,
  };
}

/** Form riêng của chương trình tri ân hằng tháng. */
export interface MonthlyLoyaltyForm {
  name: string;
  description: string;
  milestones: { orders: string; percent: string }[];
  maxDiscountAmount: string;
  voucherValidDays: string;
  minRedemptionPercent: string;
}

export function monthlyFormFrom(c: PromotionCampaign): MonthlyLoyaltyForm {
  return {
    name: c.name,
    description: c.description ?? '',
    milestones: c.loyaltyMilestones.map((m) => ({ orders: String(m.orders), percent: String(Math.round(m.rate * 10000) / 100) })),
    maxDiscountAmount: String(c.maxDiscountAmount ?? 0),
    voucherValidDays: String(c.voucherValidDays),
    minRedemptionPercent: String(Math.round((c.minRedemptionRatio ?? 0.8) * 10000) / 100),
  };
}

export function validateMonthlyForm(form: MonthlyLoyaltyForm): string[] {
  const errors: string[] = [];
  if (!form.milestones.length) errors.push('Cần ít nhất một mốc.');
  const seen = new Set<number>();
  for (const m of form.milestones) {
    const orders = num(m.orders);
    const percent = num(m.percent);
    if (!isWhole(orders) || orders! < 1 || percent == null || percent <= 0 || percent > 100) {
      errors.push('Mỗi mốc cần số đơn nguyên từ 1 và % giảm trong khoảng 0–100.');
      break;
    }
    if (seen.has(orders!)) {
      errors.push('Các mốc số đơn không được trùng nhau.');
      break;
    }
    seen.add(orders!);
  }
  const cap = num(form.maxDiscountAmount);
  if (cap == null || cap <= 0) errors.push('Mức giảm tối đa phải lớn hơn 0.');
  const days = num(form.voucherValidDays);
  if (!isWhole(days) || days! < 1) errors.push('Hạn dùng phải là số ngày từ 1 trở lên.');
  const ratio = num(form.minRedemptionPercent);
  if (ratio == null || ratio <= 0 || ratio > 100) errors.push('Tỉ lệ cước tối thiểu phải trong khoảng 0–100%.');
  return errors;
}

export function monthlyRequestFrom(form: MonthlyLoyaltyForm): PromotionRequest {
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    loyaltyMilestones: form.milestones
      .map((m) => ({ orders: Number(m.orders), rate: Number(m.percent) / 100 }))
      .sort((a, b) => a.orders - b.orders),
    maxDiscountAmount: Number(form.maxDiscountAmount),
    voucherValidDays: Number(form.voucherValidDays),
    minRedemptionRatio: Number(form.minRedemptionPercent) / 100,
  };
}
