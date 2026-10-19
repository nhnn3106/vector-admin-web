/** Read-only UI projection of offline-decision.schemas.ts; not an Agent API contract. */
export interface DispatcherAdvisory {
  caseRef: string;
  kind: "ADVISORY";
  actionable: false;
  executionAuthority: false;
  persistent: false;
  liveInferenceGate: "BLOCKED_LIVE_INFERENCE" | "OPERATOR_APPROVED";
  reason: string;
  evidenceRefs: readonly string[];
}

export interface DispatcherAdvisoryView {
  decision: DispatcherAdvisory;
  source?: { status: "REJECTED"; offerResolution: "RETRY_EXHAUSTED" };
  sourceManifestId?: string;
  storedAt?: string;
  reasonSummary: string;
  evidenceSummary: readonly string[];
}

// Synthetic display data only. Never merge into orders, manifests, or drag payloads.
export const DEMO_DISPATCHER_ADVISORY: DispatcherAdvisoryView = {
  decision: {
    caseRef: "case_DEMO001",
    kind: "ADVISORY",
    actionable: false,
    executionAuthority: false,
    persistent: false,
    liveInferenceGate: "BLOCKED_LIVE_INFERENCE",
    reason: "SIMULATION_MISSING",
    evidenceRefs: ["evidence_DEMOsource", "evidence_DEMOorder"],
  },
  source: { status: "REJECTED", offerResolution: "RETRY_EXHAUSTED" },
  reasonSummary: "Chưa có mô phỏng được kiểm chứng để đề xuất chuyến mới.",
  evidenceSummary: [
    "Nguồn giả lập: chuyến bị từ chối và đã hết lượt điều phối lại.",
    "Điều tra giả lập: đơn đủ điều kiện, thanh toán và reservation không bị chặn.",
    "Thiếu bằng chứng mô phỏng; chưa xác nhận xe, sức chứa hoặc tuyến khả thi.",
  ],
};
