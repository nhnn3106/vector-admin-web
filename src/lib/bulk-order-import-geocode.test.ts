import { describe, expect, it, vi } from 'vitest';
import { assessGeocodeFeature, geocodeAddress, geocodeQueryProblem, mapWithConcurrency } from './bulk-order-import-geocode';

describe('assessGeocodeFeature', () => {
  it('không có kết quả → FAILED', () => {
    expect(assessGeocodeFeature(null).status).toBe('FAILED');
  });

  it('chỉ khớp tới cấp quận/tỉnh → FAILED', () => {
    const result = assessGeocodeFeature({ center: [106.68, 10.78], place_name: 'Quận 3, TP HCM', place_type: ['place'], relevance: 1 });
    expect(result.status).toBe('FAILED');
    expect(result.message).toContain('cấp quận/tỉnh');
  });

  it('khớp theo tên đường (thường gặp ở VN) → cần xác nhận', () => {
    const result = assessGeocodeFeature({
      center: [106.670555, 10.792608],
      place_name: 'Lê Văn Sỹ, Phú Nhuận, Thành phố Hồ Chí Minh',
      place_type: ['address'],
      relevance: 0.43,
      properties: { accuracy: 'street' },
    });
    expect(result).toMatchObject({ status: 'NEEDS_CONFIRM', source: 'GEOCODE', lng: 106.670555, lat: 10.792608 });
    expect(result.matchedAddress).toContain('Phú Nhuận');
  });

  it('khớp số nhà/POI với độ tin cậy cao → OK', () => {
    expect(assessGeocodeFeature({
      center: [106.7, 10.77], place_name: '45 Lê Lợi', place_type: ['address'], relevance: 0.95, properties: { accuracy: 'rooftop' },
    }).status).toBe('OK');
    expect(assessGeocodeFeature({ center: [106.7, 10.77], place_name: 'Chợ Bến Thành', place_type: ['poi'], relevance: 0.6 }).status)
      .toBe('NEEDS_CONFIRM');
  });
});

describe('geocodeAddress', () => {
  it('gọi Mapbox v5 có giới hạn VN, tiếng Việt, ưu tiên gần điểm lấy', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      features: [{ center: [106.7, 10.77], place_name: 'Lê Lợi', place_type: ['address'], relevance: 0.7, properties: { accuracy: 'street' } }],
    }), { status: 200 }));
    const result = await geocodeAddress('45 Lê Lợi, Q1', { token: 'tk', proximity: [106.65, 10.8], fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.status).toBe('NEEDS_CONFIRM');
    const url = String((fetchImpl.mock.calls[0] as unknown[])[0]);
    expect(url).toContain('/geocoding/v5/mapbox.places/45%20L%C3%AA%20L%E1%BB%A3i%2C%20Q1.json?');
    expect(url).toContain('country=vn');
    expect(url).toContain('language=vi');
    expect(url).toContain('proximity=106.65%2C10.8');
  });

  it('địa chỉ quá dài hoặc thiếu token → FAILED, không gọi mạng', async () => {
    const fetchImpl = vi.fn();
    const long = Array.from({ length: 25 }, (_, index) => `từ${index}`).join(' ');
    expect(geocodeQueryProblem(long)).not.toBeNull();
    expect((await geocodeAddress(long, { token: 'tk', fetchImpl: fetchImpl as unknown as typeof fetch })).status).toBe('FAILED');
    expect((await geocodeAddress('1 Lê Lợi', { token: '', fetchImpl: fetchImpl as unknown as typeof fetch })).status).toBe('FAILED');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('mapWithConcurrency', () => {
  it('giữ thứ tự kết quả và không vượt số luồng', async () => {
    let running = 0;
    let peak = 0;
    const result = await mapWithConcurrency([5, 1, 3, 2, 4], 2, async (value) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, value));
      running -= 1;
      return value * 10;
    });
    expect(result).toEqual([50, 10, 30, 20, 40]);
    expect(peak).toBeLessThanOrEqual(2);
  });
});
