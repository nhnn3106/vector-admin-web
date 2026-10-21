import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  agentUiMockResponse,
  agentUiMockScenario,
  selectAgentUiMockScenario,
  agentUiMockBlocksWrite,
} from "@/lib/agentUiMock";
import { parseAgentCases } from "@/lib/agentAdvisory";
import { useDispatcherAgent } from "./useDispatcherAgent";
import {
  DispatcherAgentPanel,
  DispatcherAgentResults,
} from "@/features/agent/components/DispatcherAgentPanel";

const state = vi.hoisted(() => ({
  scenario: null as string | null | undefined,
  readSnapshot: false,
}));
const query = vi.hoisted(() =>
  vi.fn(() => ({
    currentData: undefined,
    isLoading: false,
    isFetching: false,
    isError: false,
    error: undefined as unknown,
  })),
);
vi.mock("react", async () => ({
  ...(await vi.importActual<typeof React>("react")),
  useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) =>
    state.readSnapshot ? snapshot() : state.scenario,
}));
vi.mock("@/store/api/agentApi", () => ({ useGetAgentCasesQuery: query }));
afterEach(() => {
  state.scenario = null;
  state.readSnapshot = false;
  query.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("local development Agent UI mock", () => {
  it("switches scenario locally while preserving the URL and notifying subscribers", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubGlobal("PopStateEvent", Event);
    const location = {
      href: "http://localhost:3000/admin/dispatch?agentUiMock=advisory&other=keep",
    };
    const replaceState = vi.fn(
      (_state: unknown, _title: string, href: string) => {
        location.href = href;
      },
    );
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", {
      location,
      history: { state: null, replaceState },
      dispatchEvent,
    });
    selectAgentUiMockScenario("processing");
    expect(location.href).toContain("agentUiMock=processing");
    expect(location.href).toContain("other=keep");
    expect(dispatchEvent).toHaveBeenCalledOnce();
    selectAgentUiMockScenario("unknown");
    expect(replaceState).toHaveBeenCalledOnce();
    vi.stubEnv("NODE_ENV", "production");
    selectAgentUiMockScenario("advisory");
    expect(replaceState).toHaveBeenCalledOnce();
  });
  it.each(["POST", "PUT", "PATCH", "DELETE"])(
    "blocks %s only inside the explicit development mock",
    (method) => {
      vi.stubEnv("NODE_ENV", "development");
      const location = {
        href: "http://localhost:3000/admin/dispatch?agentUiMock=advisory",
      };
      vi.stubGlobal("window", { location });
      expect(agentUiMockBlocksWrite(method)).toBe(true);
      expect(agentUiMockBlocksWrite("GET")).toBe(false);
      expect(agentUiMockBlocksWrite("HEAD")).toBe(false);
      location.href = "http://localhost:3000/admin/dispatch";
      expect(agentUiMockBlocksWrite(method)).toBe(false);
      location.href += "?agentUiMock=advisory";
      vi.stubEnv("NODE_ENV", "production");
      expect(agentUiMockBlocksWrite(method)).toBe(false);
    },
  );
  it("keeps the actual hook on the real API in production despite a mock URL", () => {
    state.readSnapshot = true;
    vi.stubEnv("NODE_ENV", "production");
    vi.stubGlobal("window", {
      location: {
        href: "http://localhost:3000/admin/dispatch?agentUiMock=advisory",
      },
    });
    expect(useDispatcherAgent().mockScenario).toBeNull();
    expect(query).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ skip: false }),
    );
  });
  it.each(["production", "test", undefined])(
    "rejects environment %s even with explicit URL flag",
    (environment) => {
      expect(
        agentUiMockScenario(
          environment,
          "http://localhost:3000/admin/dispatch?agentUiMock=advisory",
        ),
      ).toBeNull();
    },
  );
  it.each(["example.com", "localhost.example.com", "192.168.1.10", "[::1]"])(
    "rejects host %s",
    (host) => {
      expect(
        agentUiMockScenario(
          "development",
          `http://${host}/?agentUiMock=advisory`,
        ),
      ).toBeNull();
    },
  );
  it.each(["localhost", "127.0.0.1"])(
    "requires an allowlisted explicit flag on %s",
    (host) => {
      expect(agentUiMockScenario("development", `http://${host}/`)).toBeNull();
      expect(
        agentUiMockScenario(
          "development",
          `http://${host}/?agentUiMock=unknown`,
        ),
      ).toBeNull();
      expect(
        agentUiMockScenario(
          "development",
          `http://${host}/?agentUiMock=advisory`,
        ),
      ).toBe("advisory");
    },
  );
  it("validates the complete fixture including proposal TTL, evidence and reasoning scope", () => {
    const cases = parseAgentCases(agentUiMockResponse("advisory"));
    expect(cases?.[0].decision?.snapshot.vrpSimulation?.proposals).toHaveLength(
      1,
    );
    expect(cases?.[0].decision?.snapshot.reasoning?.status).toBe("SUCCEEDED");
    expect(
      parseAgentCases(agentUiMockResponse("processing"))?.[0].run?.status,
    ).toBe("RUNNING");
    expect(parseAgentCases(agentUiMockResponse("invalid"))).toBeNull();
  });
  it.each([
    "advisory",
    "processing",
    "empty",
    "disabled",
    "forbidden",
    "unavailable",
    "invalid",
  ])("skips Agent HTTP and labels %s", (scenario) => {
    state.scenario = scenario;
    const html = renderToStaticMarkup(<DispatcherAgentPanel />);
    expect(query).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ skip: true }),
    );
    expect(html).toContain("UI MOCK");
    expect(html).toContain("no Agent execution");
    const result = useDispatcherAgent();
    expect(result.unavailable).toBe(
      ["disabled", "forbidden", "unavailable", "invalid"].includes(scenario),
    );
    if (scenario === "advisory") {
      const explanation = "This alternative respects the verified constraints.";
      expect(html).toContain("Đã phân tích 1 phương án thay thế.");
      expect(html).toContain("Xem đề xuất");
      expect(html).not.toContain(explanation);
      expect(html).not.toContain("evidence_sim");
      expect(result.cases?.[0].decision?.snapshot.evidenceRefs).toContain(
        "evidence_sim",
      );

      // Render the detail view used by the review dialog; static markup cannot open it.
      const details = renderToStaticMarkup(
        <DispatcherAgentResults {...result} approvalEnabled={false} />,
      );
      expect(details).toContain(explanation);
      expect(details).toContain('aria-label="Agent VRP proposals"');
      expect(details).not.toContain("evidence_sim");
      expect(details).not.toMatch(/<(button|a|input|form)\b/);
    }
  });
  it("preserves the real query options and auth error mapping when mock is off", () => {
    query.mockReturnValueOnce({
      currentData: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: { status: 403 },
    });
    const result = useDispatcherAgent();
    expect(query).toHaveBeenCalledWith(undefined, {
      skip: false,
      pollingInterval: 15000,
      skipPollingIfUnfocused: true,
      refetchOnFocus: true,
    });
    expect(result.code).toBe("AGENT_FORBIDDEN");
    expect(result.mockScenario).toBeNull();
    expect(renderToStaticMarkup(<DispatcherAgentPanel />)).not.toContain(
      "UI MOCK",
    );
  });
  it("skips the query during server hydration before the URL gate is known", () => {
    state.scenario = undefined;
    useDispatcherAgent();
    expect(query).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ skip: true }),
    );
  });
});
