"use client";
import { useGetAgentCasesQuery } from "@/store/api/agentApi";
export function useDispatcherAgent() {
  const query = useGetAgentCasesQuery(undefined, {
    pollingInterval: 15000,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
  });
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
    loading: query.isLoading || (!query.currentData && query.isFetching),
    unavailable: query.isError || query.currentData === null,
    code,
  };
}
