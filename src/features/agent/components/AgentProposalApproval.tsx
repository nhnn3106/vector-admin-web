"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowClockwise } from '@phosphor-icons/react';
import { useGetMeQuery } from "@/features/auth/api/authApi";
import {
  useGetAgentApprovalQuery,
  useDecideAgentProposalMutation,
  agentApi,
} from "@/store/api/agentApi";
import { useAppDispatch } from "@/store/hooks";
import {
  approvalErrorMessage,
  approvalStorageKey,
  readPendingApproval,
  retainApproval,
  type ApprovalAction,
  type PendingApproval,
} from "@/lib/agentApproval";
import type { AgentVrpProposal } from "@/types/agent";
import { agentDisplayTime, agentOfferStatus, type AgentDisplayContext } from "@/lib/agentPresentation";

/** Human authorization only. Agent snapshots remain immutable and advisory-only. */
export function AgentProposalApproval({
  proposal,
  decisionId,
  current,
  driverName = 'tài xế đã chọn',
  context,
}: {
  proposal: AgentVrpProposal;
  decisionId: string;
  current: boolean;
  driverName?: string;
  context?: AgentDisplayContext;
}) {
  const me = useGetMeQuery();
  const actor = me.data?.data;
  const allowed =
    actor?.roles.some((role) =>
      ["SUPER_ADMIN", "ROLE_SUPER_ADMIN"].includes(role),
    ) ?? false;
  const refs = {
    proposalId: proposal.proposalId,
    decisionId,
    actorId: actor?.id ?? "",
  };
  const readback = useGetAgentApprovalQuery(refs, {
    skip: !allowed,
    pollingInterval: 10000,
    refetchOnMountOrArgChange: true,
  });
  const [decide] = useDecideAgentProposalMutation();
  const dispatch = useAppDispatch();
  const [pending, setPending] = useState<PendingApproval | null>(null);
  const [confirm, setConfirm] = useState<ApprovalAction | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const inFlight = useRef(false);
  const storageName = approvalStorageKey(
    refs.actorId,
    decisionId,
    proposal.proposalId,
  );
  useEffect(() => {
    if (!actor?.id) return;
    try {
      setPending(readPendingApproval(sessionStorage, storageName));
    } catch {
      setMessage(
        "Không thể khôi phục thao tác trước. Hãy kiểm tra lại trạng thái trước khi tiếp tục.",
      );
      setStale(true);
    }
  }, [actor?.id, storageName]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const receipt = readback.currentData?.receipt;
  const manifestCode = context?.manifests?.find((manifest) => manifest.id === receipt?.manifestId)?.manifestCode;
  const expired = now >= Date.parse(proposal.expiresAt);
  const blocked =
    !allowed ||
    busy ||
    expired ||
    !current ||
    stale ||
    !!receipt ||
    readback.isFetching ||
    readback.isError ||
    !readback.isSuccess;
  const lockReason = expired ? "Đề xuất đã hết hạn. Cần phương án mới."
    : stale ? "Thông tin chuyến đã thay đổi. Cần phương án mới."
    : !current ? "Yêu cầu này đã đóng."
    : busy ? "Đang xử lý…"
    : readback.isError ? "Chưa kiểm tra được trạng thái. Vui lòng thử lại."
    : readback.isFetching || !readback.isSuccess ? "Đang kiểm tra trạng thái…"
    : undefined;
  async function submit(action: ApprovalAction) {
    if (inFlight.current || blocked || !actor) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      // Read durable state before any retry, including ambiguous timeout outcomes.
      const previous = await readback.refetch().unwrap();
      if (previous?.receipt) {
        setConfirm(null);
        return;
      }
      const logical = retainApproval(sessionStorage, storageName, {
        decisionId,
        action,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      if (logical.request.decisionId !== decisionId)
        throw new Error("INVALID_PENDING_REFERENCE");
      setPending(logical);
      await decide({
        proposalId: proposal.proposalId,
        key: logical.key,
        request: logical.request,
      }).unwrap();
      setConfirm(null);
      // Only persisted GET data is presented as success; mutation response alone is insufficient.
      await readback.refetch().unwrap();
      dispatch(
        agentApi.endpoints.getAgentCases.initiate(undefined, {
          forceRefetch: true,
          subscribe: false,
        }),
      );
    } catch (error) {
      const status =
        error && typeof error === "object" && "status" in error
          ? error.status
          : undefined;
      const data = error && typeof error === "object" && "data" in error ? error.data : null;
      const code = data && typeof data === "object" && "message" in data ? data.message : undefined;
      setMessage(approvalErrorMessage(status, code));
      if (status === 409) {
        setStale(true);
        setConfirm(null);
        dispatch(
          agentApi.endpoints.getAgentCases.initiate(undefined, {
            forceRefetch: true,
            subscribe: false,
          }),
        );
      }
      // A POST may have committed even if its response was lost.
      try {
        await readback.refetch().unwrap();
      } catch {
        /* Keep uncertainty visible, never infer success. */
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  if (!allowed) return null;
  const refreshButton = <button aria-label="Cập nhật trạng thái" title="Cập nhật trạng thái" disabled={busy || readback.isFetching} onClick={() => readback.refetch()} className="inline-flex rounded-lg p-1 text-slate-muted hover:text-primary-blue disabled:opacity-40"><ArrowClockwise size={16} /></button>;
  return (
    <section
      aria-label="Human approval"
      aria-busy={busy}
      className="space-y-2 border-t border-border-strong pt-3"
    >
      {!receipt && lockReason && !readback.isError && <p role="status" className="text-xs text-slate-muted">{lockReason}</p>}
      {!receipt && !expired && !lockReason && <p className="text-xs text-slate-muted">Có thể chọn trong {Math.max(0, Math.ceil((Date.parse(proposal.expiresAt) - now) / 1000))} giây tới.</p>}
      {receipt ? (
        <div role="status" className="space-y-1">
          <div className="flex items-center justify-between gap-2"><p className="font-semibold">
            {receipt.status === "OFFERED"
              ? "Đã gửi lời mời"
              : "Đã bỏ qua phương án"}
          </p>{refreshButton}</div>
          {receipt.manifestId && <p className="text-xs">{agentOfferStatus(readback.currentData?.offerStatus)}</p>}
          <p className="text-xs text-slate-muted"><time dateTime={receipt.createdAt}>{agentDisplayTime(receipt.createdAt)}</time></p>
          <details className="pt-1 text-xs text-slate-muted">
            <summary className="cursor-pointer">Lịch sử xử lý</summary>
            <div className="mt-2 space-y-1">
              <p>{receipt.status === 'OFFERED' ? `Đã gửi lời mời nhận chuyến cho ${driverName}.` : `Điều phối viên đã bỏ qua phương án của ${driverName}.`}</p>
              {manifestCode && <p>Chuyến: {manifestCode}</p>}
              {readback.currentData?.offerUpdatedAt && <p>Trạng thái chuyến cập nhật lúc {agentDisplayTime(readback.currentData.offerUpdatedAt)}.</p>}
            </div>
          </details>
        </div>
      ) : (
        <>
          {readback.isError && (
            <p role="alert">
              {approvalErrorMessage(
                "status" in (readback.error ?? {})
                  ? (readback.error as { status: unknown }).status
                  : undefined,
              )}
            </p>
          )}
          {pending ? (
            <>
              {!busy && <p>
                {stale ? "Chưa thể xử lý vì thông tin chuyến đã thay đổi."
                  : "Chưa xác nhận được kết quả thao tác trước."}
              </p>}
              <button
                disabled={blocked}
                title={lockReason}
                onClick={() => submit(pending.request.action)}
                className="rounded border border-border-strong px-3 py-2 disabled:opacity-40"
              >
                Kiểm tra lại
              </button>
            </>
          ) : (
            <div className="flex gap-2">
              <button
                disabled={blocked}
                title={lockReason}
                onClick={() => setConfirm("APPROVE")}
                className="rounded bg-primary-blue px-3 py-2 text-white disabled:opacity-40"
              >
                Gửi lời mời
              </button>
              <button
                disabled={blocked}
                title={lockReason}
                onClick={() => setConfirm("REJECT")}
                className="rounded border border-border-strong px-3 py-2 disabled:opacity-40"
              >
                Từ chối
              </button>
            </div>
          )}
          {confirm && !pending && (
            <div
              role="group"
              aria-label="Confirm human approval"
              className="space-y-2 rounded border border-border-strong p-3"
            >
              <p>
                {confirm === "APPROVE"
                  ? `Gửi lời mời nhận chuyến cho ${driverName}? Chuyến chỉ được giao khi tài xế đồng ý.`
                  : "Bỏ qua phương án này? Không gửi lời mời cho tài xế."}
              </p>
              {confirm === "REJECT" && (
                <label className="block">
                  Lý do (tùy chọn)
                  <textarea
                    maxLength={500}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="mt-1 block w-full rounded border border-border-strong bg-surface-paper p-2"
                  />
                </label>
              )}
              <button
                disabled={blocked}
                onClick={() => submit(confirm)}
                className="mr-2 rounded bg-primary-blue px-3 py-2 text-white disabled:opacity-40"
              >
                {busy ? "Đang gửi…" : "Xác nhận"}
              </button>
              <button disabled={busy} onClick={() => setConfirm(null)}>
                Hủy
              </button>
            </div>
          )}
        </>
      )}
      {message && !receipt && <p role="alert">{message}</p>}
      {!receipt && refreshButton}
    </section>
  );
}
