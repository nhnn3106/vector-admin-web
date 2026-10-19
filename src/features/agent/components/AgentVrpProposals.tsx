import { AgentReasoning } from "./AgentReasoning";
import { AgentProposalApproval } from "./AgentProposalApproval";
import type { AgentVrpSimulation, AgentReasoningResult } from "@/types/agent";

export function AgentVrpProposals({
  simulation,
  reasoning,
  approval,
}: {
  simulation: AgentVrpSimulation;
  reasoning?: AgentReasoningResult;
  approval?: { decisionId: string; current: boolean };
}) {
  return (
    <section
      aria-label="Agent VRP proposals"
      className="mt-2 space-y-3 rounded-xl border border-border-strong bg-surface-paper p-3 text-xs text-slate-body"
    >
      <h3 className="font-bold text-slate-heading">
        Phương án VRP · Kết quả tư vấn đã lưu
      </h3>
      <p>Sự cố: đã hết lượt mời nhận chuyến (RETRY_EXHAUSTED).</p>
      <p>
        Snapshot:{" "}
        <time dateTime={simulation.snapshotAt}>{simulation.snapshotAt}</time>
      </p>
      {simulation.status !== "FEASIBLE" && (
        <p role="status">
          {simulation.status === "UNAVAILABLE"
            ? "Dịch vụ mô phỏng không khả dụng; chưa thể kết luận khả thi."
            : simulation.status === "INCOMPLETE"
              ? "Thiếu dữ liệu đáng tin cậy để mô phỏng."
              : "Không tìm được phương án hợp lệ trong các ứng viên đã kiểm tra."}
        </p>
      )}
      {simulation.reasonCodes.length > 0 && (
        <p className="break-words font-mono">
          {simulation.reasonCodes.join(" · ")}
        </p>
      )}
      <AgentReasoning reasoning={reasoning} simulation={simulation} />
      {simulation.proposals.map((p) => (
        <article
          key={p.proposalId}
          className="space-y-2 rounded-lg border border-border-strong p-3"
          aria-label="Advisory route proposal"
        >
          <p className="font-semibold">
            ADVISORY · Tài xế/xe thay thế đã qua kiểm tra
          </p>
          <dl className="space-y-1 break-all">
            <div>
              <dt>Tài xế</dt>
              <dd>{p.driverId}</dd>
            </div>
            <div>
              <dt>Xe</dt>
              <dd>{p.vehicleId}</dd>
            </div>
            <div>
              <dt>Đơn cha</dt>
              <dd>{p.parentOrderId}</dd>
            </div>
          </dl>
          <p>
            {p.distanceKm} km · Tổng thời gian dự kiến {p.estimatedMinutes} phút
          </p>
          <p>
            Quãng đường từ OSRM; thời gian do Routing ước tính, chưa có baseline
            để so sánh.
          </p>
          <p>
            Hết hạn snapshot: <time dateTime={p.expiresAt}>{p.expiresAt}</time>.
            Cần kiểm tra lại trạng thái trước khi phê duyệt.
          </p>
          <ol className="list-decimal space-y-1 pl-4">
            {p.stops.map((s) => (
              <li key={s.sequence} className="break-all">
                {s.type === "PICKUP" ? "Lấy kiện" : "Giao kiện"}{" "}
                {s.shipmentUnitId} ·{" "}
                {s.etaMin === null
                  ? "Chưa có ETA từng điểm"
                  : `ETA dự kiến ${s.etaMin} phút`}
              </li>
            ))}
          </ol>
          <details>
            <summary>Ràng buộc đã kiểm chứng</summary>
            <ul className="mt-2 list-disc pl-4">
              {p.verifiedConstraints.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </details>
          <p className="break-all font-mono">
            Evidence: {p.evidenceRefs.join(" · ")}
          </p>
          {approval && <AgentProposalApproval proposal={p} {...approval} />}
        </article>
      ))}
    </section>
  );
}
