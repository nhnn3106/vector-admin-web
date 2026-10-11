import type { OrderHistory } from "@/types/order";

export type TimelineHistory = OrderHistory & { timestamp?: string };

export interface TimelineDisplayEntry {
  displayId: string;
  sourceEventId: string | null;
  sourceEventType: string | null;
  /** DISPATCH_ATTENTION / PAYMENT_ATTENTION / DELIVERY_FAILED / DRIVER_ARRIVED — dòng không phải đổi trạng thái thường. */
  eventType: string | null;
  taskId: string | null;
  taskType: string | null;
  taskStatus: string | null;
  previousTaskStatus: string | null;
  status: OrderHistory["status"];
  description: string | null;
  note: string | null;
  createdAt: string;
  affectedShipmentUnitIds: string[];
  affectedUnitCount: number;
  rawHistories: TimelineHistory[];
}

export const orderStatusLabels: Record<string, string> = {
  PAYMENT_PENDING: "Chờ thanh toán cước",
  CREATED: "Đơn đã được tạo",
  ASSIGNED: "Đã phân tài xế",
  PARTIALLY_ASSIGNED: "Đã phân một phần kiện hàng",
  PICKING_UP: "Tài xế đang đến điểm lấy hàng",
  PICKED_UP: "Tài xế đã lấy hàng",
  PARTIALLY_PICKED_UP: "Đã lấy một phần kiện hàng",
  IN_TRANSIT: "Đang giao hàng",
  PARTIALLY_IN_TRANSIT: "Một phần kiện hàng đang giao",
  PARTIALLY_DELIVERED: "Đã giao một phần kiện hàng",
  DELIVERED: "Đã giao thành công",
  DELAYED: "Đơn bị chậm trễ",
  RETURNING: "Đang hoàn hàng",
  RETURNED: "Đã hoàn hàng",
  CANCELED: "Đơn đã hủy",
};

const semanticTitles: Record<string, string> = {
  "PICKUP:IN_PROGRESS": "Tài xế đang đến điểm lấy hàng",
  "PICKUP:ARRIVED": "Tài xế đã đến điểm lấy hàng",
  "PICKUP:COMPLETED": "Đã lấy hàng",
  "DELIVERY:IN_PROGRESS": "Đang giao hàng",
  "DELIVERY:ARRIVED": "Tài xế đã đến điểm giao hàng",
  "DELIVERY:COMPLETED": "Giao hàng thành công",
  "DELIVERY:FAILED": "Giao không thành công",
  "RETURN:IN_PROGRESS": "Đang hoàn hàng",
  "RETURN:ARRIVED": "Tài xế đã đến điểm trả hàng",
  "RETURN:COMPLETED": "Hoàn hàng thành công",
};

export function resolveTimelineTitle(
  entry: Pick<TimelineDisplayEntry, "taskType" | "taskStatus" | "status">,
): string {
  const semanticKey =
    entry.taskType && entry.taskStatus
      ? `${entry.taskType.toUpperCase()}:${entry.taskStatus.toUpperCase()}`
      : null;

  return (
    (semanticKey ? semanticTitles[semanticKey] : undefined) ??
    orderStatusLabels[entry.status] ??
    entry.status
  );
}

function normalizedText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized || null;
}

function toDisplayEntry(
  histories: TimelineHistory[],
  displayId: string,
  sourceEventId: string | null,
): TimelineDisplayEntry {
  const representative = histories[0];
  const description =
    histories.map((history) => normalizedText(history.description)).find(Boolean) ?? null;
  const note = histories.map((history) => normalizedText(history.notes)).find(Boolean) ?? null;
  const affectedShipmentUnitIds = Array.from(
    new Set(
      histories
        .map((history) => normalizedText(history.shipmentUnitId))
        .filter((id): id is string => id !== null),
    ),
  );

  return {
    displayId,
    sourceEventId,
    sourceEventType: normalizedText(representative.sourceEventType),
    eventType: histories.map((history) => normalizedText(history.eventType)).find(Boolean) ?? null,
    taskId: normalizedText(representative.taskId),
    taskType: normalizedText(representative.taskType),
    taskStatus: normalizedText(representative.taskStatus),
    previousTaskStatus: normalizedText(representative.previousTaskStatus),
    status: representative.status,
    description,
    note,
    createdAt: representative.createdAt || representative.timestamp || "",
    affectedShipmentUnitIds,
    affectedUnitCount: affectedShipmentUnitIds.length,
    rawHistories: [...histories],
  };
}

export function buildTimelineDisplayEntries(
  histories: readonly TimelineHistory[],
): TimelineDisplayEntry[] {
  const grouped = new Map<string, TimelineHistory[]>();
  const ordered: Array<{ sourceEventId: string | null; key: string }> = [];

  histories.forEach((history, index) => {
    const sourceEventId = normalizedText(history.sourceEventId);
    const key = sourceEventId ? `source:${sourceEventId}` : `legacy:${index}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.push(history);
      return;
    }

    grouped.set(key, [history]);
    ordered.push({ sourceEventId, key });
  });

  return ordered.map(({ key, sourceEventId }) =>
    toDisplayEntry(grouped.get(key)!, key, sourceEventId),
  );
}
