/** Chuỗi giao diện có tham số. Một số thông báo backend lưu khoá (messageKey) thay vì chữ nên vẫn tra theo khoá. */
const messages = {
  'vouchers.title': 'Voucher của tôi',
  'vouchers.description': 'Theo dõi voucher thưởng, hạn sử dụng và đơn hàng đã áp dụng.',
  'vouchers.tabs.all': 'Tất cả', 'vouchers.tabs.available': 'Khả dụng',
  'vouchers.tabs.used': 'Đã sử dụng', 'vouchers.tabs.expired': 'Hết hạn',
  'vouchers.status.available': 'Khả dụng', 'vouchers.status.used': 'Đã sử dụng',
  'vouchers.status.expired': 'Hết hạn', 'vouchers.status.revoked': 'Đã thu hồi',
  'vouchers.minimumOrder': 'Cước gốc tối thiểu', 'vouchers.expiresAt': 'Hết hạn',
  'vouchers.usedAt': 'Đã dùng lúc', 'vouchers.usedForOrder': 'Đơn đã dùng',
  'vouchers.appliedAmount': 'Đã giảm', 'vouchers.empty': 'Không có voucher trong nhóm này.',
  'vouchers.discountUpTo': 'Giảm {rate}%, tối đa {amount}₫',
  'vouchers.services': 'Áp dụng cho',
  'vouchers.service.standard': 'Tiêu chuẩn', 'vouchers.service.express': 'Hoả tốc',
  'vouchers.progress.title': 'Chương trình đang diễn ra',
  'vouchers.progress.count': 'Đã hoàn thành {completed}/{required} đơn',
  'vouchers.progress.remaining': 'Còn {count} đơn nữa để nhận voucher',
  'vouchers.progress.ready': 'Đã đạt mốc — voucher sẽ được phát trong ít phút',
  'vouchers.progress.done': 'Bạn đã nhận đủ voucher của chương trình',
  'vouchers.progress.soldOut': 'Chương trình đã hết suất',
  'vouchers.progress.received': 'Đã nhận {received}/{max} voucher',
  'vouchers.progress.endsAt': 'Kết thúc {date}',
  'vouchers.loading': 'Đang tải voucher...', 'vouchers.loadError': 'Không thể tải danh sách voucher.',
  'notifications.loyaltyVoucherIssuedTitle': 'Bạn có voucher mới',
  'notifications.loyaltyVoucherIssued': 'Voucher {code} trị giá {amount}đ đã được cấp cho bạn.',
} as const;

export type MessageKey = keyof typeof messages;

export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  let message: string = messages[key] ?? key;
  for (const [name, value] of Object.entries(params)) message = message.replaceAll(`{${name}}`, String(value));
  return message;
}
