import { describe, expect, it } from 'vitest';
import { getActiveDriverIdsForOrder, isAwaitingRedispatch } from './order';

const delayed = { status: 'DELAYED' };

describe('isAwaitingRedispatch', () => {
  it('chuyến mới nhất bị từ chối, không còn chuyến chạy → đang tìm tài xế mới', () => {
    // ORD-240524-2294: chuyến chào lại REJECTED, chuyến cũ bỏ vì tai nạn.
    expect(
      isAwaitingRedispatch(delayed, [{ status: 'REJECTED' }, { status: 'ABORTED_INCIDENT' }]),
    ).toBe(true);
    expect(isAwaitingRedispatch(delayed, [{ status: 'CANCELED' }])).toBe(true);
    expect(isAwaitingRedispatch(delayed, [{ status: 'ABORTED_INCIDENT' }])).toBe(true);
  });

  it('DELAYED nhưng không còn chuyến nào chứa đơn → đang tìm tài xế mới', () => {
    expect(isAwaitingRedispatch(delayed, [])).toBe(true);
  });

  it('còn chuyến đang chạy (trễ vì hỏng xe…) → vẫn hiện tài xế', () => {
    expect(isAwaitingRedispatch(delayed, [{ status: 'IN_PROGRESS' }])).toBe(false);
    expect(
      isAwaitingRedispatch(delayed, [{ status: 'REJECTED' }, { status: 'ASSIGNED' }]),
    ).toBe(false);
    expect(isAwaitingRedispatch(delayed, [{ status: 'OFFERED' }, { status: 'REJECTED' }])).toBe(false);
  });

  it('chuyến gần nhất đã COMPLETED thì không đoán là đang tìm tài xế', () => {
    expect(isAwaitingRedispatch(delayed, [{ status: 'COMPLETED' }])).toBe(false);
  });

  it('chưa tải xong danh sách chuyến hoặc đơn không DELAYED → false', () => {
    expect(isAwaitingRedispatch(delayed, undefined)).toBe(false);
    expect(isAwaitingRedispatch({ status: 'IN_TRANSIT' }, [{ status: 'REJECTED' }])).toBe(false);
  });
});

describe('getActiveDriverIdsForOrder', () => {
  const pickedUp = (unitId: string, driverId: string, createdAt: string) => ({
    shipmentUnitId: unitId,
    driverId,
    taskType: 'PICKUP',
    taskStatus: 'COMPLETED',
    createdAt,
  });

  it('đơn đã kết thúc thì không còn tài xế nào để liên lạc', () => {
    expect(
      getActiveDriverIdsForOrder({
        status: 'DELIVERED',
        shipmentUnits: [{ id: 'u1', status: 'DELIVERED', driverId: 'A' }],
      }),
    ).toEqual([]);
  });

  it('đơn nhiều tài xế: ai giao xong phần mình thì bị loại', () => {
    expect(
      getActiveDriverIdsForOrder({
        status: 'PARTIALLY_DELIVERED',
        shipmentUnits: [
          { id: 'u1', status: 'DELIVERED', driverId: 'A' },
          { id: 'u2', status: 'IN_TRANSIT', driverId: 'B' },
        ],
        histories: [pickedUp('u1', 'A', '2026-10-13T01:00:00Z'), pickedUp('u2', 'B', '2026-10-13T01:05:00Z')],
      }),
    ).toEqual(['B']);
  });

  it('bàn giao: tài xế cũ còn liên lạc được cho tới khi tài xế mới báo đã lấy hàng', () => {
    const base = {
      status: 'IN_TRANSIT',
      // order-service đổi driverId sang tài xế mới ngay lúc nhận chuyến.
      shipmentUnits: [{ id: 'u1', status: 'IN_TRANSIT', driverId: 'NEW' }],
    };
    const beforeHandoff = { ...base, histories: [pickedUp('u1', 'OLD', '2026-10-13T01:00:00Z')] };
    expect(getActiveDriverIdsForOrder(beforeHandoff).sort()).toEqual(['NEW', 'OLD']);

    const afterHandoff = {
      ...base,
      histories: [
        pickedUp('u1', 'NEW', '2026-10-13T02:00:00Z'),
        pickedUp('u1', 'OLD', '2026-10-13T01:00:00Z'),
      ],
    };
    expect(getActiveDriverIdsForOrder(afterHandoff)).toEqual(['NEW']);
  });

  it('chưa lấy hàng: tài xế được gán vẫn liên lạc được', () => {
    expect(
      getActiveDriverIdsForOrder({
        status: 'PICKING_UP',
        shipmentUnits: [{ id: 'u1', status: 'PICKING_UP', driverId: 'A' }],
        histories: [],
      }),
    ).toEqual(['A']);
  });
});
