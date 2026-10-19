import type { AgentReasoningResult, AgentVrpSimulation } from "@/types/agent";
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const time = (v: unknown): v is string =>
  typeof v === "string" && v.endsWith("Z") && Number.isFinite(Date.parse(v));
export function parseAgentReasoning(
  input: unknown,
  caseRef: string,
  evidenceRefs: string[],
  simulation: AgentVrpSimulation | undefined,
  preparedAt: string,
): AgentReasoningResult | null {
  if (
    !record(input) ||
    input.mode !== "LLM" ||
    !time(input.completedAt) ||
    Date.parse(input.completedAt) > Date.parse(preparedAt)
  )
    return null;
  if (input.status === "UNAVAILABLE")
    return typeof input.code === "string" &&
      /^[A-Z][A-Z_]{0,79}$/.test(input.code)
      ? {
          status: "UNAVAILABLE",
          mode: "LLM",
          completedAt: input.completedAt,
          code: input.code,
        }
      : null;
  const r = input.recommendation;
  if (
    input.status !== "SUCCEEDED" ||
    !simulation?.proposals.length ||
    !record(r) ||
    r.schemaVersion !== 1 ||
    r.caseRef !== caseRef ||
    r.executionAuthority !== false ||
    r.requiresHumanApproval !== true ||
    !Array.isArray(r.rankedOptionRefs) ||
    r.rankedOptionRefs.length !== simulation.proposals.length ||
    new Set(r.rankedOptionRefs).size !== r.rankedOptionRefs.length ||
    r.rankedOptionRefs.some(
      (ref) =>
        !simulation.proposals.some(
          (p) => `option_${p.proposalId.slice(0, 24)}` === ref,
        ),
    ) ||
    (r.recommendedOptionRef !== null &&
      r.recommendedOptionRef !== r.rankedOptionRefs[0]) ||
    !Array.isArray(r.evidenceRefs) ||
    !r.evidenceRefs.length ||
    r.evidenceRefs.length > 8 ||
    new Set(r.evidenceRefs).size !== r.evidenceRefs.length ||
    r.evidenceRefs.some((ref) => !evidenceRefs.includes(String(ref))) ||
    !Array.isArray(r.reasonCodes) ||
    !r.reasonCodes.length ||
    r.reasonCodes.length > 4 ||
    r.reasonCodes.some(
      (code) =>
        ![
          "LOWER_ESTIMATED_TIME",
          "SHORTER_DISTANCE",
          "VERIFIED_CONSTRAINTS",
          "NO_PREFERENCE",
        ].includes(String(code)),
    ) ||
    typeof r.explanation !== "string" ||
    !r.explanation.length ||
    r.explanation.length > 1500 ||
    /[\d<>]|https?:|ignore\s+(?:previous|system)|system\s*prompt|execute|api\s*key/i.test(
      r.explanation,
    ) ||
    simulation.proposals.some(
      (p) => Date.parse(p.expiresAt) <= Date.parse(preparedAt),
    )
  )
    return null;
  return {
    status: "SUCCEEDED",
    mode: "LLM",
    completedAt: input.completedAt,
    recommendation: {
      schemaVersion: 1,
      caseRef,
      recommendedOptionRef: r.recommendedOptionRef as string | null,
      rankedOptionRefs: r.rankedOptionRefs as string[],
      reasonCodes: r.reasonCodes as string[],
      explanation: r.explanation,
      evidenceRefs: r.evidenceRefs as string[],
      requiresHumanApproval: true,
      executionAuthority: false,
    },
  };
}
