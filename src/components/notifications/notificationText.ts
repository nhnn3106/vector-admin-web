import type { AppNotification } from '../../store/api/notificationApi';
import type { useLocale } from '../../i18n/LocaleProvider';

type Translate = ReturnType<typeof useLocale>['t'];

/** Tiêu đề/nội dung theo ngôn ngữ đang chọn (một số loại thông báo lưu khoá dịch thay vì chữ). */
export function notificationTitle(notification: AppNotification, t: Translate): string {
  return notification.messageKey === 'notifications.loyaltyVoucherIssued'
    ? t('notifications.loyaltyVoucherIssuedTitle')
    : notification.title;
}

export function notificationSummary(notification: AppNotification, t: Translate): string {
  if (notification.messageKey === 'notifications.loyaltyVoucherIssued') {
    const params = notification.messageParams ?? {};
    return t('notifications.loyaltyVoucherIssued', {
      code: params.code ?? '',
      amount: Number(params.amount ?? 0).toLocaleString(),
    });
  }
  return notification.body;
}

/** Mục trên /dashboard/pricing: bảng giá cước, ưu đãi & phí theo hạng. */
export const PRICING_SECTION_IDS = { PRICING: 'bang-gia', FEE_POLICY: 'uu-dai-hang' } as const;

type NotificationLink = Pick<AppNotification, 'type' | 'data'>;

/**
 * Trang để xem tiếp nội dung của thông báo, hoặc null nếu không có. Thông báo đổi
 * bảng giá luôn dẫn tới đúng mục trên trang bảng giá của doanh nghiệp, kể cả thông
 * báo cũ chỉ lưu href "/dashboard/pricing" không kèm mục.
 */
export function notificationTarget(notification: NotificationLink): string | null {
  const data = notification.data ?? {};
  if (notification.type === 'PRICING_CHANGE' || data.kind === 'PRICING_CHANGE') {
    const section = data.scope === 'FEE_POLICY' ? PRICING_SECTION_IDS.FEE_POLICY : PRICING_SECTION_IDS.PRICING;
    return `/dashboard/pricing#${section}`;
  }
  const href = typeof data.href === 'string' ? data.href : null;
  return href && (href.startsWith('/dashboard/') || href.startsWith('/admin/')) ? href : null;
}

/** Chữ trên nút đi tới trang của thông báo. */
export function notificationTargetLabel(notification: NotificationLink): string {
  if (notification.type === 'PRICING_CHANGE' || notification.data?.kind === 'PRICING_CHANGE') {
    return notification.data?.scope === 'FEE_POLICY' ? 'Xem ưu đãi & phí theo hạng' : 'Xem bảng giá cước';
  }
  return 'Mở';
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
}

/** /admin/... hay /dashboard/... — trang chi tiết thông báo nằm cùng khu với người đang xem. */
export function notificationsBasePath(pathname: string | null): string {
  return pathname?.startsWith('/admin') ? '/admin/notifications' : '/dashboard/notifications';
}

/** Khu doanh nghiệp chỉ có giao diện sáng: bỏ các lớp dark: (Tailwind đổi theo chế độ tối của máy). */
export function themed(className: string, allowDark: boolean): string {
  return allowDark ? className : className.replace(/\s*dark:\S+/g, '');
}
