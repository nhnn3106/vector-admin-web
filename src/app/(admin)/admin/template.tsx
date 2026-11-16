/**
 * Template được gắn lại mỗi lần đổi trang trong khu admin (layout thì giữ nguyên),
 * nên animation CSS `page-enter` chạy lại cho từng trang — không cần JavaScript.
 */
export default function AdminTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
