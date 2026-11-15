import type { AgentCaseView, AgentVrpProposal } from '@/types/agent';
import { tr } from '@/i18n/runtime';

/** Display labels come from existing board data, never from Agent-authored identities. */
export interface AgentDisplayContext {
  drivers?: { id: string; fullName?: string | null }[];
  vehicles?: { id: string; plateNumber: string }[];
  orders?: {
    id: string;
    orderCode: string;
    contact?: { senderAddress?: string; receiverAddress?: string };
    shipmentUnits?: { id: string; unitCode: string }[];
  }[];
  manifests?: {
    id: string;
    manifestCode: string;
    stops?: { orderId: string; orderCode: string | null; stopType: string; address: string | null }[];
  }[];
}

export function agentCaseLabel(item: AgentCaseView, context: AgentDisplayContext = {}): string {
  const source = context.manifests?.find((manifest) => manifest.id === item.sourceManifestId);
  const parentId = item.decision?.snapshot.vrpSimulation?.proposals[0]?.parentOrderId;
  const orderCode = context.orders?.find((order) => order.id === parentId)?.orderCode
    ?? source?.stops?.find((stop) => stop.orderCode)?.orderCode;
  return orderCode ? tr('lib.agent.orderTitle', { code: orderCode }) : source ? tr('lib.agent.tripTitle', { code: source.manifestCode }) : tr('lib.agent.tripNeedsDriver');
}

export function agentProposalLabels(proposal: AgentVrpProposal, context: AgentDisplayContext = {}) {
  const order = context.orders?.find((item) => item.id === proposal.parentOrderId);
  const stops = context.manifests?.flatMap((manifest) => manifest.stops ?? [])
    .filter((stop) => stop.orderId === proposal.parentOrderId) ?? [];
  return {
    driver: context.drivers?.find((item) => item.id === proposal.driverId)?.fullName?.trim() || tr('lib.agent.driverNameMissing'),
    vehicle: context.vehicles?.find((item) => item.id === proposal.vehicleId)?.plateNumber || tr('lib.agent.plateMissing'),
    pickup: order?.contact?.senderAddress || stops.find((stop) => stop.stopType === 'PICKUP')?.address || tr('lib.agent.pickup'),
    delivery: order?.contact?.receiverAddress || stops.find((stop) => stop.stopType === 'DELIVERY')?.address || tr('lib.agent.delivery'),
    unitLabel: (unitId: string) => order?.shipmentUnits?.find((unit) => unit.id === unitId)?.unitCode
      || tr('lib.agent.parcelN', { n: proposal.shipmentUnitIds.indexOf(unitId) + 1 }),
  };
}

export function agentDisplayTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(date)
    : tr('lib.agent.timeUnknown');
}

