import { parseCascadingDiagnosis } from "@/lib/rejectionWarning";
import type { CascadingDiagnosis } from "@/types/rejectionWarning";
import { baseApi } from "./baseApi";
import { parseAgentCases } from "@/lib/agentAdvisory";
import {
  parseApprovalReceipt,
  parseApprovalReadback,
  type ApprovalRequest,
} from "@/lib/agentApproval";
export const agentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAgentApproval: builder.query<
      ReturnType<typeof parseApprovalReadback>,
      { proposalId: string; decisionId: string; actorId: string }
    >({
      query: ({ proposalId, decisionId }) => ({
        url: `/v1/dispatch/agent-proposals/${proposalId}/approval`,
        params: { decisionId },
        timeout: 5000,
      }),
      transformResponse: (response: unknown, _meta, refs) => {
        const data = parseApprovalReadback(response);
        if (
          data &&
          (data.receipt.proposalId !== refs.proposalId ||
            data.receipt.decisionId !== refs.decisionId ||
            data.receipt.actorId !== refs.actorId)
        )
          throw new Error("APPROVAL_READBACK_REFERENCE_MISMATCH");
        return data;
      },
    }),
    decideAgentProposal: builder.mutation<
      ReturnType<typeof parseApprovalReceipt>,
      { proposalId: string; key: string; request: ApprovalRequest }
    >({
      query: ({ proposalId, key, request }) => ({
        url: `/v1/dispatch/agent-proposals/${proposalId}/approval`,
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: request,
        timeout: 20000,
      }),
      transformResponse: (response: { data: unknown }, _meta, refs) => {
        const data = parseApprovalReceipt(response.data);
        if (
          data.proposalId !== refs.proposalId ||
          data.decisionId !== refs.request.decisionId ||
          data.action !== refs.request.action ||
          data.idempotencyKey !== refs.key
        )
          throw new Error("APPROVAL_RECEIPT_REFERENCE_MISMATCH");
        return data;
      },
    }),
    getCascadingDiagnosis: builder.query<CascadingDiagnosis, string>({
      query: (warningId) => ({
        url: `/v1/agent/cases/by-episode/cascading-rejection:${encodeURIComponent(warningId.toLowerCase())}`,
        method: "GET",
        timeout: 5000,
      }),
      transformResponse: (response: unknown, _meta, warningId) =>
        parseCascadingDiagnosis(response, warningId.toLowerCase()),
    }),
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
export const {
  useGetAgentCasesQuery,
  useGetCascadingDiagnosisQuery,
  useGetAgentApprovalQuery,
  useDecideAgentProposalMutation,
} = agentApi;
