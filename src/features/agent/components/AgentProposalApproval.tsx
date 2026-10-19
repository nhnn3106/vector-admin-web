"use client";
import { useEffect, useRef, useState } from "react";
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

/** Human authorization only. Agent snapshots remain immutable and advisory-only. */
export function AgentProposalApproval({
  proposal,
  decisionId,
  current,
}: {
  proposal: AgentVrpProposal;
  decisionId: string;
  current: boolean;
}) {
  const me = useGetMeQuery();
  const actor = me.data?.data;
  const allowed =
    actor?.roles.some((role) =>
      [
        "DISPATCHER",
        "SUPER_ADMIN",
        "ROLE_DISPATCHER",
        "ROLE_SUPER_ADMIN",
      ].includes(role),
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
        "Không đọc được Idempotency-Key. Không gửi yêu cầu mới; kiểm tra receipt.",
      );
      setStale(true);
    }
  }, [actor?.id, storageName]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const receipt = readback.currentData?.receipt;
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
  const lockReason = expired ? "Proposal đã hết TTL; cần proposal mới."
    : stale ? "Yêu cầu bị từ chối do trạng thái đã thay đổi; cần proposal mới."
    : !current ? "Case không còn mở."
    : busy ? "Đang gửi / kiểm tra receipt."
    : readback.isError ? "Chưa đọc được receipt; không gửi yêu cầu mới."
    : readback.isFetching || !readback.isSuccess ? "Đang kiểm tra receipt."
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
  return (
    <section
      aria-label="Human approval"
      aria-busy={busy}
      className="space-y-2 border-t border-border-strong pt-3"
    >
      <p>Human Approval · Agent không có quyền tự thực thi.</p>
      {busy && <p role="status">Đang gửi / kiểm tra kết quả đã lưu…</p>}
      {!receipt && lockReason && <p role="status">{lockReason}</p>}
      {!receipt && !expired && <p>Còn {Math.max(0, Math.ceil((Date.parse(proposal.expiresAt) - now) / 1000))} giây TTL. Backend vẫn kiểm tra GPS và trạng thái hiện tại.</p>}
      {receipt ? (
        <div role="status" className="space-y-1 break-all">
          <p className="font-bold">
            {receipt.status === "OFFERED"
              ? "Đã phê duyệt · OFFERED (chưa phải ASSIGNED)"
              : "Đã từ chối · REJECTED"}
          </p>
          <p>Receipt: {receipt.receiptId}</p>
          {receipt.manifestId && (
            <p>
              Manifest: {receipt.manifestId} · Trạng thái hiện tại:{" "}
              {readback.currentData?.offerStatus}
            </p>
          )}
          <p>
            Đã lưu:{" "}
            <time dateTime={receipt.createdAt}>{receipt.createdAt}</time>
          </p>
          {readback.currentData?.offerUpdatedAt && (
            <p>Cập nhật offer: {readback.currentData.offerUpdatedAt}</p>
          )}
        </div>
      ) : (
        <>
          {expired && (
            <p role="status">
              Proposal đã hết TTL. Cần proposal mới trước khi phê duyệt.
            </p>
          )}
          {!current && (
            <p role="status">Case không còn mở. Không thể phê duyệt.</p>
          )}
          {readback.isLoading && <p role="status">Đang đọc receipt…</p>}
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
              <p>
                {stale ? "Yêu cầu không được chấp nhận; cần proposal mới."
                  : `Yêu cầu ${pending.request.action} chưa xác định kết quả. Retry giữ nguyên key.`}
              </p>
              <button
                disabled={blocked}
                title={lockReason}
                onClick={() => submit(pending.request.action)}
                className="rounded border border-border-strong px-3 py-2 disabled:opacity-40"
              >
                Kiểm tra và thử lại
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
                Phê duyệt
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
                  ? "Gửi đề nghị nhận chuyến cho tài xế. Kết quả là OFFERED, chưa phải ASSIGNED."
                  : "Từ chối phương án này; không tạo manifest."}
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
      <button
        disabled={busy || readback.isFetching}
        onClick={() => readback.refetch()}
        className="underline disabled:opacity-40"
      >
        Đọc lại receipt
      </button>
    </section>
  );
}
