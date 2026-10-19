import type { AgentVrpSimulation } from "@/types/agent";
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const uuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(v);
const time = (v: unknown): v is string =>
  typeof v === "string" && v.endsWith("Z") && Number.isFinite(Date.parse(v));
const number = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
const code = (v: unknown) =>
  typeof v === "string" && /^[A-Z][A-Z_]{0,79}$/.test(v);
const checks = [
  "SOURCE_EXHAUSTED",
  "ORDER_ELIGIBLE",
  "UNIT_COVERAGE",
  "RESERVATION_CLEAR",
  "FLEET_ELIGIBLE",
  "PAIRING_VALID",
  "LOCATION_FRESH",
  "CAPACITY_FIT",
  "PARCEL_DIMENSIONS",
  "PACKING_FIT",
  "PICKUP_DELIVERY_PRECEDENCE",
  "TIME_WINDOWS",
];
/** Reject incomplete or authority-bearing alternatives before showing route details. */
export function parseVrpSimulation(input: unknown): AgentVrpSimulation | null {
  if (
    !record(input) ||
    !["FEASIBLE", "NO_FEASIBLE_PLAN", "UNAVAILABLE", "INCOMPLETE"].includes(
      String(input.status),
    ) ||
    !time(input.snapshotAt) ||
    typeof input.inputFingerprint !== "string" ||
    !/^[a-f\d]{64}$/.test(input.inputFingerprint) ||
    !Array.isArray(input.reasonCodes) ||
    input.reasonCodes.length > 20 ||
    !input.reasonCodes.every(code) ||
    !Array.isArray(input.proposals) ||
    input.proposals.length > 3 ||
    (input.status === "FEASIBLE") !== input.proposals.length > 0
  )
    return null;
  const ids = new Set<string>();
  for (const p of input.proposals) {
    if (
      !record(p) ||
      typeof p.proposalId !== "string" ||
      !/^[a-f\d]{64}$/.test(p.proposalId) ||
      ids.has(p.proposalId) ||
      p.status !== "ADVISORY" ||
      p.executionAuthority !== false ||
      !uuid(p.driverId) ||
      !uuid(p.vehicleId) ||
      !uuid(p.parentOrderId) ||
      !Array.isArray(p.shipmentUnitIds) ||
      !p.shipmentUnitIds.length ||
      p.shipmentUnitIds.length > 10 ||
      !p.shipmentUnitIds.every(uuid) ||
      new Set(p.shipmentUnitIds).size !== p.shipmentUnitIds.length ||
      p.snapshotAt !== input.snapshotAt ||
      !time(p.expiresAt) ||
      Date.parse(p.expiresAt) !== Date.parse(input.snapshotAt) + 120000 ||
      p.reason !== "ELIGIBLE_ALTERNATIVE_AFTER_RETRY_EXHAUSTED" ||
      !number(p.distanceKm) ||
      !number(p.estimatedMinutes) ||
      p.baseline !== null ||
      p.metricSource !== "ROUTING_OSRM_DISTANCE_SPEED_PLUS_HANDLING_ESTIMATE" ||
      !Array.isArray(p.evidenceRefs) ||
      !p.evidenceRefs.length ||
      p.evidenceRefs.length > 3 ||
      !p.evidenceRefs.every(
        (ref) =>
          typeof ref === "string" && /^evidence_[A-Za-z0-9]{1,64}$/.test(ref),
      ) ||
      !Array.isArray(p.verifiedConstraints) ||
      p.verifiedConstraints.length !== checks.length ||
      !checks.every((c) => (p.verifiedConstraints as unknown[]).includes(c)) ||
      !Array.isArray(p.stops) ||
      p.stops.length !== p.shipmentUnitIds.length * 2
    )
      return null;
    ids.add(p.proposalId);
    const picked = new Set<string>(),
      delivered = new Set<string>();
    for (const [i, stop] of p.stops.entries()) {
      if (
        !record(stop) ||
        stop.sequence !== i + 1 ||
        !uuid(stop.shipmentUnitId) ||
        !p.shipmentUnitIds.includes(stop.shipmentUnitId) ||
        (stop.etaMin !== null && !number(stop.etaMin))
      )
        return null;
      if (stop.type === "PICKUP" && !picked.has(stop.shipmentUnitId))
        picked.add(stop.shipmentUnitId);
      else if (
        stop.type === "DELIVERY" &&
        picked.has(stop.shipmentUnitId) &&
        !delivered.has(stop.shipmentUnitId)
      )
        delivered.add(stop.shipmentUnitId);
      else return null;
    }
    if (delivered.size !== p.shipmentUnitIds.length) return null;
  }
  return input as unknown as AgentVrpSimulation;
}
