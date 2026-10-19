/** Read-only operator projection. This does not grant decision/execution authority. */
export interface AgentAdvisorySnapshot {
  schemaVersion: 1;
  caseRef: string;
  kind: "ADVISORY";
  actionable: false;
  executionAuthority: false;
  persistent: false;
  requiresHumanApproval: true;
  liveInferenceGate: "BLOCKED_LIVE_INFERENCE" | "OPERATOR_APPROVED";
  reason: string;
  evidenceRefs: string[];
  preparedAt: string;
  vrpSimulation?: AgentVrpSimulation;
  reasoning?: AgentReasoningResult;
}
export interface AgentCaseView {
  caseId: string;
  sourceManifestId: string | null;
  state: "OPEN" | "TOMBSTONED";
  run: {
    runId: string;
    status: string;
    outcome: string;
    createdAt: string;
    finishedAt: string | null;
  } | null;
  decision: {
    decisionId?: string;
    durable: true;
    storedAt: string;
    snapshot: AgentAdvisorySnapshot;
  } | null;
}

export interface AgentVrpProposal {
  proposalId: string;
  status: "ADVISORY";
  executionAuthority: false;
  driverId: string;
  vehicleId: string;
  parentOrderId: string;
  shipmentUnitIds: string[];
  snapshotAt: string;
  expiresAt: string;
  reason: string;
  evidenceRefs: string[];
  verifiedConstraints: string[];
  distanceKm: number;
  estimatedMinutes: number;
  metricSource: "ROUTING_OSRM_DISTANCE_SPEED_PLUS_HANDLING_ESTIMATE";
  baseline: null;
  stops: {
    sequence: number;
    shipmentUnitId: string;
    type: "PICKUP" | "DELIVERY";
    etaMin: number | null;
  }[];
}
export interface AgentVrpSimulation {
  status: "FEASIBLE" | "NO_FEASIBLE_PLAN" | "UNAVAILABLE" | "INCOMPLETE";
  snapshotAt: string;
  inputFingerprint: string;
  reasonCodes: string[];
  proposals: AgentVrpProposal[];
}

export interface DispatchReasoningRecommendation {
  schemaVersion: 1;
  caseRef: string;
  recommendedOptionRef: string | null;
  rankedOptionRefs: string[];
  reasonCodes: string[];
  explanation: string;
  evidenceRefs: string[];
  requiresHumanApproval: true;
  executionAuthority: false;
}
export type AgentReasoningResult =
  | {
      status: "SUCCEEDED";
      mode: "LLM";
      completedAt: string;
      recommendation: DispatchReasoningRecommendation;
    }
  | { status: "UNAVAILABLE"; mode: "LLM"; completedAt: string; code: string };
