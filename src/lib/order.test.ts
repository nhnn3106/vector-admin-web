import { describe, expect, it } from 'vitest';
import { isAwaitingRedispatch } from './order';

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
