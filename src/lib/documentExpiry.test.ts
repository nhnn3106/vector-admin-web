import { describe, expect, it } from 'vitest';
import { documentExpiryStatus } from './documentExpiry';

const NOW = new Date(2026, 9, 23, 15, 0);

describe('documentExpiryStatus', () => {
  it('flags expired and soon-to-expire documents', () => {
    expect(documentExpiryStatus('22/10/2026', NOW)).toEqual({ tone: 'expired', label: 'Đã hết hạn' });
    expect(documentExpiryStatus('23/10/2026', NOW)).toEqual({ tone: 'soon', label: 'Hết hạn hôm nay' });
    expect(documentExpiryStatus('30/10/2026', NOW)).toEqual({ tone: 'soon', label: 'Còn 7 ngày' });
    expect(documentExpiryStatus('01/01/2030', NOW)).toEqual({ tone: 'ok', label: 'Còn hạn' });
  });

  it('handles no-expiry licenses and missing or unreadable values', () => {
    expect(documentExpiryStatus('Không thời hạn', NOW).tone).toBe('ok');
    expect(documentExpiryStatus(null, NOW)).toEqual({ tone: 'missing', label: 'Chưa khai' });
    expect(documentExpiryStatus('31/02/2030', NOW).tone).toBe('missing');
  });
});
