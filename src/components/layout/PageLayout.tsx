import React from 'react';

/**
 * Khung trang dùng chung cho web doanh nghiệp và admin, theo mẫu trang
 * "Voucher của tôi": nội dung căn giữa, tiêu đề 2xl đậm không icon, một dòng mô tả,
 * nút thao tác (nếu có) bên phải. Trang đặc biệt (bản đồ đặt đơn /dashboard,
 * điều phối /admin/dispatch) tự dựng bố cục riêng, không dùng khung này.
 *
 * - `business`: chỉ giao diện sáng (không lớp `dark:`, vì Tailwind đổi theo chế độ
 *   tối của máy), tự cuộn, chừa khoảng trên cho cụm EN / ví / chuông cố định ở góc phải.
 * - `admin`: theo chế độ tối của máy; layout admin đã cuộn và có padding nên ở đây
 *   chỉ căn chiều rộng.
 */
export type PageVariant = 'business' | 'admin';
export type PageWidth = 'narrow' | 'default' | 'wide' | 'full';

const WIDTH_CLASS: Record<PageWidth, string> = {
  narrow: 'max-w-3xl',
  default: 'max-w-6xl',
  wide: 'max-w-7xl',
  full: 'max-w-none',
};

interface PageHeaderProps {
  variant: PageVariant;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Nút thao tác bên phải tiêu đề (tạo mới, làm mới, xuất file...). */
  actions?: React.ReactNode;
  /** Nhãn cạnh tiêu đề, vd. trạng thái của trang chi tiết. */
  badge?: React.ReactNode;
  /** Dòng nhỏ phía trên tiêu đề, vd. link quay lại danh sách. */
  eyebrow?: React.ReactNode;
  className?: string;
}

export function PageHeader({ variant, title, description, actions, badge, eyebrow, className = '' }: PageHeaderProps) {
  const dark = variant === 'admin';
  return (
    // Trang tự chia khoảng cách bằng gap (vd. bố cục cao cố định) truyền `mb-0` để bỏ lề dưới mặc định.
    <header className={`${/(^|\s)mb-/.test(className) ? '' : 'mb-6'} flex flex-col gap-4 md:flex-row md:items-start md:justify-between ${className}`}>
      {/* Tiêu đề giữ tối thiểu 16rem; cụm nút tự xuống dòng thay vì ép tiêu đề thành cột chữ dọc. */}
      <div className="min-w-0 md:min-w-[16rem] md:flex-1">
        {eyebrow && <div className="mb-2">{eyebrow}</div>}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className={`text-2xl font-bold text-slate-900 ${dark ? 'dark:text-slate-100' : ''}`}>{title}</h1>
          {badge}
        </div>
        {description && (
          <p className={`mt-1 max-w-3xl text-sm text-slate-500 ${dark ? 'dark:text-slate-400' : ''}`}>{description}</p>
        )}
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-2 md:justify-end">{actions}</div>}
    </header>
  );
}

interface PageLayoutProps extends PageHeaderProps {
  width?: PageWidth;
  /** Lớp thêm cho tiêu đề, vd. `print:hidden` ở bảng kê. */
  headerClassName?: string;
  /** Lớp thêm cho vùng nội dung, vd. `space-y-6`. */
  contentClassName?: string;
  children: React.ReactNode;
}

export function PageLayout({
  variant,
  width = 'default',
  headerClassName,
  contentClassName = '',
  children,
  ...header
}: PageLayoutProps) {
  const body = (
    <div className={`mx-auto w-full ${WIDTH_CLASS[width]}`}>
      <PageHeader variant={variant} className={headerClassName} {...header} />
      <div className={contentClassName}>{children}</div>
    </div>
  );
  if (variant === 'admin') return body;
  return <div className="flex-1 overflow-y-auto px-6 pb-10 pt-20 md:px-10 print:overflow-visible print:p-0">{body}</div>;
}
