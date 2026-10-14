"use client";
import { useDispatcherAgent } from "@/hooks/useDispatcherAgent";
import { agentAdvisoryView } from "@/lib/agentAdvisory";
import type { AgentCaseView } from "@/types/agent";
import { DispatcherAdvisoryCard } from "@/components/ui/DispatcherAdvisoryCard";

/** No mutation callbacks, drag payloads or fixture fallback on this surface. */
export const DispatcherAgentResults = ({
  cases,
  loading,
  unavailable,
  code,
}: {
  cases: AgentCaseView[] | null;
  loading: boolean;
  unavailable: boolean;
  code: string;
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
      className="h-80 overflow-y-auto space-y-3"
    >
      {cases.map((item) => {
        const advisory = agentAdvisoryView(item);
        return advisory ? (
          <DispatcherAdvisoryCard
            key={item.caseId}
            advisory={advisory}
            mode="STORED"
          />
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
export const DispatcherAgentPanel = () => (
  <DispatcherAgentResults {...useDispatcherAgent()} />
);
