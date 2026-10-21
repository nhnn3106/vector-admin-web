import { describe, it, expect } from "vitest";
import {
  retainApproval,
  readPendingApproval,
  parseApprovalReceipt,
  parseApprovalReadback,
  approvalStorageKey,
  approvalErrorMessage,
} from "./agentApproval";
const id = "00000000-0000-4000-8000-000000000001";
const receipt = () => ({
  schemaVersion: 1,
  receiptId: id,
  idempotencyKey: id,
  caseId: id,
  decisionId: id,
  proposalId: "a".repeat(64),
  actorId: id,
  action: "APPROVE",
  status: "OFFERED",
  manifestId: id,
  createdAt: new Date().toISOString(),
});
describe("persisted human approval client boundary", () => {
  it("explains only an allowlisted stale GPS code without echoing server messages", () => {
    expect(approvalErrorMessage(409, "NO_FRESH_LOCATION")).toContain("Vị trí tài xế");
    expect(approvalErrorMessage(409, "raw-private-server-message")).not.toContain("raw-private");
  });
  it("retains the original key and normalized body across remount/reload and changed draft", () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    };
    const name = approvalStorageKey(id, id, "a".repeat(64));
    const first = retainApproval(storage, name, {
      decisionId: id,
      action: "REJECT",
      reason: "Test rejection",
    });
    expect(readPendingApproval(storage, name)).toEqual(first);
    expect(
      retainApproval(storage, name, { decisionId: id, action: "APPROVE" }),
    ).toEqual(first);
    expect(approvalStorageKey("other-actor", id, "a".repeat(64))).not.toBe(
      name,
    );
    expect(approvalStorageKey(id, "other-decision", "a".repeat(64))).not.toBe(
      name,
    );
  });
  it("fails closed on corrupt pending storage, never silently creates a replacement key", () => {
    expect(() =>
      retainApproval(
        {
          getItem: () => "{}",
          setItem: () => {
            throw new Error("must not overwrite");
          },
        },
        "key",
        { decisionId: id, action: "APPROVE" },
      ),
    ).toThrow("INVALID_PENDING_APPROVAL");
  });
  it("requires OFFERED with manifest, REJECTED without one; rejects invented success", () => {
    expect(parseApprovalReceipt(receipt()).status).toBe("OFFERED");
    expect(() =>
      parseApprovalReceipt({ ...receipt(), manifestId: null }),
    ).toThrow();
    expect(() =>
      parseApprovalReceipt({ ...receipt(), status: "ASSIGNED" }),
    ).toThrow();
    expect(
      parseApprovalReceipt({
        ...receipt(),
        action: "REJECT",
        status: "REJECTED",
        manifestId: null,
      }).status,
    ).toBe("REJECTED");
    expect(() =>
      parseApprovalReceipt({
        ...receipt(),
        action: "REJECT",
        status: "REJECTED",
      }),
    ).toThrow();
  });
  it("readback distinguishes absent receipt, historical outcome and current offer status", () => {
    expect(parseApprovalReadback({ data: null })).toBeNull();
    expect(
      parseApprovalReadback({
        data: {
          receipt: receipt(),
          offerStatus: "EXPIRED",
          offerUpdatedAt: new Date().toISOString(),
        },
      })?.receipt.status,
    ).toBe("OFFERED");
    expect(() => parseApprovalReadback({ success: true })).toThrow();
  });
  it.each([401, 403, 409, 503, "FETCH_ERROR", "TIMEOUT_ERROR"])(
    "explains %s without raw server data",
    (status) => {
      expect(approvalErrorMessage(status)).not.toBe("");
    },
  );
});
