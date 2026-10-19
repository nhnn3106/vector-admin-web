import { parseAgentCases } from "./agentAdvisory";

export const AGENT_UI_MOCK_SCENARIOS = [
  ["advisory", "Advisory"],
  ["processing", "Processing"],
  ["empty", "Empty"],
  ["unavailable", "Unavailable"],
  ["disabled", "Disabled"],
  ["forbidden", "Forbidden"],
  ["invalid", "Invalid payload"],
] as const;

export function agentUiMockScenario(
  environment: string | undefined,
  href: string,
) {
  if (environment !== "development") return null;
  const url = new URL(href);
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) return null;
  const scenario = url.searchParams.get("agentUiMock");
  return scenario &&
    AGENT_UI_MOCK_SCENARIOS.some(([value]) => value === scenario)
    ? scenario
    : null;
}

export function selectAgentUiMockScenario(scenario: string) {
  if (
    typeof window === "undefined" ||
    !agentUiMockScenario(process.env.NODE_ENV, window.location.href)
  )
    return;
  const url = new URL(window.location.href);
  url.searchParams.set("agentUiMock", scenario);
  if (!agentUiMockScenario(process.env.NODE_ENV, url.href)) return;
  window.history.replaceState(window.history.state, "", url.href);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Frontend-only read-only boundary while the explicit local mock is active. */
export function agentUiMockBlocksWrite(method: string) {
  return (
    typeof window !== "undefined" &&
    !!agentUiMockScenario(process.env.NODE_ENV, window.location.href) &&
    !["GET", "HEAD"].includes(method.toUpperCase())
  );
}

/** Composes the existing panel, VRP and reasoning test fixtures. No execution occurs. */
export function agentUiMockResponse(scenario: string) {
  const id = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const now = "2026-10-14T00:00:01.000Z";
  const option = `option_${"b".repeat(24)}`;
  const item = {
    caseId: id(1),
    sourceManifestId: id(1),
    state: "OPEN",
    run: {
      runId: id(1),
      status: "SUCCEEDED",
      outcome: "ADVISORY",
      createdAt: now,
      finishedAt: now,
    },
    decision: {
      durable: true,
      storedAt: now,
      snapshot: {
        schemaVersion: 1,
        caseRef: "case_test",
        kind: "ADVISORY",
        actionable: false,
        executionAuthority: false,
        persistent: false,
        requiresHumanApproval: true,
        liveInferenceGate: "OPERATOR_APPROVED",
        reason: "ELIGIBLE_ALTERNATIVE_AFTER_RETRY_EXHAUSTED",
        evidenceRefs: ["evidence_sim"],
        preparedAt: now,
        vrpSimulation: {
          status: "FEASIBLE",
          snapshotAt: now,
          inputFingerprint: "a".repeat(64),
          reasonCodes: [],
          proposals: [
            {
              proposalId: "b".repeat(64),
              status: "ADVISORY",
              executionAuthority: false,
              driverId: id(1),
              vehicleId: id(2),
              parentOrderId: id(3),
              shipmentUnitIds: [id(4)],
              snapshotAt: now,
              expiresAt: "2026-10-14T00:02:01.000Z",
              reason: "ELIGIBLE_ALTERNATIVE_AFTER_RETRY_EXHAUSTED",
              evidenceRefs: ["evidence_sim"],
              verifiedConstraints: [
                "SOURCE_EXHAUSTED",
                "ORDER_ELIGIBLE",
                "UNIT_COVERAGE",
                "RESERVATION_CLEAR",
                "FLEET_ELIGIBLE",
                "PAIRING_VALID",
                "LOCATION_FRESH",
                "CAPACITY_FIT",
                "PARCEL_DIMENSIONS",
                "PACKING_FIT",
                "PICKUP_DELIVERY_PRECEDENCE",
                "TIME_WINDOWS",
              ],
              distanceKm: 12,
              estimatedMinutes: 40,
              metricSource:
                "ROUTING_OSRM_DISTANCE_SPEED_PLUS_HANDLING_ESTIMATE",
              baseline: null,
              stops: [
                {
                  sequence: 1,
                  shipmentUnitId: id(4),
                  type: "PICKUP",
                  etaMin: 0,
                },
                {
                  sequence: 2,
                  shipmentUnitId: id(4),
                  type: "DELIVERY",
                  etaMin: 30,
                },
              ],
            },
          ],
        },
        reasoning: {
          status: "SUCCEEDED",
          mode: "LLM",
          completedAt: now,
          recommendation: {
            schemaVersion: 1,
            caseRef: "case_test",
            recommendedOptionRef: option,
            rankedOptionRefs: [option],
            reasonCodes: ["VERIFIED_CONSTRAINTS"],
            explanation: "This alternative respects the verified constraints.",
            evidenceRefs: ["evidence_sim"],
            requiresHumanApproval: true,
            executionAuthority: false,
          },
        },
      },
    },
  };
  if (scenario === "empty") return { data: [] };
  if (scenario === "processing")
    return {
      data: [
        {
          ...item,
          run: {
            ...item.run,
            status: "RUNNING",
            outcome: "NONE",
            finishedAt: null,
          },
          decision: null,
        },
      ],
    };
  if (scenario === "invalid") item.decision.snapshot.executionAuthority = true;
  return { data: [item] };
}

export function agentUiMockResult(scenario: string) {
  const cases = parseAgentCases(agentUiMockResponse(scenario));
  const error = ["disabled", "forbidden", "unavailable"].includes(scenario);
  return {
    cases: error ? null : cases,
    loading: false,
    unavailable: error || cases === null,
    code:
      scenario === "disabled"
        ? "AGENT_DISABLED"
        : scenario === "forbidden"
          ? "AGENT_FORBIDDEN"
          : "AGENT_UNAVAILABLE",
    mockScenario: scenario,
  };
}
