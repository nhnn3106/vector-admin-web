import { describe, expect, it } from 'vitest';
import { agentCheckLabels, agentDisplayTime } from './agentPresentation';

describe('operator-facing Agent labels', () => {
  it('translates known codes and safely describes unknown ones without leaking them', () => {
    const labels = agentCheckLabels(['PACKING_FIT', 'PACKING_FIT', 'FUTURE_INTERNAL_REASON']);
    expect(labels).toHaveLength(2);
    expect(labels[0]).toBe('Các kiện hàng xếp vừa khoang xe');
    expect(labels.join(' ')).not.toContain('FUTURE_INTERNAL_REASON');
    expect(labels[1]).toContain('chưa có mô tả');
  });
  it('shows server UTC timestamps in Vietnam time regardless of browser timezone', () => {
    expect(agentDisplayTime('2026-10-21T01:10:00Z')).toContain('08:10');
    expect(agentDisplayTime('invalid')).toBe('Chưa rõ thời gian');
  });
});
