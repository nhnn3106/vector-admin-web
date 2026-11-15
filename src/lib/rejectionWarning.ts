import {
  REJECTION_REASON_CODES,
  WARNING_LIFECYCLES,
  type CascadingDiagnosis,
  type EvidenceBasis,
  type RejectionReasonCode,
  type RejectionWarning,
  type RejectionWarningLifecycle,
} from '@/types/rejectionWarning';
import { tr } from '@/i18n/runtime';

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value);
const time = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\dT.*Z$/.test(value) && Number.isFinite(Date.parse(value));
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const reasonCode = (value: unknown): value is RejectionReasonCode =>
  REJECTION_REASON_CODES.includes(value as RejectionReasonCode);
const lifecycle = (value: unknown): value is RejectionWarningLifecycle =>
  WARNING_LIFECYCLES.includes(value as RejectionWarningLifecycle);
const BASES: EvidenceBasis[] = ['DRIVER_REPORTED', 'SYSTEM_VERIFIED', 'UNKNOWN'];
const basis = (value: unknown): value is EvidenceBasis => BASES.includes(value as EvidenceBasis);

export const REJECTION_REASON_LABELS: Record<RejectionReasonCode, string> = {
  UNSPECIFIED: tr('lib.rejection.reason.UNSPECIFIED'),
  PICKUP_ACCESS_DIFFICULT: tr('lib.rejection.reason.PICKUP_ACCESS_DIFFICULT'),
  PICKUP_TOO_FAR: tr('lib.rejection.reason.PICKUP_TOO_FAR'),
  DELIVERY_TOO_FAR: tr('lib.rejection.reason.DELIVERY_TOO_FAR'),
  INSUFFICIENT_ESCROW: tr('lib.rejection.reason.INSUFFICIENT_ESCROW'),
  SCHEDULE_CONFLICT: tr('lib.rejection.reason.SCHEDULE_CONFLICT'),
  VEHICLE_CARGO_MISMATCH: tr('lib.rejection.reason.VEHICLE_CARGO_MISMATCH'),
  OTHER: tr('lib.rejection.reason.OTHER'),
};
export const LIFECYCLE_LABELS: Record<RejectionWarningLifecycle, string> = {
  ACTIVE: tr('lib.rejection.state.ACTIVE'),
  RESOLVED: tr('lib.rejection.state.RESOLVED'),
  EXHAUSTED: tr('lib.rejection.state.EXHAUSTED'),
  SUPERSEDED: tr('lib.rejection.state.SUPERSEDED'),
  STALE: tr('lib.rejection.state.STALE'),
};
export const BASIS_LABELS: Record<EvidenceBasis, string> = {
  DRIVER_REPORTED: tr('lib.rejection.source.DRIVER_REPORTED'),
  SYSTEM_VERIFIED: tr('lib.rejection.source.SYSTEM_VERIFIED'),
  UNKNOWN: tr('lib.rejection.source.UNKNOWN'),
};
export const DIAGNOSIS_LABELS: Record<string, string> = {
  REJECTION_CAUSE_UNKNOWN: tr('lib.rejection.pattern.REJECTION_CAUSE_UNKNOWN'),
  MIXED_REPORTED_REASONS: tr('lib.rejection.pattern.MIXED_REPORTED_REASONS'),
  REPEATED_REPORTED_REASON: tr('lib.rejection.pattern.REPEATED_REPORTED_REASON'),
};
export const SUGGESTION_LABELS: Record<string, string> = {
  VERIFY_PICKUP_ACCESS: tr('lib.rejection.action.VERIFY_PICKUP_ACCESS'),
  REVIEW_PICKUP_DISTANCE: tr('lib.rejection.action.REVIEW_PICKUP_DISTANCE'),
  REVIEW_DELIVERY_DISTANCE: tr('lib.rejection.action.REVIEW_DELIVERY_DISTANCE'),
  REVIEW_ESCROW_REQUIREMENT: tr('lib.rejection.action.REVIEW_ESCROW_REQUIREMENT'),
  REVIEW_SCHEDULE: tr('lib.rejection.action.REVIEW_SCHEDULE'),
  VERIFY_VEHICLE_CARGO: tr('lib.rejection.action.VERIFY_VEHICLE_CARGO'),
  ASK_DRIVER_FOR_REASON: tr('lib.rejection.action.ASK_DRIVER_FOR_REASON'),
  MANUAL_DISPATCH_REVIEW: tr('lib.rejection.action.MANUAL_DISPATCH_REVIEW'),
};
export const FACT_LABELS: Record<string, string> = {
  ORDER_STATUS: tr('lib.rejection.evidence.ORDER_STATUS'),
  PAYMENT_STATUS: tr('lib.rejection.evidence.PAYMENT_STATUS'),
  SERVICE_TYPE: tr('lib.rejection.evidence.SERVICE_TYPE'),
  DECLARED_VALUE_TOTAL: tr('lib.rejection.evidence.DECLARED_VALUE_TOTAL'),
  WALLET_BALANCE: tr('lib.rejection.evidence.WALLET_BALANCE'),
  ESCROW_SUFFICIENCY: tr('lib.rejection.evidence.ESCROW_SUFFICIENCY'),
  CUSTOMER_RATING: tr('lib.rejection.evidence.CUSTOMER_RATING'),
  PICKUP_ACCESSIBILITY: tr('lib.rejection.evidence.PICKUP_ACCESSIBILITY'),
};

