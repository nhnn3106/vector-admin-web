import type { AgentReasoningResult, AgentVrpSimulation } from "@/types/agent";
import { agentCheckLabels } from '@/lib/agentPresentation';
import { tr } from '@/i18n/runtime';
export function AgentReasoning({
  reasoning,
  simulation,
}: {
  reasoning?: AgentReasoningResult;
  simulation: AgentVrpSimulation;
}) {
  if (!reasoning) return null;
  if (reasoning.status === "UNAVAILABLE")
    return (
      <div role="status" className="rounded-lg border border-border-strong p-2">
        <p>{tr('agent.reasoning.none')}</p>
        <p className="mt-1 text-xs text-slate-muted">{agentCheckLabels([reasoning.code])[0]}</p>
      </div>
    );
  const recommendation = reasoning.recommendation;
  const label = (ref: string) =>
    tr('agent.reasoning.option', { n: simulation.proposals.findIndex((p) => `option_${p.proposalId.slice(0, 24)}` === ref) + 1 });
  return (
    <section
      aria-label="LLM reasoning recommendation"
      className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3"
    >
      <h4 className="font-semibold">{tr('agent.reasoning.title')}</h4>
      <p>
        {tr('agent.reasoning.recommendation')}{" "}
        {recommendation.recommendedOptionRef
          ? label(recommendation.recommendedOptionRef)
          : tr('agent.reasoning.noPreference')}
      </p>
      <p>{recommendation.explanation}</p>
      <details className="text-xs text-slate-muted">
        <summary className="cursor-pointer">{tr('agent.reasoning.viewAnalysis')}</summary>
        <ol className="mt-2 list-decimal pl-4">
          {recommendation.rankedOptionRefs.map((ref) => <li key={ref}>{label(ref)}</li>)}
        </ol>
        <ul className="mt-2 list-disc space-y-1 pl-4">{agentCheckLabels(recommendation.reasonCodes).map((label) => <li key={label}>{label}</li>)}</ul>
      </details>
    </section>
  );
}
