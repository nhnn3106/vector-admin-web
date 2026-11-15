import type { DraftOrderView } from './assistant-actions';
import { tr } from '@/i18n/runtime';

/**
 * Nhãn "Quy cách chung" trên thẻ soạn đơn của trợ lý AI: file thiếu cột số
 * kiện/kích thước/cân nặng/tên hàng thì người dùng nói quy cách một lần trong
 * chat và server bù cho các dòng thiếu (OBS-7). Thẻ phải cho thấy đơn nào lấy
 * từ quy cách chung để doanh nghiệp soát lại trước khi bấm tạo.
 */
export function packageDefaultsLabel(order: Pick<DraftOrderView, 'items'>): string | null {
  const parts = new Set(order.items.flatMap((item) => item.defaulted ?? []));
  if (!parts.size) return null;
  const item = order.items.find((candidate) => candidate.defaulted?.length) ?? order.items[0];
  const text: string[] = [];
  if (parts.has('quantity')) text.push(tr('lib.packageDefaults.quantity', { count: item.quantity }));
  if (parts.has('dimensions')) text.push(`${item.length}×${item.width}×${item.height} cm`);
  if (parts.has('weight')) text.push(`${String(item.weight).replace('.', ',')} kg`);
  if (parts.has('itemName')) text.push(item.itemName);
  return tr('lib.packageDefaults.summary', { parts: text.join(' · ') });
}
