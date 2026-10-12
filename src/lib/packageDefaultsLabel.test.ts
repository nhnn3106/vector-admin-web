import { describe, expect, it } from 'vitest';
import { packageDefaultsLabel } from './packageDefaultsLabel';

const item = {
  line: 2,
  itemName: 'Áo thun',
  quantity: 1,
  weight: 0.5,
  length: 20,
  width: 15,
  height: 10,
  declaredValue: 150_000,
  isFragile: false,
};

describe('packageDefaultsLabel', () => {
  it('nêu đúng phần lấy theo quy cách chung', () => {
    expect(packageDefaultsLabel({ items: [{ ...item, defaulted: ['quantity', 'dimensions'] }] })).toBe(
      'Quy cách chung: 1 kiện · 20×15×10 cm',
    );
    expect(packageDefaultsLabel({ items: [{ ...item, defaulted: ['weight'] }] })).toBe('Quy cách chung: 0,5 kg');
  });

  it('đơn lấy đủ từ file thì không có nhãn', () => {
    expect(packageDefaultsLabel({ items: [item] })).toBeNull();
    expect(packageDefaultsLabel({ items: [{ ...item, defaulted: [] }] })).toBeNull();
  });
});
