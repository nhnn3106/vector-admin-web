'use client';

import React from 'react';
import { AlertTriangle, Banknote, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import {
  AssistantActionView,
  cancelAction,
  confirmAction,
  formatVnd,
  getAction,
  WithdrawalActionView,
} from '../../lib/assistant-actions';
import { tr } from '@/i18n/runtime';

const BADGE: Record<AssistantActionView['status'], { label: string; className: string }> = {
  PENDING: { label: tr('assistant.withdrawal.status.PENDING'), className: 'bg-white text-amber-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
  EXECUTING: { label: tr('assistant.withdrawal.status.EXECUTING'), className: 'bg-white text-blue-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-blue-400' },
  PARTIAL: { label: tr('assistant.withdrawal.status.PENDING'), className: 'bg-white text-amber-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
  DONE: { label: tr('assistant.withdrawal.status.DONE'), className: 'bg-white text-emerald-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400' },
  FAILED: { label: tr('assistant.withdrawal.status.FAILED'), className: 'bg-white text-red-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-red-400' },
  CANCELED: { label: tr('assistant.withdrawal.status.CANCELED'), className: 'bg-slate-100 text-slate-500 ring-slate-200' },
  EXPIRED: { label: tr('assistant.withdrawal.status.EXPIRED'), className: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

const digitsOf = (value: string) => value.replace(/\D/g, '');

/** Hiện số đang gõ theo dạng 1.250.000 để dễ soát. */
const groupDigits = (value: string) => {
  const digits = digitsOf(value).replace(/^0+(?=\d)/, '');
  return digits ? Number(digits).toLocaleString('vi-VN') : '';
};

/**
 * Thẻ lệnh rút tiền do trợ lý AI soạn. Vì liên quan tới tiền, người dùng phải
 * gõ lại đúng số tiền rút thì nút gửi mới bật (server cũng kiểm lại số này).
 */
export function WithdrawalActionCard({
  action,
  onChange,
}: {
  action: WithdrawalActionView;
  onChange: (action: AssistantActionView) => void;
}) {
  const [typed, setTyped] = React.useState('');
  const [busy, setBusy] = React.useState<'confirm' | 'cancel' | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const { preview, result } = action;
  const open = action.status === 'PENDING' || action.status === 'PARTIAL';
  const badge = BADGE[action.status];
  const matches = digitsOf(typed) !== '' && Number(digitsOf(typed)) === preview.amount;
  const canConfirm = open && matches && preview.blockers.length === 0 && !busy;

  const run = async (key: 'confirm' | 'cancel', work: () => Promise<AssistantActionView>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      onChange(await work());
    } catch (failure) {
      setError((failure as Error).message);
      getAction(action.id).then(onChange).catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
        <Banknote size={16} className="text-emerald-600" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{tr('assistant.withdrawal.title')}</p>
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${badge.className}`}>
          {badge.label}
        </span>
      </div>

      <div className="space-y-3 px-3.5 py-3 text-sm">
        <dl className="space-y-1 text-[13px]">
          <Row label={tr('assistant.withdrawal.amount')} value={formatVnd(preview.amount)} />
          <Row label={tr('assistant.withdrawal.fee')} value={`−${formatVnd(preview.fee)}`} />
          <Row label={tr('assistant.withdrawal.net')} value={formatVnd(preview.netAmount)} strong />
          <Row
            label={tr('assistant.withdrawal.account')}
            value={`${preview.bankAccount.bankName || preview.bankAccount.bankCode} •••• ${preview.bankAccount.accountEnding}`}
          />
          {preview.bankAccount.holder && <Row label={tr('assistant.withdrawal.holder')} value={preview.bankAccount.holder} />}
          {open && preview.walletAvailable !== null && (
            <>
              <Row label={tr('assistant.withdrawal.available')} value={formatVnd(preview.walletAvailable)} />
              <Row label={tr('assistant.withdrawal.after')} value={formatVnd(preview.balanceAfter)} />
            </>
          )}
        </dl>

        {open && preview.blockers.length > 0 && (
          <div className="rounded-xl bg-white px-3 py-2 text-xs text-amber-800 dark:bg-slate-900 dark:text-amber-200 border border-slate-200 dark:border-slate-700">
            <p className="mb-1 flex items-center gap-1.5 font-semibold">
              <AlertTriangle size={13} /> {tr('assistant.withdrawal.notSent')}
            </p>
            <ul className="space-y-0.5">
              {preview.blockers.map((blocker) => (
                <li key={blocker.code}>• {blocker.message}</li>
              ))}
            </ul>
          </div>
        )}

        {open && (
          <label className="block text-xs text-slate-600 dark:text-slate-300">
            {tr('assistant.withdrawal.retype')}
            <input
              inputMode="numeric"
              autoComplete="off"
              value={groupDigits(typed)}
              onChange={(event) => setTyped(digitsOf(event.target.value))}
              placeholder={preview.amount.toLocaleString('vi-VN')}
              aria-invalid={typed !== '' && !matches}
              className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums outline-none dark:bg-slate-800 ${
                typed !== '' && !matches
                  ? 'border-red-300 focus:border-red-400'
                  : 'border-slate-200 focus:border-blue-400 dark:border-slate-700'
              }`}
            />
            {typed !== '' && !matches && <span className="mt-1 block text-red-600">{tr('assistant.withdrawal.mismatch')}</span>}
          </label>
        )}

        {(action.error || error) && (
          <p className="rounded-xl bg-white px-3 py-2 text-xs text-red-700 dark:bg-slate-900 dark:text-red-300 border border-slate-200 dark:border-slate-700">
            {error ?? action.error}
          </p>
        )}

        {action.status === 'DONE' && result && (
          <p className="flex items-start gap-1.5 rounded-xl bg-white px-3 py-2 text-xs text-emerald-800 dark:bg-slate-900 dark:text-emerald-200 border border-slate-200 dark:border-slate-700">
            <CheckCircle2 size={13} className="mt-0.5 flex-shrink-0" />
            <span>
              {tr.rich('assistant.withdrawal.sent', { code: (chunks) => <span className="font-semibold">{chunks}</span>, requestCode: result.requestCode, net: formatVnd(result.netAmount) })}
              
            </span>
          </p>
        )}
        {action.status === 'CANCELED' && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <XCircle size={13} /> {tr('assistant.withdrawal.dismissed')}
          </p>
        )}
      </div>

      {open && (
        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/30">
          <button
            type="button"
            onClick={() => run('cancel', () => cancelAction(action.id))}
            disabled={!!busy}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 disabled:opacity-50 dark:hover:bg-slate-800"
          >
            {tr('assistant.withdrawal.dismiss')}
          </button>
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => run('confirm', () => confirmAction(action.id, { confirmAmount: digitsOf(typed) }))}
            disabled={!canConfirm}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
          >
            {busy === 'confirm' && <Loader2 size={13} className="animate-spin" />}
            {tr('assistant.withdrawal.submit')}
          </button>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>
      <dt>{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
