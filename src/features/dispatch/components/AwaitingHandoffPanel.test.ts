import { describe, expect, it } from 'vitest';
import { parseLatLng } from './AwaitingHandoffPanel';

describe('parseLatLng — điểm bàn giao điều phối viên nhập', () => {
  it('reads "lat, lng" pasted from Google Maps', () => {
    expect(parseLatLng('10.78, 106.705')).toEqual({ lat: 10.78, lng: 106.705 });
    expect(parseLatLng(' 10.78 106.705 ')).toEqual({ lat: 10.78, lng: 106.705 });
  });

  it('rejects text, a single number and out-of-range coordinates', () => {
    expect(parseLatLng('Bến Thành')).toBeNull();
    expect(parseLatLng('10.78')).toBeNull();
    expect(parseLatLng('100, 106.7')).toBeNull();
    expect(parseLatLng('10.78, 200')).toBeNull();
  });
});
