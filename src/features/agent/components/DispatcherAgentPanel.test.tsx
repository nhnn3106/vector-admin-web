import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";
import { parseAgentCases } from "@/lib/agentAdvisory";
import { DispatcherAgentResults } from "./DispatcherAgentPanel";
vi.mock("@/hooks/useDispatcherAgent", () => ({
  useDispatcherAgent: () => ({
    cases: null,
    loading: false,
    unavailable: true,
    code: "AGENT_DISABLED",
  }),
}));
const id = "00000000-0000-4000-8000-000000000001";
const now = "2026-10-13T00:00:01.000Z";
const item = () => ({
  caseId: id,
  sourceManifestId: id,
  state: "OPEN",
  run: {
    runId: id,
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
      liveInferenceGate: "BLOCKED_LIVE_INFERENCE",
      reason: "SIMULATION_MISSING",
      evidenceRefs: ["evidence_test"],
      preparedAt: now,
    },
  },
});
describe("read-only API advisory presentation", () => {
  it('keeps the board summary compact without raw case or run metadata', () => {
    const cases = parseAgentCases({ data: [item()] });
    const html = renderToStaticMarkup(<DispatcherAgentResults cases={cases} loading={false} unavailable={false} code="AGENT_READY" onReview={() => undefined} context={{ manifests: [{ id, manifestCode: 'MNF-TEST', stops: [{ orderId: id, orderCode: 'ORD-TEST', stopType: 'PICKUP', address: 'Pickup' }] }] }} />);
    expect(html).toContain('Đơn ORD-TEST');
    expect(html).toContain('Xem đề xuất');
    for (const raw of [id, 'case_test', 'SIMULATION_MISSING', 'STORED', 'h-80']) expect(html).not.toContain(raw);
  });
  it("renders a validated stored advisory with source identity and timestamp without execution controls", () => {
    const cases = parseAgentCases({ data: [item()] });
    expect(cases).not.toBeNull();
    const html = renderToStaticMarkup(
      <DispatcherAgentResults
        cases={cases}
        loading={false}
        unavailable={false}
        code="AGENT_READY"
      />,
    );
    for (const text of ["STORED", "case_test", "SIMULATION_MISSING", now, id, 'REDISPATCH_EXHAUSTED', 'SUCCEEDED', 'evidence_test'])
      expect(html).not.toContain(text);
    expect(html).toContain('Vì sao có đề xuất này?');
    expect(html).toContain('Chưa có kết quả tính tuyến thay thế');
    expect(html).not.toContain("DEMO");
    expect(html).not.toMatch(/<(button|a|input|form)\b/);
  });
  it.each(["actionable", "executionAuthority", "persistent"] as const)(
    "rejects authority-bearing %s rather than displaying it",
    (key) => {
      const data = item();
      data.decision.snapshot[key] = true as false;
      expect(parseAgentCases({ data: [data] })).toBeNull();
    },
  );
  it("rejects a proposal and filters unneeded private fields", () => {
    const data = item();
    expect(
      parseAgentCases({
        data: [
          {
            ...data,
            decision: {
              ...data.decision,
              snapshot: { ...data.decision.snapshot, kind: "PROPOSAL_DRAFT" },
            },
          },
        ],
      }),
    ).toBeNull();
    const parsed = parseAgentCases({
      data: [
        {
          ...data,
          leaseOwner: "private",
          configSnapshot: { secret: "private" },
        },
      ],
    });
    expect(JSON.stringify(parsed)).not.toContain("private");
  });
  it.each(["AGENT_DISABLED", "AGENT_UNAVAILABLE", "AGENT_FORBIDDEN"])(
    "shows %s without demo fallback",
    (code) => {
      const html = renderToStaticMarkup(
        <DispatcherAgentResults
          cases={null}
          loading={false}
          unavailable={true}
          code={code}
        />,
      );
      expect(html).toContain("unavailable");
      expect(html).not.toContain("DEMO");
      expect(html).not.toContain("SIMULATION_MISSING");
    },
  );
  it("distinguishes loading, no case and a queued case", () => {
    expect(
      renderToStaticMarkup(
        <DispatcherAgentResults
          cases={null}
          loading={true}
          unavailable={false}
          code=""
        />,
      ),
    ).toContain('aria-busy="true"');
    expect(
      renderToStaticMarkup(
        <DispatcherAgentResults
          cases={[]}
          loading={false}
          unavailable={false}
          code=""
        />,
      ),
    ).toContain("Agent empty");
    const data = item();
    const cases = parseAgentCases({
      data: [
        {
          ...data,
          run: {
            ...data.run,
            status: "QUEUED",
            outcome: "NONE",
            finishedAt: null,
          },
          decision: null,
        },
      ],
    });
    expect(
      renderToStaticMarkup(
        <DispatcherAgentResults
          cases={cases}
          loading={false}
          unavailable={false}
          code=""
        />,
      ),
    ).toContain("Đang kiểm tra tài xế và tuyến đường.");
  });
});
