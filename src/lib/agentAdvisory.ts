import { parseAgentReasoning } from "./agentReasoning";
import { parseVrpSimulation } from "./agentVrpProposal";
import type { AgentCaseView } from "@/types/agent";
import type { DispatcherAdvisoryView } from "./dispatcher-advisory-demo";
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value);
const time = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d\d-\d\dT.*Z$/.test(value) &&
  Number.isFinite(Date.parse(value));
/** Untrusted API input is checked before presentation. Ignore unknown fields and
 * never coerce a proposal, authority-bearing payload or malformed response into advisory.
 */
export function parseAgentCases(input: unknown): AgentCaseView[] | null {
  if (!record(input) || !Array.isArray(input.data) || input.data.length > 10)
    return null;
  const cases: AgentCaseView[] = [];
  for (const item of input.data) {
    if (
      !record(item) ||
      !uuid(item.caseId) ||
      (item.sourceManifestId !== null && !uuid(item.sourceManifestId)) ||
      !["OPEN", "TOMBSTONED"].includes(String(item.state))
    )
      return null;
    let run: AgentCaseView["run"] = null;
    if (item.run !== null) {
      const r = item.run;
      if (
        !record(r) ||
        !uuid(r.runId) ||
        ![
          "QUEUED",
          "RUNNING",
          "RETRY_WAIT",
          "SUCCEEDED",
          "SKIPPED",
          "FAILED",
          "TIMED_OUT",
        ].includes(String(r.status)) ||
        !["NONE", "ADVISORY", "PROPOSAL"].includes(String(r.outcome)) ||
        !time(r.createdAt) ||
        (r.finishedAt !== null && !time(r.finishedAt))
      )
        return null;
      run = {
        runId: r.runId,
        status: String(r.status),
        outcome: String(r.outcome),
        createdAt: r.createdAt,
        finishedAt: r.finishedAt,
      };
    }
    let decision: AgentCaseView["decision"] = null;
    if (item.decision !== null) {
      const d = item.decision;
      if (
        !record(d) ||
        d.durable !== true ||
        !time(d.storedAt) ||
        !record(d.snapshot)
      )
        return null;
      const s = d.snapshot;
      if (
        run?.status !== "SUCCEEDED" ||
        run.outcome !== "ADVISORY" ||
        s.schemaVersion !== 1 ||
        s.kind !== "ADVISORY" ||
        s.actionable !== false ||
        s.executionAuthority !== false ||
        s.persistent !== false ||
        s.requiresHumanApproval !== true ||
        !["BLOCKED_LIVE_INFERENCE", "OPERATOR_APPROVED"].includes(
          String(s.liveInferenceGate),
        ) ||
        typeof s.caseRef !== "string" ||
        !/^case_[A-Za-z0-9]{1,64}$/.test(s.caseRef) ||
        typeof s.reason !== "string" ||
        !/^[A-Z][A-Z_]{0,79}$/.test(s.reason) ||
        !time(s.preparedAt) ||
        !Array.isArray(s.evidenceRefs) ||
        s.evidenceRefs.length > 8 ||
        s.evidenceRefs.some(
          (ref) =>
            typeof ref !== "string" ||
            !/^evidence_[A-Za-z0-9]{1,64}$/.test(ref),
        )
      )
        return null;
      const vrpSimulation =
        s.vrpSimulation === undefined
          ? undefined
          : parseVrpSimulation(s.vrpSimulation);
      if (
        vrpSimulation === null ||
        vrpSimulation?.proposals.some((p) =>
          p.evidenceRefs.some(
            (ref) => !(s.evidenceRefs as string[]).includes(ref),
          ),
        )
      )
        return null;
      const reasoning =
        s.reasoning === undefined
          ? undefined
          : parseAgentReasoning(
              s.reasoning,
              s.caseRef,
              s.evidenceRefs as string[],
              vrpSimulation ?? undefined,
              s.preparedAt,
            );
      if (
        reasoning === null ||
        (reasoning?.status === "SUCCEEDED" &&
          s.liveInferenceGate !== "OPERATOR_APPROVED")
      )
        return null;
      decision = {
        ...(typeof d.decisionId === "string" && uuid(d.decisionId) ? { decisionId: d.decisionId } : {}),
        durable: true,
        storedAt: d.storedAt,
        snapshot: {
          schemaVersion: 1,
          caseRef: s.caseRef,
          kind: "ADVISORY",
          actionable: false,
          executionAuthority: false,
          persistent: false,
          requiresHumanApproval: true,
          liveInferenceGate: s.liveInferenceGate as
            "BLOCKED_LIVE_INFERENCE" | "OPERATOR_APPROVED",
          reason: s.reason,
          evidenceRefs: s.evidenceRefs as string[],
          preparedAt: s.preparedAt,
          ...(vrpSimulation ? { vrpSimulation } : {}),
          ...(reasoning ? { reasoning } : {}),
        },
      };
    }
    cases.push({
      caseId: item.caseId,
      sourceManifestId: item.sourceManifestId,
      state: item.state as AgentCaseView["state"],
      run,
      decision,
    });
  }
  return cases;
}
export function agentAdvisoryView(
  item: AgentCaseView,
): DispatcherAdvisoryView | null {
  if (!item.decision) return null;
  return {
    decision: item.decision.snapshot,
    sourceManifestId: item.sourceManifestId ?? undefined,
    storedAt: item.decision.storedAt,
    reasonSummary: item.decision.snapshot.vrpSimulation
      ? "Kết quả mô phỏng chỉ đọc; phương án cần được Dispatcher xem xét và phê duyệt."
      : "Nhận định đã lưu để điều phối viên xem xét. Chưa có mô phỏng được kiểm chứng hoặc quyền thực thi.",
    evidenceSummary: [
      `${item.decision.snapshot.evidenceRefs.length} tham chiếu bằng chứng trong snapshot.`,
      "Cần phê duyệt của con người trước mọi thay đổi điều phối.",
    ],
  };
}
