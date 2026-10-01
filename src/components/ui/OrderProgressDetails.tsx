"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Clock3 } from "lucide-react";
import { EvidenceImage } from "@/components/ui/EvidenceImage";
import type { OrderHistory } from "@/types/order";

type DispatchAttention = {
  reason: string;
  timestamp?: string;
};

type TimelineHistory = OrderHistory & { timestamp?: string };

interface OrderProgressDetailsProps {
  order: {
    id?: string;
    orderCode?: string;
    histories?: TimelineHistory[];
  } | null;
  dispatchAttention?: DispatchAttention | null;
}

const statusLabels: Record<string, string> = {
  CREATED: "Đơn đã được tạo",
  ASSIGNED: "Đã phân tài xế",
  PARTIALLY_ASSIGNED: "Đã phân một phần kiện hàng",
  PICKING_UP: "Tài xế đang đến điểm lấy hàng",
  PICKED_UP: "Tài xế đã lấy hàng",
  PARTIALLY_PICKED_UP: "Đã lấy một phần kiện hàng",
  IN_TRANSIT: "Đang giao hàng",
  PARTIALLY_IN_TRANSIT: "Một phần kiện hàng đang giao",
  PARTIALLY_DELIVERED: "Đã giao một phần kiện hàng",
  DELIVERED: "Đã giao thành công",
  DELAYED: "Đơn bị chậm trễ",
  RETURNING: "Đang hoàn hàng",
  RETURNED: "Đã hoàn hàng",
  // order-service viết CANCELED một chữ L (enum OrderStatus).
  CANCELED: "Đơn đã huỷ",
};

/** Note the driver app sends with ARRIVED (rows written before eventType existed). */
const LEGACY_ARRIVAL_NOTE = "Driver confirmed arrival at the stop.";

const arrivalLabels: Partial<Record<string, string>> = {
  PICKING_UP: "Tài xế đã đến điểm lấy hàng",
  IN_TRANSIT: "Tài xế đã đến điểm giao hàng",
  RETURNING: "Tài xế đã đến điểm hoàn hàng",
};

type RowKind = "STATUS" | "ARRIVED" | "DISPATCH_ATTENTION" | "PAYMENT_ATTENTION" | "DELIVERY_FAILED";

/**
 * What a timeline row represents. order-service tags rows that are not a
 * status change with `eventType`. Older rows have no tag: the driver's arrival
 * is recognised by the app's fixed note, and a dispatcher attention note is a
 * system row (no driver) repeating the previous status. The old rule "repeats
 * the previous status => needs manual dispatch" also matched every arrival.
 */
function rowKind(history: TimelineHistory, previous?: TimelineHistory): RowKind {
  switch (history.eventType) {
    case "DRIVER_ARRIVED":
      return "ARRIVED";
    case "DISPATCH_ATTENTION":
      return "DISPATCH_ATTENTION";
    case "PAYMENT_ATTENTION":
      return "PAYMENT_ATTENTION";
    case "DELIVERY_FAILED":
      return "DELIVERY_FAILED";
  }
  if (history.eventType) return "STATUS";
  if (history.description?.trim() === LEGACY_ARRIVAL_NOTE) return "ARRIVED";
  if (previous && previous.status === history.status && !history.driverId) {
    return "DISPATCH_ATTENTION";
  }
  return "STATUS";
}

function formatDate(value?: string): string {
  if (!value) return "Vừa cập nhật";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Vừa cập nhật"
    : new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
}

export function OrderProgressDetails({
  order,
  dispatchAttention,
}: OrderProgressDetailsProps) {
  const histories = Array.isArray(order?.histories)
    ? [...order.histories].sort(
        (left, right) =>
          new Date(left.createdAt || left.timestamp || 0).getTime() -
          new Date(right.createdAt || right.timestamp || 0).getTime(),
      )
    : [];

  return (
    <div className="space-y-4">
      {dispatchAttention && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Cần điều phối thủ công</p>
              <p className="mt-1 text-sm leading-5">
                {dispatchAttention.reason}
              </p>
              <p className="mt-1 text-xs text-amber-700">
                Cập nhật: {formatDate(dispatchAttention.timestamp)}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border-strong/40 bg-white p-4 shadow-sm">
        <h3 className="mb-4 flex items-center gap-2 font-bold text-slate-heading">
          <Clock3 size={18} className="text-primary-600" /> Tiến trình đơn hàng
        </h3>
        {histories.length ? (
          <ol className="ml-2 border-l-2 border-slate-200 pl-5">
            {histories.map((history, index) => {
              const isLatest = index === histories.length - 1;
              const evidenceImageUrl =
                typeof history.evidenceImageUrl === "string"
                  ? history.evidenceImageUrl.trim()
                  : "";
              const kind = rowKind(history, histories[index - 1]);
              const isAttentionNote =
                kind === "DISPATCH_ATTENTION" || kind === "PAYMENT_ATTENTION";
              // Tài xế báo không giao được (kèm lý do + ảnh hiện trường).
              const isFailure = kind === "DELIVERY_FAILED";
              const title = isFailure
                ? "Giao không thành công"
                : kind === "DISPATCH_ATTENTION"
                  ? "Cần điều phối thủ công"
                  : kind === "PAYMENT_ATTENTION"
                    ? "Cần kiểm tra thanh toán"
                    : kind === "ARRIVED"
                      ? arrivalLabels[history.status] || "Tài xế đã đến điểm dừng"
                      : statusLabels[history.status] || history.status;
              // The app's fixed English arrival note adds nothing to the title.
              const description =
                kind === "ARRIVED" &&
                history.description?.trim() === LEGACY_ARRIVAL_NOTE
                  ? null
                  : history.description;
              return (
                <li
                  key={`${order?.id || ""}:${history.id || `${history.status}-${index}`}`}
                  className="relative pb-5 last:pb-0"
                >
                  <span
                    className={`absolute -left-[30px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white ${isFailure ? "bg-red-500" : isAttentionNote ? "bg-amber-400" : isLatest ? "bg-primary-600" : "bg-slate-300"}`}
                  >
                    {isLatest && !isAttentionNote && !isFailure && (
                      <CheckCircle2 size={10} className="text-white" />
                    )}
                  </span>
                  <p
                    className={`text-sm font-semibold ${isFailure ? "text-red-700" : isAttentionNote ? "text-amber-700" : "text-slate-heading"}`}
                  >
                    {title}
                  </p>
                  {description && (
                    <p className="mt-0.5 text-sm text-slate-muted">
                      {description}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {formatDate(history.createdAt || history.timestamp)}
                  </p>
                  {evidenceImageUrl && (
                    <EvidenceImage
                      key={evidenceImageUrl}
                      src={evidenceImageUrl}
                      alt={`${isFailure ? "Ảnh hiện trường giao không thành công" : "Bằng chứng giao nhận (POD)"}${order?.orderCode ? ` của đơn ${order.orderCode}` : ""}: ${title}, ${formatDate(history.createdAt || history.timestamp)}`}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-slate-muted">
            Chưa có mốc tiến trình để hiển thị.
          </p>
        )}
      </div>
    </div>
  );
}
