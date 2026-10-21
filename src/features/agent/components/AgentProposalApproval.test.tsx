import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentProposalApproval } from "./AgentProposalApproval";
import type { AgentVrpProposal } from "@/types/agent";
const state = vi.hoisted(() => ({
  roles: ["SUPER_ADMIN"],
  data: null as unknown,
  error: undefined as unknown,
  fetching: false,
}));
vi.mock("@/features/auth/api/authApi", () => ({
  useGetMeQuery: () => ({
    data: { data: { id: "actor", roles: state.roles } },
  }),
}));
vi.mock("@/store/hooks", () => ({ useAppDispatch: () => vi.fn() }));
vi.mock("@/store/api/agentApi", () => ({
  useGetAgentApprovalQuery: () => ({
    currentData: state.data,
    error: state.error,
    isSuccess: !state.error,
    isError: !!state.error,
    isFetching: state.fetching,
    refetch: vi.fn(),
  }),
  useDecideAgentProposalMutation: () => [vi.fn()],
  agentApi: {},
}));
const proposal = (expiresAt = new Date(Date.now() + 60000).toISOString()) =>
  ({ proposalId: "a".repeat(64), expiresAt }) as AgentVrpProposal;
const view = (p = proposal(), current = true) =>
  renderToStaticMarkup(
    <AgentProposalApproval
      proposal={p}
      decisionId="decision"
      current={current}
    />,
  );
describe("human approval presentation", () => {
  beforeEach(() => {
    state.roles = ["SUPER_ADMIN"];
    state.data = null;
    state.error = undefined;
    state.fetching = false;
  });
  it("shows human actions for an eligible role after authoritative readback", () => {
    expect(view()).toContain("Gửi lời mời");
    expect(view()).toContain("Từ chối");
    expect(view()).not.toContain("disabled=");
  });
  it("hides controls for an invalid role", () => {
    state.roles = ["BUSINESS"];
    expect(view()).toBe("");
  });
  it("disables expired and closed-case actions", () => {
    expect(view(proposal("2020-01-01T00:00:00Z"))).toContain("disabled=");
    expect(view(proposal(), false)).toContain("disabled=");
  });
  it.each([401, 403, 409, 503, "FETCH_ERROR"])(
    "shows a safe error and disables writes for %s",
    (status) => {
      state.error = { status };
      const html = view();
      expect(html).toContain('role="alert"');
      expect(html).toContain("disabled=");
    },
  );
  it("does not infer success without a receipt", () => {
    expect(view()).not.toContain("Đã gửi lời mời");
  });
  it("renders stored outcome independently of expired TTL and current offer state", () => {
    state.data = {
      receipt: {
        status: "OFFERED",
        receiptId: "stored-receipt",
        manifestId: "stored-manifest",
        createdAt: "2026-10-18T00:00:00Z",
      },
      offerStatus: "EXPIRED",
      offerUpdatedAt: "2026-10-18T00:01:00Z",
    };
    const html = view(proposal("2020-01-01T00:00:00Z"));
    expect(html).not.toContain("stored-receipt");
    expect(html).not.toContain("stored-manifest");
    expect(html).not.toContain("EXPIRED");
    expect(html).not.toContain("OFFERED");
    expect(html).toContain('Lịch sử xử lý');
    const visible = html.replace(/<details\b[^>]*>[\s\S]*?<\/details>/g, '');
    expect(visible).toContain('Lời mời không còn hiệu lực.');
    expect(visible).not.toContain('stored-receipt');
    expect(visible).not.toContain('stored-manifest');
    expect(html).not.toContain(">Gửi lời mời<");
  });
  it("renders persisted rejection with no manifest", () => {
    state.data = {
      receipt: {
        status: "REJECTED",
        receiptId: "stored-rejection",
        manifestId: null,
        createdAt: "2026-10-18T00:00:00Z",
      },
      offerStatus: null,
      offerUpdatedAt: null,
    };
    const html = view();
    expect(html).toContain("Đã bỏ qua phương án");
    expect(html).not.toContain("REJECTED");
    expect(html).not.toContain("Manifest:");
  });
  it('resolves the created trip to its human code in history', () => {
    state.data = {
      receipt: { status: 'OFFERED', receiptId: 'internal-receipt', manifestId: 'internal-trip', createdAt: '2026-10-18T00:00:00Z' },
      offerStatus: 'OFFERED',
    };
    const html = renderToStaticMarkup(<AgentProposalApproval proposal={proposal()} decisionId="decision" current driverName="Nguyen Van An" context={{ manifests: [{ id: 'internal-trip', manifestCode: 'MNF-TEST' }] }} />);
    expect(html).toContain('Chuyến: MNF-TEST');
    expect(html).toContain('Nguyen Van An');
    expect(html).toContain('Đang chờ tài xế nhận chuyến.');
    expect(html).not.toContain('internal-trip');
    expect(html).not.toContain('internal-receipt');
  });
});
