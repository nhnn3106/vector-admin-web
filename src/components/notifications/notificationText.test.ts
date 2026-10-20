import { describe, expect, it } from 'vitest';
import { notificationTarget, notificationTargetLabel } from './notificationText';

describe('notificationTarget', () => {
  it('opens the pricing table for a pricing change, whatever the stage', () => {
    for (const stage of ['SCHEDULED', 'REMINDER', 'APPLIED', 'CANCELED']) {
      const notification = { type: 'PRICING_CHANGE', data: { kind: 'PRICING_CHANGE', scope: 'PRICING', stage } };
      expect(notificationTarget(notification)).toBe('/dashboard/pricing#bang-gia');
      expect(notificationTargetLabel(notification)).toBe('Xem bảng giá cước');
    }
  });

  it('opens the tier section for a fee-policy change', () => {
    const notification = { type: 'PRICING_CHANGE', data: { kind: 'PRICING_CHANGE', scope: 'FEE_POLICY', stage: 'APPLIED' } };
    expect(notificationTarget(notification)).toBe('/dashboard/pricing#uu-dai-hang');
    expect(notificationTargetLabel(notification)).toBe('Xem ưu đãi & phí theo hạng');
  });

  it('upgrades older pricing notices that only stored the page without a section', () => {
    const notification = { type: 'PRICING_CHANGE', data: { scope: 'FEE_POLICY', href: '/dashboard/pricing' } };
    expect(notificationTarget(notification)).toBe('/dashboard/pricing#uu-dai-hang');
  });

  it('keeps the stored link of other notifications and ignores links outside the app', () => {
    expect(notificationTarget({ type: 'LOYALTY_VOUCHER_ISSUED', data: { href: '/dashboard/vouchers' } })).toBe('/dashboard/vouchers');
    expect(notificationTarget({ type: 'X', data: { href: 'https://evil.example' } })).toBeNull();
    expect(notificationTarget({ type: 'X', data: {} })).toBeNull();
  });
});