/** Untrusted API input: a malformed response is rejected as a whole, never half-shown. */
export function parseRejectionWarnings(input: unknown): RejectionWarning[] {
  if (!record(input) || !Array.isArray(input.data) || input.data.length > 50)
    throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
  return input.data.map((item: unknown) => {
    if (!record(item) || !uuid(item.warningId) || !uuid(item.sourceManifestId) || !uuid(item.parentOrderId))
      throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
    const units = item.shipmentUnitIds;
    const threshold = item.threshold;
    const current = item.current;
    const timeline = item.timeline;
    if (
      !Array.isArray(units) || !units.every(uuid) ||
      !time(item.createdAt) || !time(item.observedAt) ||
      !lifecycle(item.lifecycle) || typeof item.lifecycleVerified !== 'boolean' ||
      !record(threshold) || !count(threshold.rejectionCount) || !count(threshold.distinctDriverCount) ||
      !count(threshold.offerAttempt) || !count(threshold.maxRedispatchAttempts) ||
      !record(current) || !count(current.rejectionCount) || !count(current.distinctDriverCount) ||
      !count(current.timeoutCount) || !record(current.reportedReasons) ||
      !Array.isArray(timeline) || timeline.length > 101
    )
      throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
    const reportedReasons: Partial<Record<RejectionReasonCode, number>> = {};
    for (const [code, value] of Object.entries(current.reportedReasons)) {
      if (!reasonCode(code) || !count(value)) throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
      if (value > 0) reportedReasons[code] = value;
    }
    return {
      warningId: item.warningId,
      sourceManifestId: item.sourceManifestId,
      parentOrderId: item.parentOrderId,
      shipmentUnitIds: units,
      createdAt: item.createdAt,
      threshold: {
        rejectionCount: threshold.rejectionCount,
        distinctDriverCount: threshold.distinctDriverCount,
        offerAttempt: threshold.offerAttempt,
        maxRedispatchAttempts: threshold.maxRedispatchAttempts,
      },
      current: {
        rejectionCount: current.rejectionCount,
        distinctDriverCount: current.distinctDriverCount,
        timeoutCount: current.timeoutCount,
        reportedReasons,
      },
      timeline: timeline.map((entry: unknown) => {
        if (
          !record(entry) || !uuid(entry.outcomeId) || !uuid(entry.manifestId) || !time(entry.at) ||
          !['DRIVER_REJECTED', 'OFFER_TIMEOUT', 'ACCEPTED'].includes(String(entry.outcome)) ||
          (entry.reasonCode !== null && !reasonCode(entry.reasonCode)) ||
          (entry.reasonNote !== null && (typeof entry.reasonNote !== 'string' || entry.reasonNote.length > 500)) ||
          (entry.driverId !== null && !uuid(entry.driverId))
        )
          throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
        return {
          outcomeId: entry.outcomeId,
          outcome: entry.outcome as RejectionWarning['timeline'][number]['outcome'],
          reasonCode: entry.reasonCode as RejectionReasonCode | null,
          reasonNote: entry.reasonNote as string | null,
          driverId: entry.driverId as string | null,
          manifestId: entry.manifestId,
          at: entry.at,
        };
      }),
      lifecycle: item.lifecycle,
      lifecycleVerified: item.lifecycleVerified,
      observedAt: item.observedAt,
    };
  });
}

