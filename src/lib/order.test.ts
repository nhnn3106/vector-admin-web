import { describe, expect, it } from 'vitest';
import { getActiveDriverIdsForOrder, getOrderDriverParticipants, isAwaitingRedispatch, isReturnedOrCanceledOrder, orderCodDisplay } from './order';

const delayed = { status: 'DELAYED' };

describe('getOrderDriverParticipants', () => {
  it('keeps a current unit driver active when the parent driver is absent', () => {
    expect(getOrderDriverParticipants({
      status: 'IN_TRANSIT',
      driverId: null,
      shipmentUnits: [{ id: 'u1', status: 'IN_TRANSIT', driverId: 'A' }],
      histories: [{ driverId: 'A', createdAt: '2026-10-20T15:37:00Z' }],
    })).toEqual([{ driverId: 'A', isActive: true }]);
  });

  it('shows both current drivers and preserves completed participation as history', () => {
    expect(getOrderDriverParticipants({
      status: 'PARTIALLY_DELIVERED',
      shipmentUnits: [
        { id: 'u1', status: 'DELIVERED', driverId: 'A' },
        { id: 'u2', status: 'IN_TRANSIT', driverId: 'B' },
        { id: 'u3', status: 'PICKING_UP', driverId: 'C' },
      ],
      histories: [{ driverId: 'A' }, { driverId: 'B' }, { driverId: 'C' }],
    })).toEqual([
      { driverId: 'B', isActive: true },
      { driverId: 'C', isActive: true },
      { driverId: 'A', isActive: false },
    ]);
  });

  it('keeps the physical holder active until the replacement completes pickup', () => {
    const order = {
      status: 'IN_TRANSIT',
      shipmentUnits: [{ id: 'u1', status: 'IN_TRANSIT', driverId: 'NEW' }],
      histories: [{
        shipmentUnitId: 'u1', driverId: 'OLD', taskType: 'PICKUP',
        taskStatus: 'COMPLETED', createdAt: '2026-10-20T14:00:00Z',
      }],
    };
    expect(getOrderDriverParticipants(order)).toEqual([
      { driverId: 'NEW', isActive: true }, { driverId: 'OLD', isActive: true },
    ]);
    expect(getOrderDriverParticipants({
      ...order,
      histories: [{ ...order.histories[0], driverId: 'NEW', createdAt: '2026-10-20T15:00:00Z' }, ...order.histories],
    })).toEqual([
      { driverId: 'NEW', isActive: true }, { driverId: 'OLD', isActive: false },
    ]);
  });

  it('retains terminal and legacy drivers without inventing a handoff', () => {
    expect(getOrderDriverParticipants({
      status: 'DELIVERED', driverId: 'A', histories: [{ driverId: 'A' }],
    })).toEqual([{ driverId: 'A', isActive: false }]);
    expect(getOrderDriverParticipants({
      status: 'IN_TRANSIT', histories: [{ driverId: 'A' }],
    })).toEqual([{ driverId: 'A', isActive: true }]);
    expect(getOrderDriverParticipants(null)).toEqual([]);
  });
});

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

describe('orderCodDisplay', () => {
  const items = [
    { declaredValue: 50000, quantity: 1, goodsPaid: true },
    { declaredValue: 50000, quantity: 1, goodsPaid: false },
  ];

  it('hiện "cần thu" khi đơn chưa giao xong', () => {
    expect(orderCodDisplay({ status: 'IN_TRANSIT', codAmount: 50000, items })).toEqual({ kind: 'due', amount: 50000 });
  });

  it('hiện "đã thu" khi đơn đã giao', () => {
    expect(orderCodDisplay({ status: 'DELIVERED', codAmount: 50000, items })).toEqual({ kind: 'collected', amount: 50000 });
  });

  it.each(['RETURNING', 'RETURNED', 'CANCELED'])('ẩn khi đơn %s', (status) => {
    expect(orderCodDisplay({ status, codAmount: 50000, items })).toEqual({ kind: 'hidden' });
    expect(isReturnedOrCanceledOrder({ status })).toBe(true);
  });

  it('ẩn khi không có tiền hàng phải thu', () => {
    expect(orderCodDisplay({ status: 'IN_TRANSIT', codAmount: 0, items })).toEqual({ kind: 'hidden' });
  });
});

describe('orderCodDisplay — giao thiếu kiện', () => {
  const items = [
    { id: 'a', declaredValue: 100000, quantity: 1, goodsPaid: false },
    { id: 'b', declaredValue: 200000, quantity: 1, goodsPaid: false },
    { id: 'c', declaredValue: 300000, quantity: 1, goodsPaid: true },
  ];
  const unit = (orderItemId: string, status: string) => ({ orderItemId, status });

  it('chỉ tính tiền hàng của kiện đã giao khi có kiện thất lạc', () => {
    const order = {
      status: 'DELIVERED',
      codAmount: 300000,
      items,
      shipmentUnits: [unit('a', 'DELIVERED'), unit('b', 'LOST'), unit('c', 'DELIVERED')],
    };
    expect(orderCodDisplay(order)).toEqual({ kind: 'collected', amount: 100000 });
  });

  it('bỏ kiện shop không giao khỏi số cần thu', () => {
    const order = {
      status: 'IN_TRANSIT',
      codAmount: 300000,
      items,
      shipmentUnits: [unit('a', 'CANCELED'), unit('b', 'IN_TRANSIT'), unit('c', 'IN_TRANSIT')],
    };
    expect(orderCodDisplay(order)).toEqual({ kind: 'due', amount: 200000 });
  });

  it('ẩn khi cả đơn thất lạc', () => {
    const order = { status: 'LOST', codAmount: 300000, items, shipmentUnits: [unit('a', 'LOST'), unit('b', 'LOST')] };
    expect(orderCodDisplay(order)).toEqual({ kind: 'hidden' });
  });
});
