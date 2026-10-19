import type { AgentReasoningResult, AgentVrpSimulation } from "@/types/agent";
export function AgentReasoning({
  reasoning,
  simulation,
}: {
  reasoning?: AgentReasoningResult;
  simulation: AgentVrpSimulation;
}) {
  if (!reasoning)
    return <p role="status">LLM reasoning chưa được bật cho snapshot này.</p>;
  if (reasoning.status === "UNAVAILABLE")
    return (
      <div role="status" className="rounded-lg border border-border-strong p-2">
        <p>LLM reasoning không khả dụng. Các phương án VRP được giữ nguyên.</p>
        <p className="font-mono">{reasoning.code}</p>
      </div>
    );
  const recommendation = reasoning.recommendation;
  const label = (ref: string) =>
    `Phương án ${simulation.proposals.findIndex((p) => `option_${p.proposalId.slice(0, 24)}` === ref) + 1}`;
  return (
    <section
      aria-label="LLM reasoning recommendation"
      className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3"
    >
      <h4 className="font-semibold">LLM reasoning thành công · Chờ xem xét</h4>
      <p>
        Khuyến nghị:{" "}
        {recommendation.recommendedOptionRef
          ? label(recommendation.recommendedOptionRef)
          : "Chưa chọn phương án ưu tiên"}
      </p>
      <p>{recommendation.explanation}</p>
      <ol className="list-decimal pl-4">
        {recommendation.rankedOptionRefs.map((ref) => (
          <li key={ref}>{label(ref)}</li>
        ))}
      </ol>
      <p className="font-mono break-all">
        {recommendation.reasonCodes.join(" · ")}
      </p>
      <p className="font-mono break-all">
        Evidence: {recommendation.evidenceRefs.join(" · ")}
      </p>
      <p>
        Lý giải từ LLM chỉ hỗ trợ xem xét; metrics và ràng buộc do backend kiểm
        chứng. Cần kiểm tra lại trạng thái và phê duyệt trước khi thực thi.
      </p>
    </section>
  );
}
