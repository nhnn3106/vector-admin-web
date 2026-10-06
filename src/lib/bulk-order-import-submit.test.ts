import { describe, expect, it } from 'vitest';
import {
  INITIAL_CREATE_STATE,
  WalletBudget,
  applyOutcome,
  canSubmit,
  classifyCreateResponse,
  isQuoteFresh,
  markSending,
  mustReplayAttempt,
  prepareAttempt,
  type RowCreateState,
} from './bulk-order-import-submit';

const createdBody = {
  status: 201,
  message: 'Order created successfully',
  data: { id: 'o-1', orderCode: 'ORD-1-ABCD', shippingFee: 32000 },
};

describe('classifyCreateResponse', () => {
  it('201 → đã tạo, 202 → chờ giữ tiền ví', () => {
    expect(classifyCreateResponse(201, createdBody)).toEqual({
      kind: 'CREATED', orderId: 'o-1', orderCode: 'ORD-1-ABCD', shippingFee: 32000,
    });
    expect(classifyCreateResponse(202, { ...createdBody, operationStatus: 'PENDING' })).toMatchObject({
      kind: 'PAYMENT_PENDING', orderCode: 'ORD-1-ABCD',
    });
  });

  it('mất mạng hoặc 5xx → chưa rõ kết quả (phải gửi lại đúng key)', () => {
    expect(classifyCreateResponse(null, null).kind).toBe('UNKNOWN');
    expect(classifyCreateResponse(500, { message: 'An unexpected error occurred' }).kind).toBe('UNKNOWN');
    expect(classifyCreateResponse(502, null).kind).toBe('UNKNOWN');
  });

  it('ví từ chối giữ tiền → thất bại chắc chắn; hết lượt thử → cần hỗ trợ kiểm tra', () => {
    const terminal = (code: string, status = 409) => classifyCreateResponse(status, {
      status, code, message: 'x',
      data: { orderCode: 'ORD-2-XYZ', operationStatus: 'FAILED_TERMINAL', holdIntentStatus: 'FAILED_TERMINAL' },
    });
    const insufficient = terminal('INSUFFICIENT_FUNDS');
    expect(insufficient.kind).toBe('PAYMENT_REJECTED');
    expect((insufficient as { message: string }).message).toContain('Ví không đủ số dư');
    expect(terminal('PAYMENT_OUTCOME_UNKNOWN_RETRY_EXHAUSTED', 503).kind).toBe('NEEDS_REVIEW');
  });

  it('409 báo giá hết hạn → QUOTE_STALE; 409 trùng key khác nội dung → NEEDS_REVIEW', () => {
    expect(classifyCreateResponse(409, { status: 409, message: 'Báo giá đã hết hạn lúc 10:05.' }).kind).toBe('QUOTE_STALE');
    expect(classifyCreateResponse(409, { status: 409, message: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' }).kind).toBe('NEEDS_REVIEW');
  });

  it('4xx → bị từ chối; ví âm và 401/403 dừng cả lượt', () => {
    const validation = classifyCreateResponse(400, {
      status: 400, message: 'Validation failed', data: { 'contact.receiverName': 'Receiver name is required' },
    });
    expect(validation).toEqual({ kind: 'REJECTED', fatal: false, message: 'Dữ liệu không hợp lệ: Receiver name is required' });
    expect(classifyCreateResponse(400, { message: 'Ví doanh nghiệp đang âm 15.000đ (…)' })).toMatchObject({ kind: 'REJECTED', fatal: true });
    expect(classifyCreateResponse(403, { message: 'Forbidden' })).toMatchObject({ kind: 'REJECTED', fatal: true });
    expect(classifyCreateResponse(401, null)).toMatchObject({ kind: 'REJECTED', fatal: true });
  });
});

describe('vòng đời Idempotency-Key của một dòng', () => {
  let keys = 0;
  const newKey = () => `key-${++keys}`;

  it('lần đầu tạo key mới với body mới', () => {
    const { attempt, replay } = prepareAttempt(INITIAL_CREATE_STATE, () => '{"a":1}', newKey);
    expect(replay).toBe(false);
    expect(attempt.body).toBe('{"a":1}');
  });

  it('kết quả chưa rõ / đang gửi dở / chờ giữ tiền → gửi lại đúng key và body cũ, bỏ qua body mới', () => {
    const first = { key: 'key-A', body: '{"quoteId":"q1"}' };
    for (const status of ['UNKNOWN', 'SENDING', 'PAYMENT_PENDING'] as const) {
      const state: RowCreateState = { status, attempt: first };
      expect(mustReplayAttempt(state)).toBe(true);
      const { attempt, replay } = prepareAttempt(state, () => '{"quoteId":"q2"}', newKey);
      expect(replay).toBe(true);
      expect(attempt).toBe(first);
    }
  });

  it('bị từ chối chắc chắn → lần tạo lại dùng key mới', () => {
    const sent = markSending(INITIAL_CREATE_STATE, { key: 'key-B', body: '{}' });
    const failed = applyOutcome(sent, classifyCreateResponse(409, { message: 'Báo giá đã hết hạn' }));
    expect(failed.status).toBe('FAILED');
    expect(mustReplayAttempt(failed)).toBe(false);
    const { attempt, replay } = prepareAttempt(failed, () => '{"quoteId":"q3"}', newKey);
    expect(replay).toBe(false);
    expect(attempt.key).not.toBe('key-B');
  });

  it('đã tạo hoặc cần hỗ trợ kiểm tra → không gửi nữa', () => {
    const sent = markSending(INITIAL_CREATE_STATE, { key: 'key-C', body: '{}' });
    const created = applyOutcome(sent, classifyCreateResponse(201, createdBody));
    expect(created).toMatchObject({ status: 'CREATED', orderCode: 'ORD-1-ABCD', chargedFee: 32000 });
    expect(canSubmit(created)).toBe(false);
    const review = applyOutcome(sent, classifyCreateResponse(409, { message: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' }));
    expect(canSubmit(review)).toBe(false);
    expect(canSubmit({ status: 'SENDING', attempt: { key: 'k', body: '{}' } })).toBe(false);
  });

  it('chờ giữ tiền rồi kiểm tra lại ra 201 → đã tạo, giữ mã đơn', () => {
    const pending = applyOutcome(markSending(INITIAL_CREATE_STATE, { key: 'key-D', body: '{}' }), classifyCreateResponse(202, createdBody));
    expect(pending.status).toBe('PAYMENT_PENDING');
    const done = applyOutcome(markSending(pending, pending.attempt!), classifyCreateResponse(201, createdBody));
    expect(done).toMatchObject({ status: 'CREATED', orderCode: 'ORD-1-ABCD', attempt: { key: 'key-D' } });
  });
});

describe('báo giá & ví', () => {
  it('báo giá phải còn hạn quá biên an toàn', () => {
    const now = Date.parse('2026-10-05T10:00:00Z');
    expect(isQuoteFresh('2026-10-05T10:05:00Z', now)).toBe(true);
    expect(isQuoteFresh('2026-10-05T10:00:30Z', now)).toBe(false);
    expect(isQuoteFresh(undefined, now)).toBe(false);
  });

  it('ngân sách ví trừ dần theo từng đơn trả qua ví', () => {
    const budget = new WalletBudget(100_000);
    expect(budget.canAfford(60_000)).toBe(true);
    budget.spend(60_000);
    expect(budget.canAfford(60_000)).toBe(false);
    expect(budget.available).toBe(40_000);
  });
});
