import type { Metadata } from 'next';
import { TrackingView } from './TrackingView';

/**
 * Trang theo dõi đơn công khai cho người nhận — không cần đăng nhập, nằm ngoài
 * /dashboard và /admin nên proxy.ts không chuyển hướng ở cả hai cổng web.
 * URL chứa token bí mật: không cho máy tìm kiếm lập chỉ mục và không gửi URL
 * này sang trang khác qua header Referer.
 */
export const metadata: Metadata = {
  title: 'Theo dõi đơn hàng | Vector',
  description: 'Theo dõi trạng thái giao hàng của đơn Vector.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function TrackOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TrackingView token={token} />;
}
