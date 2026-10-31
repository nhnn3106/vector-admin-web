import { describe, expect, it } from 'vitest';
import type { ManualAssignResponse } from '@/types/dispatch';
import { assertManualOfferResponse, manualDispatchErrorMessage } from './manualDispatch';

describe('manual dispatch pending result contract', () => {
  it('accepts an OFFERED manifest for the selected vehicle', () => {
    expect(() => assertManualOfferResponse({ success: true, kind: 'manifest',
      data: { id: 'm', vehicleId: 'v', status: 'OFFERED' } } as ManualAssignResponse, { orderId: 'o', vehicleId: 'v' })).not.toThrow();
  });
  it('accepts a PENDING add-on for the selected manifest', () => {
    expect(() => assertManualOfferResponse({ success: true, kind: 'addon-offer',
      data: { id: 'a', manifestId: 'm', status: 'PENDING' } } as ManualAssignResponse, { orderId: 'o', targetManifestId: 'm' })).not.toThrow();
  });
  it.each([
    { success: false, kind: 'manifest', data: { id: 'm', vehicleId: 'v', status: 'OFFERED' } },
    { success: true, kind: 'manifest', data: { id: 'm', vehicleId: 'other', status: 'OFFERED' } },
    { success: true, kind: 'manifest', data: { id: 'm', vehicleId: 'v', status: 'ASSIGNED' } },
    { success: true, kind: 'addon-offer', data: { id: 'a', manifestId: 'm', status: 'PENDING' } },
    { success: true, kind: 'manifest', data: null },
    { success: true, kind: 'manifest', data: { vehicleId: 'v', status: 'OFFERED' } },
  ])('rejects an unexpected vehicle response %#', response => {
    expect(() => assertManualOfferResponse(response as ManualAssignResponse, { orderId: 'o', vehicleId: 'v' })).toThrow();
  });
  it.each(['ACCEPTED', 'REJECTED', 'EXPIRED'])('rejects add-on state %s', status => {
    expect(() => assertManualOfferResponse({ success: true, kind: 'addon-offer',
      data: { id: 'a', manifestId: 'm', status } } as ManualAssignResponse, { orderId: 'o', targetManifestId: 'm' })).toThrow();
  });
  it('rejects an add-on for a different manifest', () => {
    expect(() => assertManualOfferResponse({ success: true, kind: 'addon-offer',
      data: { id: 'a', manifestId: 'other', status: 'PENDING' } } as ManualAssignResponse, { orderId: 'o', targetManifestId: 'm' })).toThrow();
  });
  it('explains balance and partial rejection without claiming assignment', () => {
    expect(manualDispatchErrorMessage({ data: { code: 'INSUFFICIENT_DRIVER_BALANCE' } })).toContain('không đủ ký quỹ');
    expect(manualDispatchErrorMessage({ data: { message: 'MANUAL_ROUTE_MUST_COVER_ALL_SELECTED_UNITS' } })).toContain('Chưa gửi lời mời');
  });
  it('handles malformed error payloads and hides unknown raw codes', () => {
    expect(manualDispatchErrorMessage({ data: { message: ['INVALID'] } })).toContain('Chưa gửi');
    expect(manualDispatchErrorMessage({ data: { message: 'PRIVATE_INTERNAL_CODE' } })).not.toContain('PRIVATE_INTERNAL_CODE');
  });
});
