import { baseApi } from "./baseApi";
import { parseAgentCases } from "@/lib/agentAdvisory";
export const agentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAgentCases: builder.query<ReturnType<typeof parseAgentCases>, void>({
      query: () => ({
        url: "/v1/agent/cases?limit=5",
        method: "GET",
        timeout: 5000,
      }),
      transformResponse: (response: unknown) => parseAgentCases(response),
    }),
  }),
});
export const { useGetAgentCasesQuery } = agentApi;