/** Unknown server codes must never fall through as raw operator-facing text. */
const CHECK_LABELS: Record<string, string> = {
  SOURCE_EXHAUSTED: tr('lib.agent.check.SOURCE_EXHAUSTED'),
  ORDER_ELIGIBLE: tr('lib.agent.check.ORDER_ELIGIBLE'),
  UNIT_COVERAGE: tr('lib.agent.check.UNIT_COVERAGE'),
  RESERVATION_CLEAR: tr('lib.agent.check.RESERVATION_CLEAR'),
  FLEET_ELIGIBLE: tr('lib.agent.check.FLEET_ELIGIBLE'),
  PAIRING_VALID: tr('lib.agent.check.PAIRING_VALID'),
  LOCATION_FRESH: tr('lib.agent.check.LOCATION_FRESH'),
  CAPACITY_FIT: tr('lib.agent.check.CAPACITY_FIT'),
  PARCEL_DIMENSIONS: tr('lib.agent.check.PARCEL_DIMENSIONS'),
  PACKING_FIT: tr('lib.agent.check.PACKING_FIT'),
  PICKUP_DELIVERY_PRECEDENCE: tr('lib.agent.check.PICKUP_DELIVERY_PRECEDENCE'),
  TIME_WINDOWS: tr('lib.agent.check.TIME_WINDOWS'),
  LOWER_ESTIMATED_TIME: tr('lib.agent.check.LOWER_ESTIMATED_TIME'),
  SHORTER_DISTANCE: tr('lib.agent.check.SHORTER_DISTANCE'),
  VERIFIED_CONSTRAINTS: tr('lib.agent.check.VERIFIED_CONSTRAINTS'),
  NO_PREFERENCE: tr('lib.agent.check.NO_PREFERENCE'),
  VRP_PROPOSALS_AVAILABLE: tr('lib.agent.check.VRP_PROPOSALS_AVAILABLE'),
  SIMULATION_MISSING: tr('lib.agent.check.SIMULATION_MISSING'),
  ELIGIBLE_ALTERNATIVE_AFTER_RETRY_EXHAUSTED: tr('lib.agent.check.ELIGIBLE_ALTERNATIVE_AFTER_RETRY_EXHAUSTED'),
  NO_ELIGIBLE_ALTERNATIVE: tr('lib.agent.check.NO_ELIGIBLE_ALTERNATIVE'),
  NO_FEASIBLE_PLAN: tr('lib.agent.check.NO_FEASIBLE_PLAN'),
  SERVICE_TYPE_OUT_OF_SCOPE: tr('lib.agent.check.SERVICE_TYPE_OUT_OF_SCOPE'),
  ORDER_INELIGIBLE: tr('lib.agent.check.ORDER_INELIGIBLE'),
  UNIT_INELIGIBLE: tr('lib.agent.check.UNIT_INELIGIBLE'),
  PARCEL_DIMENSIONS_MISSING: tr('lib.agent.check.PARCEL_DIMENSIONS_MISSING'),
  FLEET_INELIGIBLE: tr('lib.agent.check.FLEET_INELIGIBLE'),
  LOCATION_NOT_FRESH: tr('lib.agent.check.LOCATION_NOT_FRESH'),
  RESOURCE_RESERVED: tr('lib.agent.check.RESOURCE_RESERVED'),
  CAPACITY_EXCEEDED: tr('lib.agent.check.CAPACITY_EXCEEDED'),
  PACKING_INVALID: tr('lib.agent.check.PACKING_INVALID'),
  SOURCE_NOT_EXHAUSTED: tr('lib.agent.check.SOURCE_NOT_EXHAUSTED'),
  SOURCE_UNITS_INCOMPLETE: tr('lib.agent.check.SOURCE_UNITS_INCOMPLETE'),
  ORDER_CONTEXT_INCOMPLETE: tr('lib.agent.check.ORDER_CONTEXT_INCOMPLETE'),
  ROUTING_UNVERIFIED: tr('lib.agent.check.ROUTING_UNVERIFIED'),
  UNIT_COVERAGE_INVALID: tr('lib.agent.check.UNIT_COVERAGE_INVALID'),
  ROUTE_LOCATION_MISMATCH: tr('lib.agent.check.ROUTE_LOCATION_MISMATCH'),
  PRECEDENCE_INVALID: tr('lib.agent.check.PRECEDENCE_INVALID'),
  TIME_WINDOWS_UNVERIFIED: tr('lib.agent.check.TIME_WINDOWS_UNVERIFIED'),
  TIME_WINDOWS_INVALID: tr('lib.agent.check.TIME_WINDOWS_INVALID'),
  ORDER_SCOPE_MISMATCH: tr('lib.agent.check.ORDER_SCOPE_MISMATCH'),
  FLEET_SCOPE_MISMATCH: tr('lib.agent.check.FLEET_SCOPE_MISMATCH'),
  SNAPSHOT_CHANGED: tr('lib.agent.check.SNAPSHOT_CHANGED'),
  SNAPSHOT_STALE: tr('lib.agent.check.SNAPSHOT_STALE'),
  DEPENDENCY_UNAVAILABLE: tr('lib.agent.check.DEPENDENCY_UNAVAILABLE'),
  MODEL_TIMEOUT: tr('lib.agent.check.MODEL_TIMEOUT'),
};

export function agentCheckLabels(codes: string[]): string[] {
  return [...new Set(codes.map((code) => CHECK_LABELS[code] ?? tr('lib.agent.checkUnknown')))];
}

export function agentOfferStatus(status?: string | null): string {
  switch (status) {
    case 'OFFERED': return tr('lib.agent.offer.OFFERED');
    case 'ASSIGNED':
    case 'IN_PROGRESS': return tr('lib.agent.offer.IN_PROGRESS');
    case 'COMPLETED': return tr('lib.agent.offer.COMPLETED');
    case 'REJECTED':
    case 'EXPIRED': return tr('lib.agent.offer.EXPIRED');
    case 'CANCELED': return tr('lib.agent.offer.CANCELED');
    default: return tr('lib.agent.offer.unknown');
  }
}
