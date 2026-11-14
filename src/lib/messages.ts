/** Chuỗi giao diện có tham số. Một số thông báo backend lưu khoá (messageKey) thay vì chữ nên vẫn tra theo khoá. */
const messages = {
  'notifications.loyaltyVoucherIssuedTitle': 'Bạn có voucher mới',
  'notifications.loyaltyVoucherIssued': 'Voucher {code} trị giá {amount}đ đã được cấp cho bạn.',
} as const;

export type MessageKey = keyof typeof messages;

export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  let message: string = messages[key] ?? key;
  for (const [name, value] of Object.entries(params)) message = message.replaceAll(`{${name}}`, String(value));
  return message;
}
