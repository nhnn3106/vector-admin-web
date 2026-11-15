/**
 * Template được gắn lại mỗi lần đổi trang trong web doanh nghiệp, để `page-enter-fade`
 * chạy lại cho từng trang. Giữ đúng bố cục flex cột của layout: trang `h-full` (bản đồ
 * đặt đơn) lẫn trang `flex-1 overflow-y-auto` đều cần khung cha có chiều cao giới hạn.
 */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter-fade flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>;
}
