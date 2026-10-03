"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Clock3 } from "lucide-react";
import { EvidenceImage } from "@/components/ui/EvidenceImage";
import {
  buildTimelineDisplayEntries,
  orderStatusLabels,
  resolveTimelineTitle,
  type TimelineHistory,
} from "@/lib/order-history-timeline";

type DispatchAttention = {
  reason: string;
  timestamp?: string;
};

interface OrderProgressDetailsProps {
  order: {
    id?: string;
    orderCode?: string;
    histories?: TimelineHistory[];
  } | null;
  dispatchAttention?: DispatchAttention | null;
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
  const displayEntries = buildTimelineDisplayEntries(histories);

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
        {displayEntries.length ? (
          <ol className="ml-2 border-l-2 border-slate-200 pl-5">
            {displayEntries.map((entry, index) => {
              const isLatest = index === displayEntries.length - 1;
              const history = entry.rawHistories[0];
              const evidenceImageUrl =
                typeof history.evidenceImageUrl === "string"
                  ? history.evidenceImageUrl.trim()
                  : "";
              const title = resolveTimelineTitle(entry);
              const supplementalText = entry.description || entry.note;
              
              const isAttentionNote = entry.sourceEventType === "DISPATCH_ATTENTION" || entry.sourceEventType === "PAYMENT_ATTENTION";
              const isFailure = entry.sourceEventType === "DELIVERY_FAILED";

              return (
                <li
                  key={`${order?.id || ""}:${entry.displayId}`}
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
                  {supplementalText && (
                    <p className="mt-0.5 text-sm text-slate-muted">
                      {supplementalText}
                    </p>
                  )}
                  {entry.affectedUnitCount > 1 && (
                    <p className="mt-1 text-xs text-slate-500">
                      {entry.affectedUnitCount} kiện hàng bị ảnh hưởng
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {formatDate(entry.createdAt)}
                  </p>
                  {evidenceImageUrl && (
                    <EvidenceImage
                      key={evidenceImageUrl}
                      src={evidenceImageUrl}
                      alt={`${isFailure ? "Ảnh hiện trường giao không thành công" : "Bằng chứng giao nhận (POD)"}${order?.orderCode ? ` của đơn ${order.orderCode}` : ""}: ${title}, ${formatDate(entry.createdAt)}`}
                    />
                  )}
                </li>
              );
              return (
                <li
                  key={`${order?.id || ""}:${entry.displayId}`}
                  className="relative pb-5 last:pb-0"
                >
                  <span
              const title = resolveTimelineTitle(entry);
              const supplementalText = entry.description || entry.note;
              
              const isAttentionNote = entry.sourceEventType === "DISPATCH_ATTENTION" || entry.sourceEventType === "PAYMENT_ATTENTION";
              const isFailure = entry.sourceEventType === "DELIVERY_FAILED";

              return (
                <li
                  key={`${order?.id || ""}:${entry.displayId}`}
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
                  {supplementalText && (
                    <p className="mt-0.5 text-sm text-slate-muted">
                      {supplementalText}
                    </p>
                  )}
                  {entry.affectedUnitCount > 1 && (
                    <p className="mt-1 text-xs text-slate-500">
                      {entry.affectedUnitCount} kiện hàng bị ảnh hưởng
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {formatDate(entry.createdAt)}
                  </p>
                  {evidenceImageUrl && (
                    <EvidenceImage
                      key={evidenceImageUrl}
                      src={evidenceImageUrl}
                      alt={`${isFailure ? "Ảnh hiện trường giao không thành công" : "Bằng chứng giao nhận (POD)"}${order?.orderCode ? ` của đơn ${order.orderCode}` : ""}: ${title}, ${formatDate(entry.createdAt)}`}
                    />
                  )}
                </li>
              );
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {formatDate(entry.createdAt)}
                  </p>
                  {evidenceImageUrl && (
                    <EvidenceImage
                      key={evidenceImageUrl}
                      src={evidenceImageUrl}
              const title = resolveTimelineTitle(entry);
              const supplementalText = entry.description || entry.note;
              
              const isAttentionNote = entry.sourceEventType === "DISPATCH_ATTENTION" || entry.sourceEventType === "PAYMENT_ATTENTION";
              const isFailure = entry.sourceEventType === "DELIVERY_FAILED";

              return (
                <li
                  key={`${order?.id || ""}:${entry.displayId}`}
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
                  {supplementalText && (
                    <p className="mt-0.5 text-sm text-slate-muted">
                      {supplementalText}
                    </p>
                  )}
                  {entry.affectedUnitCount > 1 && (
                    <p className="mt-1 text-xs text-slate-500">
                      {entry.affectedUnitCount} kiện hàng bị ảnh hưởng
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {formatDate(entry.createdAt)}
                  </p>
                  {evidenceImageUrl && (
                    <EvidenceImage
                      key={evidenceImageUrl}
                      src={evidenceImageUrl}
                      alt={`${isFailure ? "Ảnh hiện trường giao không thành công" : "Bằng chứng giao nhận (POD)"}${order?.orderCode ? ` của đơn ${order.orderCode}` : ""}: ${title}, ${formatDate(entry.createdAt)}`}
                    />
                  )}
                </li>
              );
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
