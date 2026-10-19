"use client";
import { useGetAgentCasesQuery } from "@/store/api/agentApi";
import { useSyncExternalStore } from "react";
import { agentUiMockScenario, agentUiMockResult } from "@/lib/agentUiMock";

const subscribe = (notify: () => void) => {
  window.addEventListener("popstate", notify);
  return () => window.removeEventListener("popstate", notify);
};
const snapshot = () =>
  typeof window === "undefined"
    ? null
    : agentUiMockScenario(process.env.NODE_ENV, window.location.href);
const serverSnapshot = () => undefined;
export function useAgentUiMockScenario() {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
export function useDispatcherAgent() {
  const mockScenario = useAgentUiMockScenario();
  const query = useGetAgentCasesQuery(undefined, {
    // Wait for the browser URL during hydration; mock scenarios never query Agent.
    skip: mockScenario !== null,
    pollingInterval: 15000,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
  });
  if (mockScenario) return agentUiMockResult(mockScenario);
  let code = "AGENT_UNAVAILABLE";
  if (query.error && "status" in query.error) {
    if (query.error.status === 401 || query.error.status === 403)
      code = "AGENT_FORBIDDEN";
    else if (
      "data" in query.error &&
      query.error.data &&
      typeof query.error.data === "object" &&
      "code" in query.error.data &&
      query.error.data.code === "AGENT_DISABLED"
    )
      code = "AGENT_DISABLED";
  }
  return {
    cases: query.currentData ?? null,
    loading:
      mockScenario === undefined ||
      query.isLoading ||
      (!query.currentData && query.isFetching),
    unavailable: query.isError || query.currentData === null,
    code,
    mockScenario: null,
  };
}
