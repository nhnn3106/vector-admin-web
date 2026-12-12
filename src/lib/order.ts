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

/** Mọi trạng thái còn đang chạy — dùng làm bộ lọc `statuses` khi chỉ cần đơn chưa kết thúc. */
export const LIVE_ORDER_STATUSES = [
  'CREATED', 'PARTIALLY_ASSIGNED', 'ASSIGNED', 'PICKING_UP', 'PARTIALLY_PICKED_UP',
  'PICKED_UP', 'PARTIALLY_IN_TRANSIT', 'IN_TRANSIT', 'PARTIALLY_DELIVERED', 'DELAYED', 'RETURNING',
];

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

/**
 * Một đơn có thể tách thành nhiều shipmentUnits, mỗi kiện do MỘT tài xế khác
 * nhau đảm nhận cùng lúc (order-service trả driverId trực tiếp trên từng phần
 * tử `shipmentUnits`, không cần suy từ history nữa). Hàm này trả về tập
 * driverId khác nhau, không rỗng, đang được gán cho đơn.
 *
 * Đơn cũ chưa có shipmentUnits[].driverId (hoặc chưa tải chi tiết đơn) thì lùi
 * về cách suy tài xế gần nhất từ history như trước — để không vỡ các đơn
 * một-tài-xế đang chạy.
 */
export function getAssignedDriverIdsForOrder(order: any): string[] {
  const shipmentUnits = Array.isArray(order?.shipmentUnits) ? order.shipmentUnits : [];
  const fromUnits = [...new Set(shipmentUnits.map((unit: any) => unit?.driverId).filter(Boolean))] as string[];
  if (fromUnits.length > 0) return fromUnits;

  const legacyDriverId = getAssignedDriverId(order);
  return legacyDriverId ? [legacyDriverId] : [];
}

const PICKUP_DONE_TASK_STATUSES = new Set(['COMPLETED', 'SUCCESS']);

/**
 * Tài xế cuối cùng đã lấy kiện lên xe (mốc PICKUP hoàn tất gần nhất của kiện).
 * Khác `unit.driverId`: khi bàn giao sau tai nạn, order-service đổi driverId
 * sang tài xế mới ngay lúc nhận chuyến (giữ ký quỹ), trong khi hàng vẫn nằm ở
 * tài xế cũ cho tới khi tài xế mới báo đã lấy hàng.
 */
function getPhysicalHolderId(order: any, unitId: string): string | null {
  const histories = Array.isArray(order?.histories) ? order.histories : [];
  let latest: any = null;
  for (const history of histories) {
    if (history?.shipmentUnitId !== unitId || !history?.driverId) continue;
    if (String(history.taskType).toUpperCase() !== 'PICKUP') continue;
    if (!PICKUP_DONE_TASK_STATUSES.has(String(history.taskStatus).toUpperCase())) continue;
    if (!latest || historyTimestamp(history) > historyTimestamp(latest)) latest = history;
  }
  return latest?.driverId ?? null;
}

/**
 * Tài xế còn dính tới phần hàng chưa chốt của đơn — chỉ những người này mới
 * được liên lạc và theo dõi trên bản đồ:
 * - đơn đã kết thúc: không còn ai;
 * - tài xế đã giao xong (mọi kiện của họ đã DELIVERED/CANCELED/RETURNED): bỏ;
 * - bàn giao giữa hai tài xế: tài xế cũ còn giữ hàng cho tới khi tài xế mới
 *   báo đã lấy hàng bàn giao, sau đó chỉ còn tài xế mới.
 */
export function getActiveDriverIdsForOrder(order: any): string[] {
  if (!order || isFinishedOrder(order)) return [];
  const units = Array.isArray(order.shipmentUnits) ? order.shipmentUnits : [];
  if (units.length === 0) return getAssignedDriverIdsForOrder(order);

  const active = new Set<string>();
  for (const unit of units) {
    if (FINAL_UNIT_STATUSES.has(unit?.status)) continue;
    if (unit?.driverId) active.add(unit.driverId);
    const holderId = unit?.id ? getPhysicalHolderId(order, unit.id) : null;
    if (holderId) active.add(holderId);
  }
  return [...active];
}

