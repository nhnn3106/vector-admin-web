/**
 * Hạng thành viên và đánh giá tài xế — gọi order-service qua gateway
 * (/api/v1/ratings, /api/v1/tiers). Dùng chung cho lịch sử đơn, theo dõi đơn,
 * trang tài khoản và trang tài xế của admin.
 */
import { authFetch } from './authFetch';

export type MembershipTier = 'DONG' | 'BAC' | 'VANG' | 'KIM_CUONG';

export interface DriverRating {
  orderId: string;
  orderCode?: string | null;
  driverId: string;
  stars: number;
  comment?: string | null;
  createdAt?: string;
  updatedAt?: string;
  editableUntil?: string | null;
  editable: boolean;
}

export interface EnterpriseTier {
  enterpriseId?: string | null;
  tier: MembershipTier;
  tierLabel: string;
  deliveredOrders: number;
  windowDays: number;
  discountRate: number;
  evaluatedAt?: string | null;
  nextTier?: {
    tier: MembershipTier;
    tierLabel: string;
    minDeliveredOrders: number;
    discountRate: number;
  } | null;
}

export interface DriverTier {
  driverId: string;
  tier: MembershipTier;
  tierLabel: string;
  avgRating: number;
  ratingCount: number;
  successRate: number;
  onTimeRate: number;
  deliveryCount: number;
  windowDays: number;
  platformFeeRate: number;
  evaluatedAt?: string | null;
}

/** Màu huy hiệu theo hạng — giữ cùng một bảng ở mọi màn. */
export const TIER_STYLE: Record<MembershipTier, { badge: string; ring: string; accent: string }> = {
  DONG: { badge: 'bg-orange-50 text-orange-800 border-orange-200', ring: 'ring-orange-200', accent: 'bg-orange-400' },
  BAC: { badge: 'bg-slate-100 text-slate-700 border-slate-300', ring: 'ring-slate-300', accent: 'bg-slate-400' },
  VANG: { badge: 'bg-amber-50 text-amber-800 border-amber-300', ring: 'ring-amber-300', accent: 'bg-amber-400' },
  KIM_CUONG: { badge: 'bg-sky-50 text-sky-800 border-sky-300', ring: 'ring-sky-300', accent: 'bg-sky-500' },
};

export const formatPercent = (rate: number | null | undefined, digits = 0) =>
  `${((Number(rate) || 0) * 100).toFixed(digits).replace('.', ',')}%`;

const TERMINAL_UNIT_STATUSES = new Set(['DELIVERED', 'CANCELED', 'RETURNED']);

/**
 * Đơn đã có ít nhất một kiện giao thành công — khớp DriverRatingService#isRatable.
 * Đơn chia nhiều xe: tài xế giao xong phần mình là chấm được ngay, không phải
 * chờ các xe khác (ai được chấm xem getRatableDriverIds).
 */
export function isRatableOrder(order: any): boolean {
  return order?.status === 'DELIVERED' || order?.status === 'PARTIALLY_DELIVERED';
}

/**
 * Tài xế đã giao xong phần của mình — khớp DriverRatingService#ratableDriverIds:
 * có ít nhất một kiện DELIVERED và mọi kiện của tài xế đó đã chốt (giao / huỷ /
 * hoàn). Kiện chưa từng lên xe (CREATED, hoặc CANCELED không có tài xế) không
 * thuộc ai — không rơi về tài xế của đơn, nếu không một kiện đang chờ xe sẽ chặn
 * việc chấm tài xế đã giao. Đơn cũ không có kiện thì lấy tài xế của đơn.
 */
export function getRatableDriverIds(order: any): string[] {
  const units = Array.isArray(order?.shipmentUnits) ? order.shipmentUnits : [];
  if (units.length === 0) {
    return order?.driverId ? [order.driverId] : [];
  }
  const perUnitDrivers = units.some((unit: any) => unit?.driverId);
  const unitsByDriver = new Map<string, any[]>();
  for (const unit of units) {
    const neverCarried = unit?.status === 'CREATED' || unit?.status === 'CANCELED';
    const driverId = unit?.driverId || (perUnitDrivers && neverCarried ? null : order?.driverId);
    if (!driverId) continue;
    unitsByDriver.set(driverId, [...(unitsByDriver.get(driverId) || []), unit]);
  }
  return [...unitsByDriver.entries()]
    .filter(([, driverUnits]) =>
      driverUnits.some((unit) => unit?.status === 'DELIVERED')
      && driverUnits.every((unit) => TERMINAL_UNIT_STATUSES.has(unit?.status)))
    .map(([driverId]) => driverId);
}

async function readData<T>(response: Response, fallbackMessage: string): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.message || fallbackMessage);
  }
  return result?.data as T;
}

export async function fetchRatingsForOrders(orderIds: string[]): Promise<DriverRating[]> {
  if (orderIds.length === 0) return [];
  const params = new URLSearchParams();
  orderIds.forEach((id) => params.append('orderIds', id));
  const response = await authFetch(`/api/v1/ratings?${params.toString()}`);
  return (await readData<DriverRating[]>(response, 'Không tải được đánh giá.')) || [];
}

export async function saveDriverRating(
  orderId: string,
  driverId: string,
  stars: number,
  comment: string,
): Promise<DriverRating> {
  const response = await authFetch(`/api/v1/ratings/orders/${orderId}/drivers/${driverId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stars, comment: comment.trim() || null }),
  });
  return readData<DriverRating>(response, 'Không lưu được đánh giá.');
}

export async function fetchMyEnterpriseTier(): Promise<EnterpriseTier> {
  const response = await authFetch('/api/v1/tiers/enterprises/me');
  return readData<EnterpriseTier>(response, 'Không tải được hạng thành viên.');
}

export async function fetchDriverTiers(driverIds: string[]): Promise<DriverTier[]> {
  if (driverIds.length === 0) return [];
  const params = new URLSearchParams();
  driverIds.forEach((id) => params.append('ids', id));
  const response = await authFetch(`/api/v1/tiers/drivers?${params.toString()}`);
  return (await readData<DriverTier[]>(response, 'Không tải được hạng tài xế.')) || [];
}

/** Khoá tra đánh giá theo (đơn, tài xế). */
export const ratingKey = (orderId: string, driverId: string) => `${orderId}:${driverId}`;

export function indexRatings(ratings: DriverRating[]): Record<string, DriverRating> {
  return Object.fromEntries(ratings.map((rating) => [ratingKey(rating.orderId, rating.driverId), rating]));
}
