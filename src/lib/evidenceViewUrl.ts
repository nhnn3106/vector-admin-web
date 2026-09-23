import { API_CONFIG } from '../config/api';
import { authFetch } from './authFetch';

/**
 * Bucket lưu ảnh bằng chứng là private, nên URL S3 gốc không mở được trong
 * `<img>`. Đổi nó sang URL đọc có hạn do storage-service ký.
 */
export async function getEvidenceViewUrl(fileUrl: string): Promise<string> {
  const query = new URLSearchParams({ fileUrl });
  const res = await authFetch(`${API_CONFIG.apiBaseUrl}/v1/upload/evidence/view-url?${query.toString()}`);
  if (!res.ok) {
    throw new Error('Không thể lấy đường dẫn xem ảnh bằng chứng.');
  }
  const { url } = await res.json();
  return url as string;
}
