import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentVrpProposals } from "./AgentVrpProposals";
import { parseVrpSimulation } from "@/lib/agentVrpProposal";
import { parseAgentCases } from "@/lib/agentAdvisory";
import type { AgentVrpSimulation } from "@/types/agent";
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const snapshotAt = "2026-10-14T00:00:01.000Z";
const fixture = (): AgentVrpSimulation => ({
  status: "FEASIBLE",
  snapshotAt,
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
      snapshotAt,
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
      metricSource: "ROUTING_OSRM_DISTANCE_SPEED_PLUS_HANDLING_ESTIMATE",
      baseline: null,
      stops: [
        { sequence: 1, shipmentUnitId: id(4), type: "PICKUP", etaMin: 0 },
        { sequence: 2, shipmentUnitId: id(4), type: "DELIVERY", etaMin: 30 },
      ],
    },
  ],
});
describe("read-only Agent proposal view", () => {
  it('shows business names and translated checks with no raw identifiers even in details', () => {
    const context = {
      drivers: [{ id: id(1), fullName: 'Vector Driver 01' }],
      vehicles: [{ id: id(2), plateNumber: '51D-DEMO-01' }],
      orders: [{ id: id(3), orderCode: 'ORD-TEST', contact: { senderAddress: 'Bưu điện Sài Gòn', receiverAddress: '268 Lý Thường Kiệt' } }],
    };
    const html = renderToStaticMarkup(<AgentVrpProposals simulation={fixture()} context={context} />);
    const visible = html.replace(/<details\b[^>]*>[\s\S]*?<\/details>/g, '');
    expect(visible).toContain('Vector Driver 01');
    expect(visible).toContain('51D-DEMO-01');
    expect(visible).toContain('Bưu điện Sài Gòn');
    expect(visible).toContain('268 Lý Thường Kiệt');
    for (const raw of [id(1), id(2), id(3), id(4), 'PACKING_FIT', 'evidence_sim']) {
      expect(visible).not.toContain(raw);
      expect(html).not.toContain(raw);
    }
    expect(html).not.toMatch(/<details[^>]*\sopen(?:=|\s|>)/);
  });
  it("renders route and translated checks without execution controls or improvement claims", () => {
    const html = renderToStaticMarkup(
      <AgentVrpProposals simulation={fixture()} />,
    );
    expect(html).toContain("12");
    expect(html).toContain("40");
    expect(html).toContain('Kiện 1');
    expect(html).toContain('Các kiện hàng xếp vừa khoang xe');
    expect(html).not.toContain(id(4));
    expect(html).not.toContain('PACKING_FIT');
    expect(html).not.toContain('evidence_sim');
    expect(html).not.toContain("<button");
    expect(html).not.toContain("%");
  });
  it.each(["UNAVAILABLE", "INCOMPLETE", "NO_FEASIBLE_PLAN"] as const)(
    "shows %s without invented alternatives",
    (status) => {
      const input = { ...fixture(), status, proposals: [] };
      expect(parseVrpSimulation(input)).not.toBeNull();
      expect(
        renderToStaticMarkup(<AgentVrpProposals simulation={input} />),
      ).not.toContain("Advisory route proposal");
    },
  );
  it("rejects execution authority, malformed coverage and repeated alternatives", () => {
    const input = fixture();
    expect(parseVrpSimulation(input)).not.toBeNull();
    expect(
      parseVrpSimulation({
        ...input,
        proposals: [{ ...input.proposals[0], executionAuthority: true }],
      }),
    ).toBeNull();
    expect(
      parseVrpSimulation({
        ...input,
        proposals: [input.proposals[0], input.proposals[0]],
      }),
    ).toBeNull();
    expect(
      parseVrpSimulation({
        ...input,
        proposals: [
          {
            ...input.proposals[0],
            stops: input.proposals[0].stops.slice().reverse(),
          },
        ],
      }),
    ).toBeNull();
  });
  it("preserves alternatives through the existing authenticated case projection parser", () => {
    const input = {
      data: [
        {
          caseId: id(7),
          sourceManifestId: id(8),
          state: "OPEN",
          run: {
            runId: id(9),
            status: "SUCCEEDED",
            outcome: "ADVISORY",
            createdAt: snapshotAt,
            finishedAt: snapshotAt,
          },
          decision: {
            durable: true,
            storedAt: snapshotAt,
            snapshot: {
              schemaVersion: 1,
              caseRef: "case_test",
              kind: "ADVISORY",
              actionable: false,
              executionAuthority: false,
              persistent: false,
              requiresHumanApproval: true,
              liveInferenceGate: "BLOCKED_LIVE_INFERENCE",
              reason: "VRP_PROPOSALS_AVAILABLE",
              evidenceRefs: ["evidence_sim"],
              preparedAt: snapshotAt,
              vrpSimulation: fixture(),
            },
          },
        },
      ],
    };
    expect(
      parseAgentCases(input)?.[0].decision?.snapshot.vrpSimulation?.proposals,
    ).toHaveLength(1);
    input.data[0].decision.snapshot.evidenceRefs = ["evidence_other"];
    expect(parseAgentCases(input)).toBeNull();
  });
});
