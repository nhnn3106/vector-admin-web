import { AgentReasoning } from "./AgentReasoning";
import { AgentProposalApproval } from "./AgentProposalApproval";
import type { AgentVrpSimulation, AgentReasoningResult } from "@/types/agent";
import { agentCheckLabels, agentDisplayTime, agentProposalLabels, type AgentDisplayContext } from "@/lib/agentPresentation";
import { tr } from '@/i18n/runtime';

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
            ? tr('agent.vrp.routingFailed')
            : simulation.status === "INCOMPLETE"
              ? tr('agent.vrp.insufficient')
              : tr('agent.vrp.noValid')}
        </p>
      )}
      <AgentReasoning reasoning={reasoning} simulation={simulation} />
      {sharedRoute && <div className="space-y-1 border-l-2 border-border-strong pl-3 text-xs leading-5">
        <p><span className="font-medium text-slate-heading">{tr('agent.vrp.pickupLabel')}</span>{sharedRoute.pickup}</p>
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
              <p className="text-xs text-slate-muted">{tr('agent.vrp.optionN', { n: index + 1 })}{recommended ? tr('agent.vrp.recommended') : ''}</p>
              <h3 className="mt-1 font-semibold text-slate-heading">{labels.driver}</h3>
              <p className="mt-1 text-xs text-slate-body">{labels.vehicle} · {tr('agent.vrp.parcels', { count: p.shipmentUnitIds.length })}</p>
            </div>
            <p className="text-right text-sm font-medium text-slate-heading">
              {tr('agent.vrp.minutes', { minutes: Math.ceil(p.estimatedMinutes) })}
              <span className="mt-1 block text-xs font-normal text-slate-muted">{tr('agent.vrp.kmTotal', { km: p.distanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) })}</span>
            </p>
          </div>
          {!sharedRoute && <div className="space-y-1 border-l-2 border-border-strong pl-3 text-xs leading-5">
            <p><span className="font-medium text-slate-heading">{tr('agent.vrp.pickupLabel')}</span>{labels.pickup}</p>
            <p><span className="font-medium text-slate-heading">Giao: </span>{labels.delivery}</p>
          </div>}
          <details>
            <summary className="cursor-pointer text-xs text-primary-blue">{tr('agent.vrp.viewRoute', { count: p.stops.length })}</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs">
              {p.stops.map((stop) => (
                <li key={stop.sequence}>
                  {stop.type === 'PICKUP' ? tr('agent.vrp.pickup') : tr('agent.vrp.deliver')} {labels.unitLabel(stop.shipmentUnitId)}
                  {stop.etaMin === null ? tr('agent.vrp.noEta') : tr('agent.vrp.etaAfter', { minutes: Math.ceil(stop.etaMin) })}
                </li>
              ))}
            </ol>
          </details>
          <details className="text-xs text-slate-muted">
            <summary className="cursor-pointer">{tr('agent.vrp.checks')}</summary>
            <p className="mt-2">{tr('agent.vrp.checkedAt', { checked: agentDisplayTime(p.snapshotAt), expires: agentDisplayTime(p.expiresAt) })}</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              {agentCheckLabels(p.verifiedConstraints).map((label) => <li key={label}>{label}</li>)}
            </ul>
            <p className="mt-2">{tr('agent.vrp.estimateNote')}</p>
          </details>
          {approval && <AgentProposalApproval proposal={p} driverName={labels.driver} context={context} {...approval} />}
        </article>
        );
      })}
      {simulation.reasonCodes.length > 0 && <details className="text-xs text-slate-muted"><summary className="cursor-pointer">{tr('agent.vrp.notes')}</summary><ul className="mt-2 list-disc space-y-1 pl-4">{agentCheckLabels(simulation.reasonCodes).map((label) => <li key={label}>{label}</li>)}</ul></details>}
    </section>
  );
}