/** Only a completed deterministic advisory is shown; anything else is "no diagnosis yet". */
export function parseCascadingDiagnosis(input: unknown, warningId: string): CascadingDiagnosis {
  const data = record(input) ? input.data : null;
  if (!record(data) || !uuid(data.caseId) || data.caseKind !== 'CASCADING_REJECTION' || data.sourceWarningId !== warningId)
    throw new Error('AGENT_DIAGNOSIS_RESPONSE_INVALID');
  const runStatus = record(data.run) && typeof data.run.status === 'string' ? data.run.status : null;
  const rawSnapshot = record(data.decision) ? data.decision.snapshot : null;
  const snapshot = record(rawSnapshot) ? rawSnapshot : null;
  const advisory = snapshot && snapshot.kind === 'ADVISORY' && snapshot.reason === 'CASCADING_REJECTION_REVIEW'
    && snapshot.executionAuthority === false ? snapshot.cascadingRejection : null;
  if (!record(advisory)) return { caseId: data.caseId, runStatus, advisory: null };
  const diagnosis = Array.isArray(advisory.diagnoses) ? advisory.diagnoses[0] : null;
  const life = record(advisory.lifecycleAtCompletion) ? advisory.lifecycleAtCompletion.lifecycle : null;
  if (
    advisory.warningId !== warningId ||
    !record(diagnosis) || typeof diagnosis.code !== 'string' || !basis(diagnosis.basis) ||
    (diagnosis.reasonCode !== null && !reasonCode(diagnosis.reasonCode)) ||
    !Array.isArray(advisory.suggestions) || !Array.isArray(advisory.verifiedFacts) ||
    !Array.isArray(advisory.unknownFields) || (life !== null && !lifecycle(life)) ||
    !time(snapshot?.preparedAt)
  )
    throw new Error('AGENT_DIAGNOSIS_RESPONSE_INVALID');
  return {
    caseId: data.caseId,
    runStatus,
    advisory: {
      diagnosis: {
        code: diagnosis.code,
        basis: diagnosis.basis,
        reasonCode: diagnosis.reasonCode as RejectionReasonCode | null,
      },
      suggestions: advisory.suggestions.map((s: unknown) => {
        if (!record(s) || typeof s.code !== 'string' || !basis(s.basis))
          throw new Error('AGENT_DIAGNOSIS_RESPONSE_INVALID');
        return { code: s.code, basis: s.basis };
      }),
      verifiedFacts: advisory.verifiedFacts.map((f: unknown) => {
        if (!record(f) || typeof f.field !== 'string' || typeof f.value !== 'string')
          throw new Error('AGENT_DIAGNOSIS_RESPONSE_INVALID');
        return { field: f.field, value: f.value };
      }),
      unknownFields: advisory.unknownFields.filter((f: unknown): f is string => typeof f === 'string'),
      lifecycleAtCompletion: life as RejectionWarningLifecycle | null,
      preparedAt: snapshot!.preparedAt as string,
    },
  };
}

export const label = (labels: Record<string, string>, code: string) => labels[code] ?? code;