export interface OrderDriverParticipant {
  driverId: string;
  isActive: boolean;
}

/** Historical participation alone does not prove that a driver handed over cargo. */
export function getOrderDriverParticipants(order: any): OrderDriverParticipant[] {
  const active = new Set(getActiveDriverIdsForOrder(order));
  const histories = Array.isArray(order?.histories) ? order.histories : [];
  const driverIds = new Set([
    ...active,
    ...getAssignedDriverIdsForOrder(order),
    order?.driverId,
    ...histories.map((history: { driverId?: string | null }) => history.driverId),
  ]);
  return [...driverIds]
    .filter((driverId): driverId is string => typeof driverId === 'string' && driverId.length > 0)
    .map((driverId) => ({ driverId, isActive: active.has(driverId) }));
}

export function getAssignedDriverIds(orders: any[]): string[] {
  return [...new Set(orders.flatMap(getAssignedDriverIdsForOrder))] as string[];
}

/**
 * Đơn còn kiện huỷ được — khớp OrderServiceImpl.cancelOrder: kiện chưa lấy thì
 * huỷ, kiện đang trên xe thì hoàn về điểm lấy, kiện đã giao giữ nguyên. Ẩn với
 * đơn đã kết thúc và đơn đang hoàn (RETURNING — đã huỷ rồi). Đơn giao một phần
 * chỉ hiện khi còn kiện chưa chốt.
 */
const CANCELLABLE_ORDER_STATUSES = new Set([
  'CREATED', 'PARTIALLY_ASSIGNED', 'ASSIGNED', 'PICKING_UP',
  'PARTIALLY_PICKED_UP', 'PICKED_UP', 'PARTIALLY_IN_TRANSIT', 'IN_TRANSIT',
  'DELAYED', 'PARTIALLY_DELIVERED',
]);
const FINAL_UNIT_STATUSES = new Set(['DELIVERED', 'CANCELED', 'RETURNED']);

export function isCancellableOrder(order: any): boolean {
  if (!CANCELLABLE_ORDER_STATUSES.has(order?.status)) return false;
  if (order?.status !== 'PARTIALLY_DELIVERED') return true;
  const units = Array.isArray(order?.shipmentUnits) ? order.shipmentUnits : [];
  return units.some((unit: any) => !FINAL_UNIT_STATUSES.has(unit?.status));
}

/** Đơn đã giao được ít nhất một kiện: huỷ lúc này chỉ huỷ phần kiện chưa giao. */
export function hasDeliveredUnits(order: any): boolean {
  const units = Array.isArray(order?.shipmentUnits) ? order.shipmentUnits : [];
  return units.some((unit: any) => unit?.status === 'DELIVERED');
}

const LIVE_MANIFEST_STATUSES = new Set(['OFFERED', 'ASSIGNED', 'IN_PROGRESS']);
const FAILED_MANIFEST_STATUSES = new Set(['REJECTED', 'CANCELED', 'ABORTED_INCIDENT']);

/**
 * Đơn DELAYED mà chuyến gần nhất đã bị từ chối/huỷ/bỏ vì sự cố và không còn
 * chuyến nào đang chạy: tài xế cũ vẫn nằm trên kiện/lịch sử nhưng không còn
 * chở đơn, nên phải hiện "đang tìm tài xế mới" thay vì tên và mã chuyến cũ.
 *
 * `manifests` là kết quả /manifests/by-order (mới nhất trước); `undefined` =
 * chưa tải xong, coi như chưa biết để không nháy chữ.
 */
