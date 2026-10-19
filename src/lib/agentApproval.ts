export type ApprovalAction = "APPROVE" | "REJECT";
export interface ApprovalRequest {
  decisionId: string;
  action: ApprovalAction;
  reason?: string;
}
export interface ApprovalReceipt {
  schemaVersion: 1;
  receiptId: string;
  idempotencyKey: string;
  caseId: string;
  decisionId: string;
  proposalId: string;
  actorId: string;
  action: ApprovalAction;
  status: "OFFERED" | "REJECTED";
  manifestId: string | null;
  createdAt: string;
}
export interface ApprovalReadback {
  receipt: ApprovalReceipt;
  offerStatus: string | null;
  offerUpdatedAt: string | null;
}
const uuid = (v: unknown): v is string =>
  typeof v === "string" && /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(v);
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function parseApprovalReceipt(value: unknown): ApprovalReceipt {
  if (
    !record(value) ||
    value.schemaVersion !== 1 ||
    ![
      value.receiptId,
      value.idempotencyKey,
      value.caseId,
      value.decisionId,
    ].every(uuid) ||
    typeof value.proposalId !== "string" ||
    !/^[a-f\d]{64}$/.test(value.proposalId) ||
    typeof value.actorId !== "string" ||
    !value.actorId ||
    typeof value.createdAt !== "string" ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    !(
      (value.action === "APPROVE" &&
        value.status === "OFFERED" &&
        uuid(value.manifestId)) ||
      (value.action === "REJECT" &&
        value.status === "REJECTED" &&
        value.manifestId === null)
    )
  )
    throw new Error("INVALID_APPROVAL_RECEIPT");
  return value as unknown as ApprovalReceipt;
}
export function parseApprovalReadback(
  response: unknown,
): ApprovalReadback | null {
  if (!record(response) || !("data" in response))
    throw new Error("INVALID_APPROVAL_READBACK");
  if (response.data === null) return null;
  const data = response.data;
  if (
    !record(data) ||
    !(data.offerStatus === null || typeof data.offerStatus === "string") ||
    !(
      data.offerUpdatedAt === null ||
      (typeof data.offerUpdatedAt === "string" &&
        Number.isFinite(Date.parse(data.offerUpdatedAt)))
    )
  )
    throw new Error("INVALID_APPROVAL_READBACK");
  return {
    receipt: parseApprovalReceipt(data.receipt),
    offerStatus: data.offerStatus,
    offerUpdatedAt: data.offerUpdatedAt,
  };
}
export interface PendingApproval {
  key: string;
  request: ApprovalRequest;
}
/** A logical action survives component unmount, navigation, timeout and reload. No credentials. */
export function approvalStorageKey(
  actorId: string,
  decisionId: string,
  proposalId: string,
) {
  return `agent-approval:v1:${actorId}:${decisionId}:${proposalId}`;
}
export function readPendingApproval(
  storage: Pick<Storage, "getItem">,
  name: string,
): PendingApproval | null {
  const raw = storage.getItem(name);
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (
    !record(value) ||
    !uuid(value.key) ||
    !record(value.request) ||
    !uuid(value.request.decisionId) ||
    !["APPROVE", "REJECT"].includes(String(value.request.action)) ||
    !(
      value.request.reason === undefined ||
      (typeof value.request.reason === "string" &&
        value.request.reason.length <= 500)
    )
  )
    throw new Error("INVALID_PENDING_APPROVAL");
  return value as unknown as PendingApproval;
}
export function retainApproval(
  storage: Pick<Storage, "getItem" | "setItem">,
  name: string,
  request: ApprovalRequest,
): PendingApproval {
  const existing = readPendingApproval(storage, name);
  if (existing) return existing;
  const pending = { key: crypto.randomUUID(), request };
  storage.setItem(name, JSON.stringify(pending));
  return pending;
}
export function approvalErrorMessage(status: unknown, code?: unknown) {
  if (status === 409 && code === "NO_FRESH_LOCATION")
    return "GPS tài xế đã cũ (quá 60 giây). Chưa tạo offer; cần GPS mới và proposal mới.";
  if (status === 401) return "Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.";
  if (status === 403) return "Bạn không có quyền phê duyệt proposal này.";
  if (status === 409)
    return "Proposal đã cũ, hết hạn hoặc đã được quyết định. Dữ liệu đã được tải lại; cần proposal mới, không tự chọn phương án khác.";
  if (status === 503)
    return "Dịch vụ phê duyệt tạm thời không khả dụng. Kiểm tra receipt trước khi thử lại.";
  if (status === 400 || status === 404)
    return "Tham chiếu proposal không hợp lệ hoặc không còn truy cập được.";
  return "Chưa xác định kết quả do lỗi mạng/response. Kiểm tra receipt; thử lại dùng cùng Idempotency-Key.";
}
