import type { ManualAssignRequest, ManualAssignResponse } from '@/types/dispatch';
import { tr } from '@/i18n/runtime';

/** A submitted offer is successful only for the requested destination and pending state. */
export function assertManualOfferResponse(result: ManualAssignResponse, request: ManualAssignRequest): void {
  const valid = result?.success === true && !!result.data?.id && (
    request.vehicleId
      ? result.kind === 'manifest' && result.data.vehicleId === request.vehicleId && result.data.status === 'OFFERED'
      : result.kind === 'addon-offer' && result.data.manifestId === request.targetManifestId && result.data.status === 'PENDING'
  );
  if (!valid) throw new Error(tr('lib.manualDispatch.invalidResponse'));
}

export function manualDispatchErrorMessage(error: unknown): string {
  const failure = error as { data?: { code?: string; message?: unknown }; message?: string } | null;
  const message = failure?.data?.message;
  const code = failure?.data?.code || (typeof message === 'string' ? message : '');
  const messages: Record<string, string> = {
    INSUFFICIENT_DRIVER_BALANCE: tr('lib.manualDispatch.errors.INSUFFICIENT_DRIVER_BALANCE'),
    DRIVER_BALANCE_UNAVAILABLE: tr('lib.manualDispatch.errors.DRIVER_BALANCE_UNAVAILABLE'),
    DRIVER_PAYMENT_IDENTITY_UNAVAILABLE: tr('lib.manualDispatch.errors.DRIVER_PAYMENT_IDENTITY_UNAVAILABLE'),
    MANUAL_ROUTE_MUST_COVER_ALL_SELECTED_UNITS: tr('lib.manualDispatch.errors.MANUAL_ROUTE_MUST_COVER_ALL_SELECTED_UNITS'),
    MANUAL_ROUTE_INFEASIBLE: tr('lib.manualDispatch.errors.MANUAL_ROUTE_INFEASIBLE'),
    MANUAL_INSERTION_POLICY_EXCEEDED: tr('lib.manualDispatch.errors.MANUAL_INSERTION_POLICY_EXCEEDED'),
    MANUAL_DISPATCH_SNAPSHOT_STALE: tr('lib.manualDispatch.errors.MANUAL_DISPATCH_SNAPSHOT_STALE'),
    ADDON_SNAPSHOT_STALE: tr('lib.manualDispatch.errors.ADDON_SNAPSHOT_STALE'),
    TARGET_IN_DECLINED_OFFER_COOLDOWN: tr('lib.manualDispatch.errors.TARGET_IN_DECLINED_OFFER_COOLDOWN'),
    MANUAL_ROUTING_UNAVAILABLE: tr('lib.manualDispatch.errors.MANUAL_ROUTING_UNAVAILABLE'),
    VRP_VALIDATION_UNAVAILABLE: tr('lib.manualDispatch.errors.VRP_VALIDATION_UNAVAILABLE'),
    MANUAL_ROUTING_RESPONSE_INVALID: tr('lib.manualDispatch.errors.MANUAL_ROUTING_RESPONSE_INVALID'),
    MANUAL_DEPENDENCY_UNAVAILABLE: tr('lib.manualDispatch.errors.MANUAL_DEPENDENCY_UNAVAILABLE'),
    MANUAL_PACKING_RESPONSE_INVALID: tr('lib.manualDispatch.errors.MANUAL_PACKING_RESPONSE_INVALID'),
    MANUAL_PACKING_INFEASIBLE: tr('lib.manualDispatch.errors.MANUAL_PACKING_INFEASIBLE'),
    INVALID_DECLARED_VALUE: tr('lib.manualDispatch.errors.INVALID_DECLARED_VALUE'),
    INVALID_PARCEL_DIMENSIONS_OR_WEIGHT: tr('lib.manualDispatch.errors.INVALID_PARCEL_DIMENSIONS_OR_WEIGHT'),
    PARCEL_EXCEEDS_VEHICLE_DIMENSIONS: tr('lib.manualDispatch.errors.PARCEL_EXCEEDS_VEHICLE_DIMENSIONS'),
    MANIFEST_ROUTE_DATA_INCOMPLETE: tr('lib.manualDispatch.errors.MANIFEST_ROUTE_DATA_INCOMPLETE'),
  };
  return messages[code] || (typeof message === 'string' && !/^[A-Z][A-Z0-9_]+$/.test(message) ? message : undefined)
    || failure?.message || tr('lib.manualDispatch.sendFailed');
}