export function isAwaitingRedispatch(
  order: any,
  manifests?: { status: string }[],
): boolean {
  if (order?.status !== 'DELAYED' || !manifests) return false;
  if (manifests.some((manifest) => LIVE_MANIFEST_STATUSES.has(manifest.status))) return false;
  return manifests.length === 0 || FAILED_MANIFEST_STATUSES.has(manifests[0].status);
}

/**
 * Đơn không còn gì chạy nữa: trạng thái kết thúc, hoặc giao một phần mà mọi
 * kiện đã chốt (phần còn lại đã huỷ/hoàn) — order-service vẫn giữ đơn đó ở
 * PARTIALLY_DELIVERED nên chỉ xét trạng thái đơn thì nó treo mãi ở mục đang theo dõi.
 */
export function isFinishedOrder(order: any): boolean {
  if (isTerminalOrderStatus(order?.status)) return true;
  if (order?.status !== 'PARTIALLY_DELIVERED') return false;
  const units = Array.isArray(order?.shipmentUnits) ? order.shipmentUnits : [];
  return units.length > 0 && units.every((unit: any) => FINAL_UNIT_STATUSES.has(unit?.status));
}

/**
 * Tiền hàng tài xế thu của người nhận (không gồm phí ship). Server trả sẵn
 * `codAmount`; bản cũ không có thì đơn COD = tổng giá khai × số kiện.
 */
/**
 * Dòng "thu hộ" trên chi tiết/theo dõi đơn: `codAmount` chỉ là tiền hàng phải
 * thu khi giao (tính từ ô "Đã thanh toán"), không phải số đã thu. Đơn hoàn/huỷ
 * không thu đồng nào nên ẩn; đơn đã giao thì đó là số đã thu.
 */
export type OrderCodDisplay = { kind: 'hidden' } | { kind: 'due' | 'collected'; amount: number };

export function isReturnedOrCanceledOrder(order: any): boolean {
  const status = String(order?.status ?? '').toUpperCase();
  return status === 'RETURNING' || status === 'RETURNED' || status === 'CANCELED' || status === 'CANCELLED';
}

export function orderCodDisplay(order: any): OrderCodDisplay {
  const amount = shortageCodAmount(order) ?? orderCodAmount(order);
  if (amount <= 0 || isReturnedOrCanceledOrder(order) || String(order?.status ?? '').toUpperCase() === 'LOST') {
    return { kind: 'hidden' };
  }
  return { kind: String(order?.status ?? '').toUpperCase() === 'DELIVERED' ? 'collected' : 'due', amount };
}

/**
 * Đơn có kiện thất lạc (LOST) hoặc shop không giao (CANCELED): tiền hàng thu được
 * chỉ gồm kiện còn lại, tính theo từng kiện (kiện "Đã thanh toán" = 0). null =
 * không có kiện nào bị loại, dùng codAmount của cả đơn.
 */
export function shortageCodAmount(order: any): number | null {
  const units: any[] = Array.isArray(order?.shipmentUnits) ? order.shipmentUnits : [];
  if (!units.some((unit) => unit?.status === 'LOST' || unit?.status === 'CANCELED')) return null;
  const items = new Map<string, any>((Array.isArray(order?.items) ? order.items : []).map((item: any) => [item.id, item]));
  return units
    .filter((unit) => unit?.status !== 'LOST' && unit?.status !== 'CANCELED')
    .reduce((sum, unit) => {
      const item = items.get(unit.orderItemId);
      return item && !item.goodsPaid ? sum + (Number(item.declaredValue) || 0) : sum;
    }, 0);
}

export function orderCodAmount(order: any): number {
  if (order?.codAmount !== undefined && order?.codAmount !== null) return Number(order.codAmount) || 0;
  if (order?.paymentMethod !== 'COD') return 0;
  return (Array.isArray(order?.items) ? order.items : []).reduce(
    (sum: number, item: any) => sum + (Number(item.declaredValue) || 0) * (Number(item.quantity) || 0),
    0,
  );
}
