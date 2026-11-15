import { API_CONFIG } from '@/config/api';
import { authFetch } from '@/lib/authFetch';
import { tr } from '@/i18n/runtime';

/**
 * Tải ảnh đại diện lên qua presigned URL của storage-service: xin URL ký sẵn
 * (yêu cầu đăng nhập), rồi PUT thẳng file lên S3 — không qua backend.
 */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  const ext = file.name.split('.').pop() || 'jpg';
  const query = new URLSearchParams({
    fileName: `avatar-${Date.now()}.${ext}`,
    contentType: file.type || 'application/octet-stream',
    userId,
  });

  const presignRes = await authFetch(`${API_CONFIG.apiBaseUrl}/v1/upload/account/avatar/presigned-url?${query.toString()}`);
  if (!presignRes.ok) {
    throw new Error(tr('lib.upload.presignFailed'));
  }
  const { uploadUrl, fileUrl } = await presignRes.json();

  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
  });
  if (!uploadRes.ok) {
    throw new Error(tr('lib.upload.uploadFailed'));
  }

  return fileUrl as string;
}
