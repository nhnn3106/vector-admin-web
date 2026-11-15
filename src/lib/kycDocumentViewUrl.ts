import { API_CONFIG } from '../config/api';
import { authFetch } from './authFetch';
import { tr } from '@/i18n/runtime';

/**
 * Link giả iam-service ghi khi tài xế chưa nộp ảnh (và dữ liệu demo). Không phải
 * ảnh thật, coi như chưa nộp.
 */
export function isPlaceholderDocumentUrl(fileUrl: string | null | undefined): boolean {
  return !fileUrl || fileUrl.includes('example.invalid');
}

/**
 * Bucket lưu giấy tờ KYC là private, nên URL S3 gốc không mở được trong `<img>`
 * hay `<iframe>`. Đổi nó sang URL đọc có hạn do storage-service ký (chỉ SUPER_ADMIN).
 */
export async function getKycDocumentViewUrl(fileUrl: string): Promise<string> {
  const query = new URLSearchParams({ fileUrl });
  const res = await authFetch(`${API_CONFIG.apiBaseUrl}/v1/upload/kyc/view-url?${query.toString()}`);
  if (!res.ok) {
    throw new Error(tr('lib.upload.kycUrlFailed'));
  }
  const { url } = await res.json();
  return url as string;
}
