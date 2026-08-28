"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  MapPin,
  Navigation,
} from "lucide-react";

type DriverLocationEntry = {
  driverId: string;
  lat: number;
  lng: number;
  lastSeenAt?: string;
};

type DispatchAttention = {
  reason: string;
  timestamp?: string;
};

interface OrderProgressDetailsProps {
  order: any;
  driverLocations?: DriverLocationEntry[];
  showDriverLocation?: boolean;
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
  CANCELED: "Đơn đã hủy",
};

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
  driverLocations = [],
  showDriverLocation = true,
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
            {histories.map((history: any, index: number) => {
              const isLatest = index === histories.length - 1;
              return (
                <li
                  key={history.id || `${history.status}-${index}`}
                  className="relative pb-5 last:pb-0"
                >
                  <span
                    className={`absolute -left-[30px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white ${isLatest ? "bg-primary-600" : "bg-slate-300"}`}
                  >
                    {isLatest && (
                      <CheckCircle2 size={10} className="text-white" />
                    )}
                  </span>
                  <p className="text-sm font-semibold text-slate-heading">
                    {statusLabels[history.status] || history.status}
                  </p>
                  {history.description && (
                    <p className="mt-0.5 text-sm text-slate-muted">
                      {history.description}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {formatDate(history.createdAt || history.timestamp)}
                  </p>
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

      {showDriverLocation && (
        <div className="rounded-xl border border-border-strong/40 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-slate-heading">
            <Navigation size={18} className="text-emerald-600" />{" "}
            {driverLocations.length > 1
              ? "Vị trí các tài xế hiện tại"
              : "Vị trí tài xế hiện tại"}
          </h3>
          {driverLocations.length > 0 ? (
            <div className="space-y-2">
              {driverLocations.map((location) => (
                <div
                  key={location.driverId}
                  className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"
                >
                  <p className="font-semibold">Đang nhận tín hiệu vị trí</p>
                  <p className="mt-1 text-xs text-emerald-700">
                    Cập nhật: {formatDate(location.lastSeenAt)}
                  </p>
                  <a
                    className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-700 underline"
                    href={`https://www.google.com/maps?q=${location.lat},${location.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MapPin size={14} /> Mở vị trí trên bản đồ
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-muted">
              Chưa có vị trí tài xế mới trong 60 giây gần đây.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
