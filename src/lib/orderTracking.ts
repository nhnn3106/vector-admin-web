/**
 * Link theo dõi đơn công khai cho người nhận (trang `/track/[token]`).
 *
 * - Người nhận: gọi `GET /api/v1/orders/track/{token}` KHÔNG kèm token đăng
 *   nhập — gateway và order-service chỉ mở đúng đường này.
 * - Doanh nghiệp: lấy link qua `GET /api/v1/orders/{id}/tracking-link` (chỉ chủ
 *   đơn), rồi tự gửi cho người nhận. Hệ thống không tự nhắn tin/gửi thông báo.
 */
import { authFetch } from './authFetch';
import { tr } from '@/i18n/runtime';

export interface PublicTrackingTimelineEntry {
  status: string;
  title: string;
  problem: boolean;
  at: string | null;
}

export interface PublicTrackingCashOnDelivery {
  goodsAmount: number;
  shippingFee: number;
  totalAmount: number;
}

export interface PublicTrackingDriver {
  name: string | null;
  plateNumber: string | null;
}

/** Khớp `PublicOrderTrackingResponse` của order-service — chỉ gồm trường an toàn để lộ. */
export interface PublicOrderTracking {
  orderCode: string;
  status: string;
  statusLabel: string;
  serviceLabel: string;
  createdAt: string | null;
  deliveredAt: string | null;
  estimatedDeliveryAt: string | null;
  pickupArea: string | null;
  deliveryArea: string | null;
  senderName: string | null;
  receiverNameMasked: string | null;
  receiverPhoneMasked: string | null;
  packageCount: number;
  deliveredPackageCount: number;
  cashOnDelivery: PublicTrackingCashOnDelivery | null;
  drivers: PublicTrackingDriver[];
  timeline: PublicTrackingTimelineEntry[];
}

export class TrackingNotFoundError extends Error {}

export async function fetchPublicTracking(token: string, signal?: AbortSignal): Promise<PublicOrderTracking> {
  const response = await fetch(`/api/v1/orders/track/${encodeURIComponent(token)}`, {
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  });
  // Gateway trả 401 khi token sai định dạng (không khớp đường công khai) — với
  // người nhận thì cũng chỉ là "link không đúng".
  if (response.status === 404 || response.status === 401 || response.status === 400) {
    throw new TrackingNotFoundError(tr('lib.orderTracking.notFound'));
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.data) {
    throw new Error(payload?.message || tr('lib.orderTracking.loadFailed'));
  }
  return payload.data as PublicOrderTracking;
}

interface TrackingLink {
  orderCode: string;
  token: string;
  path: string;
}

/** Link không đổi theo thời gian — nhớ trong phiên để bấm lại không gọi API lần nữa. */
const linkCache = new Map<string, TrackingLink>();

export async function fetchTrackingLink(orderId: string): Promise<TrackingLink> {
  const cached = linkCache.get(orderId);
  if (cached) return cached;
  const response = await authFetch(`/api/v1/orders/${encodeURIComponent(orderId)}/tracking-link`);
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.data?.path) {
    throw new Error(payload?.message || tr('lib.orderTracking.linkFailed'));
  }
  const link = payload.data as TrackingLink;
  linkCache.set(orderId, link);
  return link;
}

/**
 * Ghép link đầy đủ theo origin của chính trang web đang mở (cổng doanh nghiệp),
 * nên backend không cần biết domain web.
 */
export function absoluteTrackingUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

/**
 * `navigator.clipboard` chỉ có trên HTTPS/localhost — mở web qua IP LAN (http)
 * thì phải lùi về `execCommand('copy')`.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // thử cách cũ bên dưới
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

/** Bước của thanh tiến trình; null = đơn không đi theo luồng thường (huỷ/hoàn). */
export const TRACKING_STEPS = [tr('lib.orderTracking.steps.created'), tr('lib.orderTracking.steps.assigned'), tr('lib.orderTracking.steps.pickedUp'), tr('lib.orderTracking.steps.inTransit'), tr('lib.orderTracking.steps.delivered')];

const STEP_BY_STATUS: Record<string, number> = {
  PAYMENT_PENDING: 0,
  CREATED: 0,
  PARTIALLY_ASSIGNED: 1,
  ASSIGNED: 1,
  PICKING_UP: 1,
  PARTIALLY_PICKED_UP: 2,
  PICKED_UP: 2,
  PARTIALLY_IN_TRANSIT: 3,
  IN_TRANSIT: 3,
  PARTIALLY_DELIVERED: 3,
  DELIVERED: 4,
};

export function trackingStep(tracking: Pick<PublicOrderTracking, 'status' | 'timeline'>): number | null {
  if (tracking.status in STEP_BY_STATUS) return STEP_BY_STATUS[tracking.status];
  if (tracking.status === 'DELAYED') {
    // Chậm trễ không làm lùi tiến trình: lấy mốc gần nhất còn thuộc luồng thường.
    const last = tracking.timeline.find((entry) => entry.status in STEP_BY_STATUS);
    return last ? STEP_BY_STATUS[last.status] : 0;
  }
  return null;
}
