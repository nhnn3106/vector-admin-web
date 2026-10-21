import { AgentReasoning } from "./AgentReasoning";
import { AgentProposalApproval } from "./AgentProposalApproval";
import type { AgentVrpSimulation, AgentReasoningResult } from "@/types/agent";
import { agentCheckLabels, agentDisplayTime, agentProposalLabels, type AgentDisplayContext } from "@/lib/agentPresentation";

export function AgentVrpProposals({
  simulation,
  reasoning,
  approval,
  context,
}: {
  simulation: AgentVrpSimulation;
  reasoning?: AgentReasoningResult;
  approval?: { decisionId: string; current: boolean };
  context?: AgentDisplayContext;
}) {
  const first = simulation.proposals[0];
  const sharedRoute = first && simulation.proposals.every((proposal) => proposal.parentOrderId === first.parentOrderId)
    ? agentProposalLabels(first, context) : null;
  return (
    <section
      aria-label="Agent VRP proposals"
      className="space-y-4 text-sm text-slate-body"
    >
      {simulation.status !== "FEASIBLE" && (
        <p role="status">
          {simulation.status === "UNAVAILABLE"
            ? "Chưa thể tính tuyến thay thế. Vui lòng thử lại sau."
            : simulation.status === "INCOMPLETE"
              ? "Chưa đủ thông tin để đề xuất tài xế."
              : "Không tìm được phương án hợp lệ trong các ứng viên đã kiểm tra."}
        </p>
      )}
      <AgentReasoning reasoning={reasoning} simulation={simulation} />
      {sharedRoute && <div className="space-y-1 border-l-2 border-border-strong pl-3 text-xs leading-5">
        <p><span className="font-medium text-slate-heading">Lấy: </span>{sharedRoute.pickup}</p>
        <p><span className="font-medium text-slate-heading">Giao: </span>{sharedRoute.delivery}</p>
      </div>}
      {simulation.proposals.map((p, index) => {
        const labels = agentProposalLabels(p, context);
        const recommended = reasoning?.status === 'SUCCEEDED'
          && reasoning.recommendation.recommendedOptionRef === `option_${p.proposalId.slice(0, 24)}`;
        return (
        <article
          key={p.proposalId}
          className="space-y-3 rounded-xl border border-border-strong bg-surface-paper p-4 sm:p-5"
          aria-label="Advisory route proposal"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs text-slate-muted">Phương án {index + 1}{recommended ? ' · Được gợi ý' : ''}</p>
              <h3 className="mt-1 font-semibold text-slate-heading">{labels.driver}</h3>
              <p className="mt-1 text-xs text-slate-body">{labels.vehicle} · {p.shipmentUnitIds.length} kiện</p>
            </div>
            <p className="text-right text-sm font-medium text-slate-heading">
              Khoảng {Math.ceil(p.estimatedMinutes)} phút
              <span className="mt-1 block text-xs font-normal text-slate-muted">{p.distanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km toàn tuyến</span>
            </p>
          </div>
          {!sharedRoute && <div className="space-y-1 border-l-2 border-border-strong pl-3 text-xs leading-5">
            <p><span className="font-medium text-slate-heading">Lấy: </span>{labels.pickup}</p>
            <p><span className="font-medium text-slate-heading">Giao: </span>{labels.delivery}</p>
          </div>}
          <details>
            <summary className="cursor-pointer text-xs text-primary-blue">Xem lộ trình · {p.stops.length} điểm dừng</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs">
              {p.stops.map((stop) => (
                <li key={stop.sequence}>
                  {stop.type === 'PICKUP' ? 'Lấy' : 'Giao'} {labels.unitLabel(stop.shipmentUnitId)}
                  {stop.etaMin === null ? ' · Chưa có giờ dự kiến' : ` · sau khoảng ${Math.ceil(stop.etaMin)} phút`}
                </li>
              ))}
            </ol>
          </details>
          <details className="text-xs text-slate-muted">
            <summary className="cursor-pointer">Điều kiện đã kiểm tra</summary>
            <p className="mt-2">Kiểm tra lúc {agentDisplayTime(p.snapshotAt)} · Có thể chọn đến {agentDisplayTime(p.expiresAt)}.</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              {agentCheckLabels(p.verifiedConstraints).map((label) => <li key={label}>{label}</li>)}
            </ul>
            <p className="mt-2">Thời gian dự kiến gồm di chuyển và xử lý hàng; chưa có số liệu so sánh với tuyến cũ.</p>
          </details>
          {approval && <AgentProposalApproval proposal={p} driverName={labels.driver} context={context} {...approval} />}
        </article>
        );
      })}
      {simulation.reasonCodes.length > 0 && <details className="text-xs text-slate-muted"><summary className="cursor-pointer">Các lưu ý khi tìm tài xế</summary><ul className="mt-2 list-disc space-y-1 pl-4">{agentCheckLabels(simulation.reasonCodes).map((label) => <li key={label}>{label}</li>)}</ul></details>}
    </section>
  );
}
