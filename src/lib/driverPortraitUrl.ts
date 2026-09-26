import { API_CONFIG } from '../config/api';
import { authFetch } from './authFetch';

/**
 * Link xem ảnh chân dung tài xế (bucket private). Doanh nghiệp phải kèm orderId:
 * storage-service chỉ cấp link khi tài xế đang được gán cho đơn của chính họ.
 * Trả về null khi tài xế chưa có ảnh hoặc không có quyền xem.
 */
export async function getDriverPortraitUrl(driverId: string, orderId?: string): Promise<string | null> {
  const query = new URLSearchParams({ driverId });
  if (orderId) query.set('orderId', orderId);
  const res = await authFetch(`${API_CONFIG.apiBaseUrl}/v1/upload/driver-portrait/view-url?${query.toString()}`);
  if (!res.ok) return null;
  const { url } = await res.json();
  return (url as string) || null;
}
