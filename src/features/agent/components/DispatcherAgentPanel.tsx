"use client";
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import { AgentVrpProposals } from "./AgentVrpProposals";
import { useDispatcherAgent } from "@/hooks/useDispatcherAgent";
import { agentAdvisoryView } from "@/lib/agentAdvisory";
import type { AgentCaseView } from "@/types/agent";
import { agentCaseLabel, agentCheckLabels, agentDisplayTime, type AgentDisplayContext } from '@/lib/agentPresentation';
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
  context,
  onReview,
}: {
  cases: AgentCaseView[] | null;
  loading: boolean;
  unavailable: boolean;
  code: string;
  approvalEnabled?: boolean;
  context?: AgentDisplayContext;
  onReview?: (caseId: string) => void;
}) => {
  if (loading)
    return (
      <section
        aria-label="Dispatcher Agent"
        aria-busy="true"
        className="rounded-xl border border-border-strong bg-surface-paper p-4"
      >
        <p className="text-xs text-slate-body">Đang tìm phương án thay thế…</p>
        <div className="mt-3 h-12 animate-pulse rounded-lg bg-border-strong motion-reduce:animate-none" />
      </section>
    );
  if (unavailable)
    return (
      <section
        aria-label="Dispatcher Agent unavailable"
        role="status"
        className="rounded-xl border border-border-strong bg-surface-paper p-4 text-xs text-slate-body"
      >
        <p>
          {code === "AGENT_DISABLED"
            ? "Tính năng đề xuất chưa được bật."
            : code === "AGENT_FORBIDDEN"
              ? "Bạn không có quyền xem đề xuất điều phối."
              : "Chưa tải được đề xuất. Vui lòng thử lại sau."}
        </p>
      </section>
    );
  if (!cases?.length)
    return (
      <section
        aria-label="Dispatcher Agent empty"
        className="rounded-xl border border-border-strong bg-surface-paper p-4 text-xs text-slate-body"
      >
        <p>Chưa có chuyến cần tìm tài xế thay thế.</p>
      </section>
    );
  if (onReview) {
    const latest = cases[0];
    const proposals = latest.decision?.snapshot.vrpSimulation?.proposals.length ?? 0;
    return (
      <section aria-label="Dispatcher Agent results" data-agent-case-results className="space-y-3 rounded-xl border border-border-strong bg-surface-paper p-4">
        <p className="text-sm font-semibold text-slate-heading">{agentCaseLabel(latest, context)}</p>
        <p className="text-xs text-slate-body">{latest.decision ? proposals ? `Đã phân tích ${proposals} phương án thay thế.` : 'Chưa tìm được phương án phù hợp.' : 'Đang kiểm tra tài xế và tuyến đường.'}</p>
        <button onClick={() => onReview(latest.caseId)} className="rounded-lg bg-primary-blue px-3 py-2 text-xs font-semibold text-white transition-colors hover:opacity-90">Xem đề xuất</button>
        {cases.length > 1 && <p className="text-xs text-slate-muted">{cases.length} kết quả gần đây</p>}
      </section>
    );
  }
  return (
    <section
      aria-label="Dispatcher Agent results"
      data-agent-case-results
      className="space-y-4"
    >
      {cases.map((item) => {
        const advisory = agentAdvisoryView(item);
        return advisory ? (
          <div key={item.caseId}>
            <p className="mb-4 text-sm text-slate-body">Chuyến đã hết lượt mời nhận. Bạn có thể xem tài xế thay thế dưới đây.</p>
            {!item.decision?.snapshot.vrpSimulation && <p className="text-sm text-slate-muted">Chưa đủ thông tin để đề xuất tuyến thay thế.</p>}
            {item.decision?.snapshot.vrpSimulation && (
              <AgentVrpProposals
                simulation={item.decision.snapshot.vrpSimulation}
                reasoning={item.decision.snapshot.reasoning}
                context={context}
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
            <details className="mt-4 border-t border-border-strong pt-3 text-xs text-slate-muted">
              <summary className="cursor-pointer">Vì sao có đề xuất này?</summary>
              <div className="mt-2 space-y-1">
                <p>Chuyến trước đã hết lượt mời nhận nên hệ thống tìm tài xế thay thế.</p>
                <p>Chuyến trước: {context?.manifests?.find((manifest) => manifest.id === item.sourceManifestId)?.manifestCode ?? 'Chưa tải được mã chuyến'}</p>
                <p>{agentCheckLabels([item.decision!.snapshot.reason])[0]}</p>
                <p>Đã lưu kết quả lúc {agentDisplayTime(item.decision!.storedAt)}.</p>
                <p>Đây là đề xuất tham khảo. Chỉ gửi lời mời khi điều phối viên xác nhận.</p>
              </div>
            </details>
          </div>
        ) : (
          <div
            key={item.caseId}
            role="status"
            className="rounded-xl border border-border-strong bg-surface-paper p-3 text-xs text-slate-body"
          >
            <p className="font-semibold text-slate-heading">{agentCaseLabel(item, context)}</p>
            <p className="mt-2">{['FAILED', 'CANCELED'].includes(item.run?.status ?? '') ? 'Chưa thể phân tích chuyến này. Vui lòng kiểm tra lại sau.' : 'Đang kiểm tra tài xế và tuyến đường.'}</p>
          </div>
        );
      })}
    </section>
  );
};
function AgentReviewDialog({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  if (typeof document === 'undefined') return null;
  const close = () => { dialog.current?.close(); onClose(); };
  return createPortal(
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); close(); }} className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-border-strong bg-surface-paper p-0 text-slate-heading shadow-xl backdrop:bg-slate-950/40 backdrop:backdrop-blur-sm">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border-strong bg-surface-paper px-5 py-4">
        <h2 id={titleId} className="font-semibold">Chọn tài xế thay thế</h2>
        <button aria-label="Đóng đề xuất" onClick={close} className="rounded-lg p-2 text-slate-muted hover:bg-border-strong"><X size={20} /></button>
      </div>
      <div className="space-y-4 p-5 sm:p-6">{children}</div>
    </dialog>, document.body,
  );
}

export const DispatcherAgentPanel = ({ context }: { context?: AgentDisplayContext }) => {
  const result = useDispatcherAgent();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = result.cases?.find((item) => item.caseId === selectedId);
  return (
    <section id="dispatcher-agent" aria-label="Dispatcher Agent panel" className="scroll-mt-4 space-y-2">
      <h2 className="text-sm font-bold text-slate-heading">Đề xuất điều phối</h2>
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
        context={context}
        onReview={setSelectedId}
      />
      {selectedId && <AgentReviewDialog onClose={() => setSelectedId(null)}>
        {selected ? <>
          <label className="block text-xs text-slate-muted">Chuyến cần xem
            <select aria-label="Chọn kết quả điều phối" value={selected.caseId} onChange={(event) => setSelectedId(event.target.value)} className="mt-1 w-full rounded-lg border border-border-strong bg-surface-paper p-2 text-sm text-slate-heading">
              {result.cases?.map((item) => <option key={item.caseId} value={item.caseId}>{agentCaseLabel(item, context)} · {agentDisplayTime(item.decision?.storedAt ?? item.run?.createdAt ?? '')}</option>)}
            </select>
          </label>
          <DispatcherAgentResults cases={[selected]} loading={result.loading} unavailable={result.unavailable} code={result.code} approvalEnabled={!result.mockScenario} context={context} />
        </> : <p role="status">Kết quả này không còn trong danh sách. Vui lòng mở lại đề xuất mới nhất.</p>}
      </AgentReviewDialog>}
    </section>
  );
};
