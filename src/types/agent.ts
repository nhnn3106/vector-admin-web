/** Read-only operator projection. This does not grant decision/execution authority. */
export interface AgentAdvisorySnapshot {
  schemaVersion: 1;
  caseRef: string;
  kind: "ADVISORY";
  actionable: false;
  executionAuthority: false;
  persistent: false;
  requiresHumanApproval: true;
  liveInferenceGate: "BLOCKED_LIVE_INFERENCE";
  reason: string;
  evidenceRefs: string[];
  preparedAt: string;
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
    durable: true;
    storedAt: string;
    snapshot: AgentAdvisorySnapshot;
  } | null;
}
