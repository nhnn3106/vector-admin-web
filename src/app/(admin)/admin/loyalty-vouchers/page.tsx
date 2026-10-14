import { redirect } from 'next/navigation';

/** Trang voucher cũ đã gộp vào trang Khuyến mãi (chương trình "Tri ân hằng tháng"). */
export default function LoyaltyVouchersPage() {
  redirect('/admin/promotions');
}
