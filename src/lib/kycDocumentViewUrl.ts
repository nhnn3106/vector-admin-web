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
 * Bucket lưu giấy tờ KYC là private. storage-service đọc file rồi trả thẳng nội dung
 * (chỉ SUPER_ADMIN); ở đây đổi thành `blob:` URL nội bộ để `<img>`, `<iframe>` và nút
 * "mở tab mới" không bao giờ lộ URL S3 đã ký (tên bucket, khoá truy cập, chữ ký).
 * Người gọi phải `URL.revokeObjectURL` khi không dùng nữa.
 */
export async function getKycDocumentViewUrl(fileUrl: string): Promise<string> {
  const query = new URLSearchParams({ fileUrl });
  const res = await authFetch(`${API_CONFIG.apiBaseUrl}/v1/upload/kyc/file?${query.toString()}`);
  if (!res.ok) {
    throw new Error(tr('lib.upload.kycUrlFailed'));
  }
  return URL.createObjectURL(await res.blob());
}
