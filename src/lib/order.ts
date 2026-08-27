/**
 * Quy ước đọc trạng thái và tài xế của đơn, dùng chung cho dashboard, lịch sử
 * và các kênh realtime.
 *
 * Trước đây mỗi chỗ tự viết lại danh sách trạng thái kết thúc và cách tra tài
 * xế nên các bản sao lệch nhau — đó là chỗ sinh lỗi, không phải chỗ tiết kiệm
 * import.
 */

/**
 * Khớp với `OrderStatus.isTerminal()` của order-service. Backend viết
 * `CANCELED` một chữ L và không hề có `COMPLETED`: danh sách cũ
 * (`CANCELLED`/`COMPLETED`) không khớp trạng thái nào nên đơn đã huỷ vẫn bị coi
 * là đang chạy.
 */
export const TERMINAL_ORDER_STATUSES = new Set<string>(['DELIVERED', 'RETURNED', 'CANCELED']);

export function isTerminalOrderStatus(status?: string | null): boolean {
  return typeof status === 'string' && TERMINAL_ORDER_STATUSES.has(status);
}

export function isLiveOrder(order: any): boolean {
  return !isTerminalOrderStatus(order?.status);
}

function historyTimestamp(history: any): number {
  const value = history?.createdAt ?? history?.timestamp;
  const time = value ? new Date(value).getTime() : Number.NaN;
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * Đơn không mang sẵn driverId; tài xế nằm trong timeline.
 *
 * Không chỉ mốc `ASSIGNED` mới có driverId: nhánh điều phối qua fleet ghi
 * driverId ở cả `PARTIALLY_ASSIGNED`, `PICKING_UP`, `IN_TRANSIT`, `DELAYED`…
 * nên phải lấy bản ghi gần nhất có driverId thay vì bắt đúng một trạng thái.
 * API trả histories theo `createdAt` giảm dần, nên khi thời điểm bằng nhau thì
 * bản ghi gặp trước đã là bản mới nhất.
 */
export function getAssignedDriverId(order: any): string | null {
  const histories = Array.isArray(order?.histories) ? order.histories : [];

  let latest: any = null;
  for (const history of histories) {
    if (!history?.driverId) continue;
    if (!latest || historyTimestamp(history) > historyTimestamp(latest)) {
      latest = history;
    }
  }

  return latest?.driverId ?? null;
}

export function getAssignedDriverIds(orders: any[]): string[] {
  return [...new Set(orders.map(getAssignedDriverId).filter(Boolean))] as string[];
}
