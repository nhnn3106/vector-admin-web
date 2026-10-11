'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { WarningOctagon, CheckCircle, SpinnerGap } from '@phosphor-icons/react';
import {
  useDismissPaymentReviewMutation,
  useGetPaymentReviewsQuery,
} from '@/store/api/paymentApi';
import type { PaymentTransaction } from '@/types/payment';

const formatMoney = (amount: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);

export default function PaymentReviewsPage() {
  const { data: reviews = [], isLoading, isFetching, refetch } = useGetPaymentReviewsQuery();
  const [dismissReview, { isLoading: isDismissing }] = useDismissPaymentReviewMutation();
  const [selected, setSelected] = useState<PaymentTransaction | null>(null);
  const [reason, setReason] = useState('');

  const submitDismissal = async () => {
    if (!selected || !reason.trim()) {
      toast.error('Vui lòng nhập lý do đối soát.');
      return;
    }
    try {
      await dismissReview({ id: selected.id, reason: reason.trim() }).unwrap();
      toast.success('Đã đóng giao dịch cần đối soát; không thay đổi số dư ví.');
      setSelected(null);
      setReason('');
    } catch (error: any) {
      toast.error(error?.data?.message || 'Không thể cập nhật giao dịch.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Giao dịch cần đối soát</h1>
          <p className="mt-1 text-sm text-slate-500">Chuyển khoản Sepay không khớp được giữ riêng; thao tác đóng không tự ghi có vào bất kỳ ví nào.</p>
        </div>
        <button onClick={() => refetch()} className="rounded-xl border px-3 py-2 text-sm font-semibold" disabled={isFetching}>
          {isFetching ? 'Đang tải…' : 'Làm mới'}
        </button>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
        <div className="flex items-center gap-2 font-bold"><WarningOctagon size={20} /> {reviews.length} giao dịch đang chờ</div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-slate-500"><SpinnerGap className="animate-spin" /> Đang tải…</div>
        ) : reviews.length === 0 ? (
          <div className="p-12 text-center text-slate-500"><CheckCircle size={38} className="mx-auto mb-2 text-emerald-500" />Không còn giao dịch cần đối soát.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reviews.map((review) => (
              <div key={review.id} className="grid gap-3 p-4 md:grid-cols-[1fr_1fr_auto] md:items-center">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{formatMoney(review.amount)}</p>
                  <p className="text-xs text-slate-500">Mã ngân hàng: {review.referenceCode || '—'}</p>
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  <p>{review.description || 'Chưa có mô tả'}</p>
                  <p className="mt-1 text-xs text-slate-400">{new Date(review.createdAt).toLocaleString('vi-VN')}</p>
                </div>
                <button onClick={() => setSelected(review)} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white dark:bg-white dark:text-slate-900">Đóng đối soát</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <h2 className="text-lg font-black">Đóng giao dịch #{selected.id}</h2>
            <p className="mt-1 text-sm text-slate-500">Ghi nhận đã kiểm tra và không ghi có. Quyết định cùng tài khoản reviewer sẽ được lưu trong mô tả giao dịch.</p>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={160} rows={4} className="mt-4 w-full rounded-xl border border-slate-300 bg-transparent p-3 text-sm outline-none focus:ring-2 focus:ring-violet-500" placeholder="Lý do đóng đối soát…" />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => { setSelected(null); setReason(''); }} className="rounded-xl border px-4 py-2 text-sm font-semibold">Huỷ</button>
              <button onClick={submitDismissal} disabled={isDismissing} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{isDismissing ? 'Đang lưu…' : 'Xác nhận đóng'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
