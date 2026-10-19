"use client";
import { AgentVrpProposals } from "./AgentVrpProposals";
import { useDispatcherAgent } from "@/hooks/useDispatcherAgent";
import { agentAdvisoryView } from "@/lib/agentAdvisory";
import type { AgentCaseView } from "@/types/agent";
import { DispatcherAdvisoryCard } from "@/components/ui/DispatcherAdvisoryCard";
import {
  AGENT_UI_MOCK_SCENARIOS,
  selectAgentUiMockScenario,
} from "@/lib/agentUiMock";

/** Approval actions are available only on real persisted references, never UI MOCK. */
export const DispatcherAgentResults = ({
  cases,
  loading,
  unavailable,
  code,
  approvalEnabled = false,
}: {
  cases: AgentCaseView[] | null;
  loading: boolean;
  unavailable: boolean;
  code: string;
  approvalEnabled?: boolean;
}) => {
  if (loading)
    return (
      <section
        aria-label="Dispatcher Agent"
        aria-busy="true"
        className="h-80 overflow-y-auto rounded-xl border border-border-strong bg-surface-paper p-3"
      >
        <p className="text-xs text-slate-body">Đang tải nhận định Agent…</p>
        <div className="mt-3 h-24 animate-pulse rounded-lg bg-border-strong motion-reduce:animate-none" />
      </section>
    );
  if (unavailable)
    return (
      <section
        aria-label="Dispatcher Agent unavailable"
        role="status"
        className="h-80 overflow-y-auto rounded-xl border border-border-strong bg-surface-paper p-3 text-xs text-slate-body"
      >
        <h2 className="font-bold text-slate-heading">Dispatcher Agent</h2>
        <p className="mt-3">
          {code === "AGENT_DISABLED"
            ? "Agent đang tắt. Chưa có kết quả runtime để hiển thị."
            : code === "AGENT_FORBIDDEN"
              ? "Cần tài khoản SUPER_ADMIN hoặc DISPATCHER để đọc kết quả Agent."
              : "Kết quả Agent tạm thời không khả dụng."}
        </p>
      </section>
    );
  if (!cases?.length)
    return (
      <section
        aria-label="Dispatcher Agent empty"
        className="h-80 overflow-y-auto rounded-xl border border-border-strong bg-surface-paper p-3 text-xs text-slate-body"
      >
        <h2 className="font-bold text-slate-heading">Dispatcher Agent</h2>
        <p className="mt-3">
          Chưa có case RETRY_EXHAUSTED được Agent tiếp nhận.
        </p>
      </section>
    );
  return (
    <section
      aria-label="Dispatcher Agent results"
      data-agent-case-results
      className="h-80 overflow-y-auto space-y-3"
    >
      {cases.map((item) => {
        const advisory = agentAdvisoryView(item);
        return advisory ? (
          <div key={item.caseId}>
            <p className="mb-1 break-all text-xs text-slate-body">Case REDISPATCH_EXHAUSTED · {item.caseId} · Run {item.run?.status}</p>
            <DispatcherAdvisoryCard advisory={advisory} mode="STORED" />
            {item.decision?.snapshot.vrpSimulation && (
              <AgentVrpProposals
                simulation={item.decision.snapshot.vrpSimulation}
                reasoning={item.decision.snapshot.reasoning}
                approval={
                  approvalEnabled && item.decision.decisionId
                    ? {
                        decisionId: item.decision.decisionId,
                        current: item.state === "OPEN",
                      }
                    : undefined
                }
              />
            )}
          </div>
        ) : (
          <div
            key={item.caseId}
            role="status"
            className="rounded-xl border border-border-strong bg-surface-paper p-3 text-xs text-slate-body"
          >
            <h2 className="font-bold text-slate-heading">Dispatcher Agent</h2>
            <p className="mt-2 font-mono break-all">
              {item.sourceManifestId ?? item.caseId}
            </p>
            <p className="mt-2">
              Run: {item.run?.status ?? "PENDING"} · Chưa có advisory đã lưu.
            </p>
          </div>
        );
      })}
    </section>
  );
};
export const DispatcherAgentPanel = () => {
  const result = useDispatcherAgent();
  return (
    <section id="dispatcher-agent" aria-label="Dispatcher Agent panel" className="scroll-mt-4 space-y-2">
      <h2 className="text-sm font-bold text-slate-heading">Dispatcher Agent · Human Approval</h2>
      <p className="text-xs text-slate-body">Cuộn trong khung bên dưới để xem phương án VRP và phê duyệt/từ chối.</p>
      {process.env.NODE_ENV === "development" &&
        process.env.NEXT_PUBLIC_AGENT_E2E_REALM === "agent-e2e" && (
          <p
            role="note"
            className="mb-2 rounded border border-primary-blue bg-surface-paper p-2 text-xs font-bold"
          >
            LOCAL E2E · Dữ liệu synthetic backend thật · Approval tạo OFFERED,
            không tự nhận chuyến.
          </p>
        )}
      {result.mockScenario && (
        <div
          role="note"
          className="mb-2 space-y-2 rounded-lg border border-primary-blue bg-surface-paper p-3 text-sm text-slate-heading"
        >
          <p className="font-bold">
            UI MOCK · Synthetic display only — no Agent execution
          </p>
          <label className="flex flex-wrap items-center gap-2">
            Scenario
            <select
              aria-label="Agent UI mock scenario"
              value={result.mockScenario}
              onChange={(event) =>
                selectAgentUiMockScenario(event.target.value)
              }
              className="rounded border border-border-strong bg-surface-paper p-2"
            >
              {AGENT_UI_MOCK_SCENARIOS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs">
            Case: REDISPATCH_EXHAUSTED · Human Approval required. Dispatch,
            assignment and payment writes are disabled. Backend E2E not tested.
          </p>
          {result.mockScenario === "invalid" && (
            <p role="status">Invalid payload rejected by parseAgentCases.</p>
          )}
        </div>
      )}
      <DispatcherAgentResults
        {...result}
        approvalEnabled={!result.mockScenario}
      />
    </section>
  );
};
