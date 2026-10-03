import { describe, expect, it } from "vitest";
import type { OrderHistory } from "@/types/order";
import {
  buildTimelineDisplayEntries,
  resolveTimelineTitle,
} from "./order-history-timeline";

function history(overrides: Partial<OrderHistory> = {}): OrderHistory {
  return {
    id: crypto.randomUUID(),
    status: "PICKING_UP",
    createdAt: "2026-09-30T07:09:00Z",
    ...overrides,
  };
}

describe("buildTimelineDisplayEntries", () => {
  it("groups four rows only by sourceEventId and counts unique units", () => {
    const rows = ["unit-1", "unit-2", "unit-3", "unit-4"].map(
      (shipmentUnitId) => history({ sourceEventId: "event-1", shipmentUnitId }),
    );

    const result = buildTimelineDisplayEntries(rows);

    expect(result).toHaveLength(1);
    expect(result[0].affectedUnitCount).toBe(4);
    expect(result[0].rawHistories).toHaveLength(4);
  });

  it("keeps different source events separate even when status is identical", () => {
    const result = buildTimelineDisplayEntries([
      history({ sourceEventId: "event-1" }),
      history({ sourceEventId: "event-2" }),
    ]);

    expect(result).toHaveLength(2);
    expect(result.map((entry) => entry.sourceEventId)).toEqual(["event-1", "event-2"]);
  });

  it("renders every legacy row separately and never infers manual intervention", () => {
    const result = buildTimelineDisplayEntries([
      history({ sourceEventId: null }),
      history({ sourceEventId: null }),
    ]);

    expect(result).toHaveLength(2);
    expect(result.map(resolveTimelineTitle)).not.toContain("Cần điều phối thủ công");
  });

  it("does not synthesize a stale description when note and description are null", () => {
    const [result] = buildTimelineDisplayEntries([
      history({ sourceEventId: "event-1", description: null, notes: undefined }),
    ]);

    expect(result.description).toBeNull();
    expect(result.note).toBeNull();
  });

  it("deduplicates shipmentUnitId within one source event", () => {
    const [result] = buildTimelineDisplayEntries([
      history({ sourceEventId: "event-1", shipmentUnitId: "unit-1" }),
      history({ sourceEventId: "event-1", shipmentUnitId: "unit-1" }),
      history({ sourceEventId: "event-1", shipmentUnitId: "unit-2" }),
    ]);

    expect(result.affectedShipmentUnitIds).toEqual(["unit-1", "unit-2"]);
    expect(result.affectedUnitCount).toBe(2);
  });
});

describe("resolveTimelineTitle", () => {
  const cases = [
    ["PICKUP", "IN_PROGRESS", "Tài xế đang đến điểm lấy hàng"],
    ["PICKUP", "ARRIVED", "Tài xế đã đến điểm lấy hàng"],
    ["PICKUP", "COMPLETED", "Đã lấy hàng"],
    ["DELIVERY", "IN_PROGRESS", "Đang giao hàng"],
    ["DELIVERY", "ARRIVED", "Tài xế đã đến điểm giao hàng"],
    ["DELIVERY", "COMPLETED", "Giao hàng thành công"],
    ["RETURN", "IN_PROGRESS", "Đang hoàn hàng"],
    ["RETURN", "ARRIVED", "Tài xế đã đến điểm trả hàng"],
    ["RETURN", "COMPLETED", "Hoàn hàng thành công"],
  ] as const;

  it.each(cases)("maps %s + %s", (taskType, taskStatus, expected) => {
    expect(resolveTimelineTitle({ taskType, taskStatus, status: "PICKING_UP" })).toBe(
      expected,
    );
  });

  it("uses the neutral status fallback when typed metadata is absent", () => {
    expect(
      resolveTimelineTitle({ taskType: null, taskStatus: null, status: "IN_TRANSIT" }),
    ).toBe("Đang giao hàng");
  });
});
