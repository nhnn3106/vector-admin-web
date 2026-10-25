/** GET /v1/dispatch/rejection-warnings (dispatcher-service, agent-cascading-rejection). */
export const REJECTION_REASON_CODES = [
  'UNSPECIFIED',
  'PICKUP_ACCESS_DIFFICULT',
  'PICKUP_TOO_FAR',
  'DELIVERY_TOO_FAR',
  'INSUFFICIENT_ESCROW',
  'SCHEDULE_CONFLICT',
  'VEHICLE_CARGO_MISMATCH',
  'OTHER',
] as const;
export type RejectionReasonCode = (typeof REJECTION_REASON_CODES)[number];

export const WARNING_LIFECYCLES = ['ACTIVE', 'RESOLVED', 'EXHAUSTED', 'SUPERSEDED', 'STALE'] as const;
export type RejectionWarningLifecycle = (typeof WARNING_LIFECYCLES)[number];

export type OfferOutcome = 'DRIVER_REJECTED' | 'OFFER_TIMEOUT' | 'ACCEPTED';

export interface RejectionWarningTimelineEntry {
  outcomeId: string;
  outcome: OfferOutcome;
  reasonCode: RejectionReasonCode | null;
  /** Driver free text: render as plain text only. */
  reasonNote: string | null;
  driverId: string | null;
  manifestId: string;
  at: string;
}

export interface RejectionWarning {
  warningId: string;
  sourceManifestId: string;
  parentOrderId: string;
  shipmentUnitIds: string[];
  createdAt: string;
  threshold: { rejectionCount: number; distinctDriverCount: number; offerAttempt: number; maxRedispatchAttempts: number };
  current: {
    rejectionCount: number;
    distinctDriverCount: number;
    timeoutCount: number;
    reportedReasons: Partial<Record<RejectionReasonCode, number>>;
  };
  timeline: RejectionWarningTimelineEntry[];
  lifecycle: RejectionWarningLifecycle;
  lifecycleVerified: boolean;
  observedAt: string;
}

export type EvidenceBasis = 'DRIVER_REPORTED' | 'SYSTEM_VERIFIED' | 'UNKNOWN';

/** Agent advisory read from GET /v1/agent/cases/by-episode/cascading-rejection:<warningId>. */
export interface CascadingDiagnosis {
  caseId: string;
  runStatus: string | null;
  advisory: {
    diagnosis: { code: string; basis: EvidenceBasis; reasonCode: RejectionReasonCode | null };
    suggestions: { code: string; basis: EvidenceBasis }[];
    verifiedFacts: { field: string; value: string }[];
    unknownFields: string[];
    lifecycleAtCompletion: RejectionWarningLifecycle | null;
    preparedAt: string;
  } | null;
}
