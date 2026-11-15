import type { OrderHistory } from "@/types/order";
import { tr } from '@/i18n/runtime';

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
  PAYMENT_PENDING: tr('lib.orderTimeline.status.PAYMENT_PENDING'),
  CREATED: tr('lib.orderTimeline.status.CREATED'),
  ASSIGNED: tr('lib.orderTimeline.status.ASSIGNED'),
  PARTIALLY_ASSIGNED: tr('lib.orderTimeline.status.PARTIALLY_ASSIGNED'),
  PICKING_UP: tr('lib.orderTimeline.status.PICKING_UP'),
  PICKED_UP: tr('lib.orderTimeline.status.PICKED_UP'),
  PARTIALLY_PICKED_UP: tr('lib.orderTimeline.status.PARTIALLY_PICKED_UP'),
  IN_TRANSIT: tr('lib.orderTimeline.status.IN_TRANSIT'),
  PARTIALLY_IN_TRANSIT: tr('lib.orderTimeline.status.PARTIALLY_IN_TRANSIT'),
  PARTIALLY_DELIVERED: tr('lib.orderTimeline.status.PARTIALLY_DELIVERED'),
  DELIVERED: tr('lib.orderTimeline.status.DELIVERED'),
  DELAYED: tr('lib.orderTimeline.status.DELAYED'),
  RETURNING: tr('lib.orderTimeline.status.RETURNING'),
  RETURNED: tr('lib.orderTimeline.status.RETURNED'),
  CANCELED: tr('lib.orderTimeline.status.CANCELED'),
};

const semanticTitles: Record<string, string> = {
  "PICKUP:IN_PROGRESS": tr('lib.orderTimeline.stop.pickupInProgress'),
  "PICKUP:ARRIVED": tr('lib.orderTimeline.stop.pickupArrived'),
  "PICKUP:COMPLETED": tr('lib.orderTimeline.stop.pickupCompleted'),
  "DELIVERY:IN_PROGRESS": tr('lib.orderTimeline.stop.deliveryInProgress'),
  "DELIVERY:ARRIVED": tr('lib.orderTimeline.stop.deliveryArrived'),
  "DELIVERY:COMPLETED": tr('lib.orderTimeline.stop.deliveryCompleted'),
  "DELIVERY:FAILED": tr('lib.orderTimeline.stop.deliveryFailed'),
  "RETURN:IN_PROGRESS": tr('lib.orderTimeline.stop.returnInProgress'),
  "RETURN:ARRIVED": tr('lib.orderTimeline.stop.returnArrived'),
  "RETURN:COMPLETED": tr('lib.orderTimeline.stop.returnCompleted'),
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
