'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { Ban, CreditCard, RefreshCw, Truck, Wallet } from 'lucide-react';
import { authFetch } from '../../lib/authFetch';
import { tr } from '@/i18n/runtime';

const VND = new Intl.NumberFormat('vi-VN');

type Action = 'retry' | 'switch-to-cod' | 'cancel';

interface PendingPaymentPanelProps {
  order: any;
  onUpdated: (order: any) => void;
}

/**
 * Đơn trả trước (PREPAID) chưa giữ được cước vì ví không đủ tiền: doanh nghiệp
 * nạp thêm rồi thanh toán lại, đổi sang COD, hoặc huỷ đơn.
 */
export function PendingPaymentPanel({ order, onUpdated }: PendingPaymentPanelProps) {
  const [busy, setBusy] = useState<Action | null>(null);
  const [confirming, setConfirming] = useState<Action | null>(null);

  const fee = Number(order?.finalAmount ?? order?.shippingFee ?? 0);
  const declaredTotal = (order?.items || []).reduce(
    (sum: number, item: any) => sum + (Number(item.declaredValue) || 0) * (Number(item.quantity) || 0),
    0,
  );

  const run = async (action: Action) => {
    setBusy(action);
    try {
      const response = await authFetch(`/api/v1/orders/${order.id}/payment/${action}`, { method: 'POST' });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || tr('ui.pendingPayment.failed'));
      if (response.status === 202) toast(data?.message || tr('ui.pendingPayment.awaitingHold'));
      else toast.success(data?.message || tr('ui.pendingPayment.updated'));
      if (data?.data) onUpdated(data.data);
      setConfirming(null);
    } catch (error: any) {
      toast.error(error.message || tr('ui.pendingPayment.failed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="mb-1 flex items-center gap-2 font-semibold text-amber-900">
        <CreditCard className="h-5 w-5" /> {tr('ui.pendingPayment.title')}
      </h3>
      <p className="text-sm text-amber-800">
        {tr.rich('ui.pendingPayment.insufficient', { fee: VND.format(fee), b: (chunks) => <b>{chunks}</b> })}
        
      </p>

      {confirming === 'switch-to-cod' && (
        <div className="mt-3 rounded-xl border border-amber-300 bg-white p-3 text-sm text-slate-700">
          {tr.rich('ui.pendingPayment.codConfirm', { declared: VND.format(declaredTotal), fee: VND.format(fee), b: (chunks) => <b>{chunks}</b> })}
          
        </div>
      )}
      {confirming === 'cancel' && (
        <div className="mt-3 rounded-xl border border-red-200 bg-white p-3 text-sm text-slate-700">
          {tr('ui.pendingPayment.cancelConfirm')}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {confirming ? (
          <>
            <button
              onClick={() => run(confirming)}
              disabled={busy !== null}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                confirming === 'cancel' ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'
              }`}
            >
              {busy ? tr('common.state.processing') : confirming === 'cancel' ? tr('ui.pendingPayment.cancelOrder') : tr('ui.pendingPayment.switchToCod')}
            </button>
            <button
              onClick={() => setConfirming(null)}
              disabled={busy !== null}
              className="rounded-xl bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              {tr('common.actions.back')}
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => run('retry')}
              disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${busy === 'retry' ? 'animate-spin' : ''}`} />
              {tr('ui.pendingPayment.payAgain')}
            </button>
            <Link
              href="/dashboard/wallet"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-medium text-amber-800 hover:bg-slate-50 border border-slate-200"
            >
              <Wallet className="h-4 w-4" /> {tr('ui.pendingPayment.topUp')}
            </Link>
            <button
              onClick={() => setConfirming('switch-to-cod')}
              disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <Truck className="h-4 w-4" /> {tr('ui.pendingPayment.switchToCod')}
            </button>
            <button
              onClick={() => setConfirming('cancel')}
              disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-slate-50 border border-slate-200"
            >
              <Ban className="h-4 w-4" /> {tr('ui.pendingPayment.cancelOrder')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
