'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { authFetch } from '@/lib/authFetch';
import { hasDeliveredUnits } from '@/lib/order';

interface CancelOrderDialogProps {
  order: any;
  /** IAM id của người huỷ, ghi vào lịch sử đơn. */
  cancelledByUserId?: string;
  /** Nơi bấm huỷ — ghi vào lý do huỷ. */
  source: string;
  onClose: () => void;
  /** Đơn sau khi huỷ (response của API, đã kèm histories). */
  onCancelled: (updated: any) => void;
}

/**
 * Xác nhận huỷ đơn. Đơn đã giao được một phần thì chỉ huỷ các kiện chưa giao:
 * kiện chưa lấy bị huỷ, kiện đang trên xe hoàn về điểm lấy, kiện đã giao giữ
 * nguyên và tài xế đã giao được tất toán ngay (OrderServiceImpl.cancelOrder).
 */
export function CancelOrderDialog({ order, cancelledByUserId, source, onClose, onCancelled }: CancelOrderDialogProps) {
  const [isCancelling, setIsCancelling] = useState(false);
  const partial = hasDeliveredUnits(order);

  const handleConfirm = async () => {
    setIsCancelling(true);
    try {
      const params = new URLSearchParams({
        reason: partial
          ? `Doanh nghiệp huỷ các kiện chưa giao (${source})`
          : `Huỷ bởi doanh nghiệp (${source})`,
      });
      if (cancelledByUserId) params.set('cancelledByUserId', cancelledByUserId);
      const res = await authFetch(`/api/v1/orders/${order.id}/cancel?${params.toString()}`, { method: 'POST' });
      const result = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(result?.message || 'Không thể huỷ đơn hàng.');
      }
      toast.success(partial
        ? `Đã huỷ các kiện chưa giao của đơn ${order.orderCode}.`
        : `Đã huỷ đơn ${order.orderCode}.`);
      onCancelled(result?.data);
      onClose();
    } catch (error: any) {
      toast.error(error.message || 'Không thể huỷ đơn hàng.');
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={() => {
        if (!isCancelling) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-2xl border border-white/70 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-red-600">
          {partial ? 'Huỷ kiện chưa giao' : 'Huỷ đơn hàng'}
        </p>
        <h2 className="mt-2 text-lg font-bold tracking-tight text-slate-900">
          {partial ? `Huỷ các kiện chưa giao của ${order.orderCode}?` : `Huỷ đơn ${order.orderCode}?`}
        </h2>
        {partial ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
            <li>Kiện đã giao giữ nguyên; tài xế đã giao được thanh toán ngay.</li>
            <li>Kiện chưa lấy sẽ bị huỷ. Kiện đang trên xe được hoàn về điểm lấy.</li>
            <li>Đơn trả trước (PREPAID): phí ship của các kiện chưa lên xe được hoàn vào ví.</li>
          </ul>
        ) : (
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Đơn sẽ chuyển sang trạng thái Đã huỷ. Nếu đã đặt trước (PREPAID), phí ship đang giữ sẽ được hoàn lại vào ví ngay. Hành động này không thể hoàn tác.
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isCancelling}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition-all duration-200 hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isCancelling}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-red-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isCancelling ? 'Đang huỷ...' : partial ? 'Xác nhận huỷ kiện' : 'Xác nhận huỷ đơn'}
          </button>
        </div>
      </section>
    </div>
  );
}
