'use client';

import React from 'react';
import { Phone } from 'lucide-react';
import { useCall } from './CallProvider';
import { tr } from '@/i18n/runtime';

interface OrderCallButtonProps {
  orderId: string;
  orderCode?: string;
  /** Tên tài xế khi đơn chỉ có một tài xế; đơn tách kiện thì chuông mọi tài xế, ai nghe trước thì giữ máy. */
  driverName?: string | null;
}

/** Nút gọi thoại trong app cho tài xế của đơn; ẩn khi trang không có CallProvider. */
export function OrderCallButton({ orderId, orderCode, driverName }: OrderCallButtonProps) {
  const call = useCall();
  if (!call) return null;

  const isBusy = call.state.phase !== 'idle' && call.state.phase !== 'ended';
  return (
    <button
      type="button"
      onClick={() => call.startCall(orderId, orderCode, driverName)}
      disabled={isBusy}
      className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Phone size={18} />
      {isBusy && call.state.orderId === orderId ? tr('ui.call.inCall') : tr('ui.call.callDriver')}
    </button>
  );
}
