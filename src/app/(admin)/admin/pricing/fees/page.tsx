'use client';

import { PageLayout } from '../../../../../components/layout/PageLayout';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  ArrowCounterClockwise,
  BellRinging,
  CalendarCheck,
  CheckCircle,
  CircleNotch,
  ClockCounterClockwise,
  Info,
  PencilSimple,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import { authFetch } from '../../../../../lib/authFetch';
import { PricingTabs } from '../../../../../components/pricing/PricingTabs';
import { tr } from '@/i18n/runtime';

/*
 * Ưu đãi & phí theo hạng (order-service, /api/v1/tiers/fee-policy/admin): giảm
 * cước doanh nghiệp, phí nền tảng tài xế theo hạng và phí hoàn hàng. Cùng luật với
 * bảng giá cước: mặc định chỉ xem, "Sửa" → "Xác nhận sửa" → hẹn ngày áp dụng
 * ≥ hôm nay + 30 ngày, lý do bắt buộc, DN và tài xế được báo (chuông, đẩy; email làm sau).
 * Đơn tạo trước ngày áp dụng giữ mức cũ, kể cả khi giao / hoàn sau đó.
 */

const API = '/api/v1/tiers/fee-policy/admin';
const TIERS = ['DONG', 'BAC', 'VANG', 'KIM_CUONG'] as const;
type Tier = (typeof TIERS)[number];
const TIER_LABELS: Record<Tier, string> = { DONG: tr('enums.tier.DONG'), BAC: tr('enums.tier.BAC'), VANG: tr('enums.tier.VANG'), KIM_CUONG: tr('enums.tier.KIM_CUONG') };

type Policy = {
  enterpriseDiscountRates: Record<Tier, number>;
  driverPlatformFeeRates: Record<Tier, number>;
  returnFeeRate: number;
};
type Change = { field: string; label: string; before: number; after: number };
type Schedule = {
  id: string;
  action: 'UPDATE' | 'RESET';
  status: 'SCHEDULED' | 'APPLIED' | 'CANCELED';
  effectiveAt: string;
  reason: string;
  policy: Policy;
  changes: Change[];
  warnings: string[];
  createdByName: string | null;
  createdAt: string;
  cancelReason: string | null;
  canceledByName: string | null;
  appliedAt: string | null;
  notices: Record<string, string>;
};
type State = {
  effective: Policy;
  defaults: Policy;
  warnings: string[];
  pending: Schedule | null;
  version: number;
  noticeDays: number;
  reminderDays: number;
  minimumEffectiveAt: string;
};
type Draft = { discounts: Record<Tier, string>; fees: Record<Tier, string>; returnFee: string };

const VN = 'Asia/Ho_Chi_Minh';
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: VN });
const dateTime = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('vi-VN') : '—');
const vnDate = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: VN });
const daysUntil = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
const pct = (rate: number) => `${Number((rate * 100).toFixed(2)).toLocaleString('vi-VN')}%`;
const toInput = (rate: number) => String(Number((rate * 100).toFixed(2)));

const toDraft = (policy: Policy): Draft => ({
  discounts: Object.fromEntries(TIERS.map((t) => [t, toInput(policy.enterpriseDiscountRates[t])])) as Record<Tier, string>,
  fees: Object.fromEntries(TIERS.map((t) => [t, toInput(policy.driverPlatformFeeRates[t])])) as Record<Tier, string>,
  returnFee: toInput(policy.returnFeeRate),
});

const parsePercent = (text: string): number | null => {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Number((Number(normalized) / 100).toFixed(4));
};

/** Bản nháp (%) → chính sách (tỉ lệ); chỉ kiểm "đã nhập số chưa", luật thật do server kiểm. */
const fromDraft = (draft: Draft): { policy: Policy } | { error: string } => {
  const discounts = {} as Record<Tier, number>;
  const fees = {} as Record<Tier, number>;
  for (const tier of TIERS) {
    const discount = parsePercent(draft.discounts[tier]);
    if (discount === null) return { error: tr('adminFees.discountInvalid', { tier: TIER_LABELS[tier] }) };
    const fee = parsePercent(draft.fees[tier]);
    if (fee === null) return { error: tr('adminFees.feeInvalid', { tier: TIER_LABELS[tier] }) };
    discounts[tier] = discount;
    fees[tier] = fee;
  }
  const returnFee = parsePercent(draft.returnFee);
  if (returnFee === null) return { error: tr('adminFees.returnFeeInvalid') };
  return { policy: { enterpriseDiscountRates: discounts, driverPlatformFeeRates: fees, returnFeeRate: returnFee } };
};

/** Cùng thứ tự / nhãn với FeePolicy#diff ở server. */
const diff = (before: Policy, after: Policy): Change[] => {
  const changes: Change[] = [];
  for (const tier of TIERS) {
    if (before.enterpriseDiscountRates[tier] !== after.enterpriseDiscountRates[tier]) {
      changes.push({
        field: `enterpriseDiscountRates.${tier}`,
        label: tr('adminFees.discountLabel', { tier: TIER_LABELS[tier] }),
        before: before.enterpriseDiscountRates[tier],
        after: after.enterpriseDiscountRates[tier],
      });
    }
  }
  for (const tier of TIERS) {
    if (before.driverPlatformFeeRates[tier] !== after.driverPlatformFeeRates[tier]) {
      changes.push({
        field: `driverPlatformFeeRates.${tier}`,
        label: tr('adminFees.feeLabel', { tier: TIER_LABELS[tier] }),
        before: before.driverPlatformFeeRates[tier],
        after: after.driverPlatformFeeRates[tier],
      });
    }
  }
  if (before.returnFeeRate !== after.returnFeeRate) {
    changes.push({ field: 'returnFeeRate', label: tr('adminFees.returnFeeLabel'), before: before.returnFeeRate, after: after.returnFeeRate });
  }
  return changes;
};

const readError = async (response: Response) => {
  const body = await response.json().catch(() => null);
  if (body && typeof body.message === 'string') return body.message as string;
  if (response.status === 403) return tr('adminFees.superAdminOnly');
  return tr('adminPricing.serverError', { status: response.status });
};

const inputClass =
  'w-24 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-sm text-right tabular-nums outline-none focus:border-blue-500 disabled:opacity-80';

function ChangeList({ changes }: { changes: Change[] }) {
  if (changes.length === 0) return <p className="text-sm text-slate-500">{tr('adminFees.backToDefault')}</p>;
  return (
    <div className="space-y-1 text-sm">
      {changes.map((change) => (
        <div key={change.field}>
          <span className="font-semibold">{change.label}:</span>{' '}
          <span className="line-through opacity-70">{pct(change.before)}</span> → <b>{pct(change.after)}</b>
        </div>
      ))}
    </div>
  );
}

function Dialog({
  title,
  confirmLabel,
  busy,
  disabled,
  onCancel,
  onConfirm,
  children,
}: {
  title: string;
  confirmLabel: string;
  busy: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-slate-900 dark:text-white">{title}</h2>
          <button onClick={onCancel} className="p-1 rounded-lg text-slate-400 hover:text-slate-600" aria-label={tr('common.actions.close')}>
            <X size={20} />
          </button>
        </div>
        {children}
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onCancel} className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold">
            {tr('common.actions.back')}
          </button>
          <button
            onClick={onConfirm}
            disabled={busy || disabled}
            className="flex items-center gap-2 rounded-xl bg-blue-500 hover:bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy && <CircleNotch size={16} className="animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function FeePolicyAdminPage() {
  const [state, setState] = useState<State | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [history, setHistory] = useState<Schedule[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'save' | 'reset' | 'cancel' | 'discard' | null>(null);
  const [reason, setReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(async () => {
    const response = await authFetch(`${API}/history?limit=30`);
    if (response.ok) setHistory((await response.json()).data?.schedules ?? []);
  }, []);

  const load = useCallback(async () => {
    try {
      const response = await authFetch(API);
      if (!response.ok) {
        setLoadError(await readError(response));
        return;
      }
      const data = (await response.json()).data as State;
      setState(data);
      setDraft(toDraft(data.effective));
      setMode('view');
      setLoadError(null);
      await loadHistory();
    } catch {
      setLoadError(tr('adminPricing.noConnection'));
    }
  }, [loadHistory]);

  useEffect(() => {
    void load();
  }, [load]);

  const parsed = useMemo(() => (draft ? fromDraft(draft) : null), [draft]);
  const proposed = parsed && 'policy' in parsed ? parsed.policy : null;
  const localError = parsed && 'error' in parsed ? parsed.error : null;
  const changes = useMemo(() => (state && proposed ? diff(state.effective, proposed) : []), [state, proposed]);
  const resetChanges = state ? diff(state.effective, state.defaults) : [];
  const minimumDate = state ? vnDate(state.minimumEffectiveAt) : '';
  const reasonOk = reason.trim().length > 0;
  const dateOk = !!effectiveDate && effectiveDate >= minimumDate;

  const openSchedule = (kind: 'save' | 'reset') => {
    if (!state) return;
    setEffectiveDate(vnDate(state.minimumEffectiveAt));
    setReason('');
    setDialog(kind);
  };

  const startEditing = () => {
    if (!state) return;
    setDraft(toDraft(state.pending?.policy ?? state.effective));
    setMode('edit');
  };

  const discard = () => {
    if (!state) return;
    setDraft(toDraft(state.effective));
    setMode('view');
    setDialog(null);
  };

  const submit = async () => {
    if (!state || !dialog || dialog === 'discard') return;
    setBusy(true);
    try {
      const response =
        dialog === 'cancel'
          ? await authFetch(`${API}/schedules/${state.pending?.id}/cancel`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ expectedVersion: state.version, reason: reason.trim() }),
            })
          : await authFetch(`${API}/schedules`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...(dialog === 'save' ? { policy: proposed } : { reset: true }),
                expectedVersion: state.version,
                reason: reason.trim(),
                effectiveAt: `${effectiveDate}T00:00:00+07:00`,
              }),
            });
      if (!response.ok) {
        toast.error(await readError(response), { duration: 6000 });
        if (response.status === 409) {
          setDialog(null);
          await load();
        }
        return;
      }
      const data = (await response.json()).data as { schedule: Schedule; state: State };
      setState(data.state);
      setDraft(toDraft(data.state.effective));
      setMode('view');
      setDialog(null);
      toast.success(
        dialog === 'cancel'
          ? tr('adminPricing.pendingCanceled')
          : tr('adminPricing.scheduled', { date: day(data.schedule.effectiveAt) }),
        { duration: 6000 },
      );
      await loadHistory();
      // Thông báo do job nền gửi ngay sau đó: tải lại để thẻ lịch chờ hiện "đã báo".
      setTimeout(() => void load(), 5000);
    } catch {
      toast.error(tr('adminPricing.noConnection'));
    } finally {
      setBusy(false);
    }
  };

  if (loadError && !state) {
    return (
      <div className="space-y-6">
        <PricingTabs />
        <div className="max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-rose-800 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-200">
          <div className="flex items-center gap-2 font-bold">
            <WarningOctagon size={22} /> {tr('adminFees.loadFailed')}
          </div>
          <p className="mt-2 text-sm">{loadError}</p>
        </div>
      </div>
    );
  }
  if (!state || !draft) {
    return (
      <div className="flex items-center justify-center gap-2 p-16 text-slate-500">
        <CircleNotch className="animate-spin" /> {tr('common.state.loadingEllipsis')}
      </div>
    );
  }

  const changedFields = new Set(changes.map((change) => change.field));
  const setDiscount = (tier: Tier, value: string) =>
    setDraft((current) => (current ? { ...current, discounts: { ...current.discounts, [tier]: value } } : current));
  const setFee = (tier: Tier, value: string) =>
    setDraft((current) => (current ? { ...current, fees: { ...current.fees, [tier]: value } } : current));
  const canSave = mode === 'edit' && !!proposed && changes.length > 0 && !localError;

  return (
    <PageLayout
      variant="admin"
      title={tr('ui.pricingTabs.tierFees')}
      description={tr('adminFees.description')}
      contentClassName="space-y-6"
      actions={
        <div className="flex gap-2 flex-shrink-0">
          {mode === 'view' ? (
            <>
              <button
                onClick={() => openSchedule('reset')}
                disabled={resetChanges.length === 0}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
              >
                <ArrowCounterClockwise size={16} /> {tr('adminPricing.restoreDefaults')}
              </button>
              <button
                onClick={startEditing}
                className="flex items-center gap-2 rounded-xl bg-blue-500 hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-slate-900/10"
              >
                <PencilSimple size={16} weight="bold" /> {tr('common.actions.edit')}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => (changes.length > 0 ? setDialog('discard') : discard())}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold"
              >
                {tr('common.actions.cancel')}
              </button>
              <button
                onClick={() => openSchedule('save')}
                disabled={!canSave}
                className="flex items-center gap-2 rounded-xl bg-blue-500 hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-slate-900/10 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle size={16} weight="bold" /> {tr('adminPricing.confirmEdit')}
              </button>
            </>
          )}
        </div>
      }
    >
      <PricingTabs />

      {state.pending && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-amber-900 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-100 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-base">
              <CalendarCheck size={22} />
              {tr('adminFees.pendingBanner', { date: day(state.pending.effectiveAt), days: daysUntil(state.pending.effectiveAt) })}
            </div>
            <button
              onClick={() => {
                setReason('');
                setDialog('cancel');
              }}
              disabled={mode === 'edit'}
              className="rounded-xl border border-amber-400 px-3 py-1.5 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-40"
            >
              {tr('adminPricing.cancelChange')}
            </button>
          </div>
          <ChangeList changes={state.pending.changes} />
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs opacity-90">
            <span>{tr('adminPricing.reason', { reason: state.pending.reason ?? '—' })}</span>
            <span>
              {tr('adminPricing.scheduledBy', { name: state.pending.createdByName || '—', time: dateTime(state.pending.createdAt) })}
            </span>
            <span className="flex items-center gap-1">
              <BellRinging size={14} />
              {state.pending.notices?.SCHEDULED
                ? tr('adminPricing.notifiedAt', { time: dateTime(state.pending.notices.SCHEDULED) })
                : tr('adminPricing.notifying')}
            </span>
          </div>
        </div>
      )}

      <div
        className={`flex gap-2 rounded-2xl border p-4 text-sm ${
          mode === 'edit'
            ? 'border-slate-200 bg-white text-blue-900 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-200'
            : 'border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
        }`}
      >
        {mode === 'edit' ? <PencilSimple size={20} className="flex-shrink-0" /> : <Info size={20} className="flex-shrink-0 text-slate-400" />}
        <span>
          {mode === 'edit' ? (
            <>
              {tr.rich('adminFees.editingNote', { days: state.noticeDays, b: (chunks) => <b>{chunks}</b> })}
              
              {state.pending && tr('adminPricing.replacePending')}
            </>
          ) : (
            <>
              {tr.rich('adminFees.viewingNote', { days: state.noticeDays, b: (chunks) => <b>{chunks}</b> })}
              
            </>
          )}
        </span>
      </div>

      {mode === 'edit' && localError && (
        <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-rose-800 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-200">
          <WarningOctagon size={20} className="flex-shrink-0" /> {localError}
        </div>
      )}
      {state.warnings.length > 0 && mode === 'view' && (
        <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-amber-900 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-200">
          <WarningOctagon size={20} className="flex-shrink-0" /> {state.warnings.join(' ')}
        </div>
      )}

      <fieldset
        disabled={mode === 'view'}
        className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 overflow-x-auto min-w-0"
      >
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="text-xs text-slate-400 bg-slate-50/50 dark:bg-slate-950/40">
            <tr>
              <th className="px-5 py-3">{tr('adminFees.col.tier')}</th>
              <th className="px-5 py-3">{tr('adminFees.col.discount')}</th>
              <th className="px-5 py-3">{tr('adminFees.col.fee')}</th>
              <th className="px-5 py-3 text-slate-400">{tr('adminFees.col.default')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {TIERS.map((tier) => (
              <tr key={tier}>
                <td className="px-5 py-3 font-semibold text-slate-700 dark:text-slate-200">{TIER_LABELS[tier]}</td>
                <td className="px-5 py-3">
                  <input
                    className={`${inputClass} ${changedFields.has(`enterpriseDiscountRates.${tier}`) ? 'border-amber-400' : ''}`}
                    inputMode="decimal"
                    aria-label={tr('adminFees.discountAria', { tier: TIER_LABELS[tier] })}
                    value={draft.discounts[tier]}
                    onChange={(event) => setDiscount(tier, event.target.value)}
                  />
                </td>
                <td className="px-5 py-3">
                  <input
                    className={`${inputClass} ${changedFields.has(`driverPlatformFeeRates.${tier}`) ? 'border-amber-400' : ''}`}
                    inputMode="decimal"
                    aria-label={tr('adminFees.feeAria', { tier: TIER_LABELS[tier] })}
                    value={draft.fees[tier]}
                    onChange={(event) => setFee(tier, event.target.value)}
                  />
                </td>
                <td className="px-5 py-3 text-xs text-slate-400">
                  {pct(state.defaults.enterpriseDiscountRates[tier])} / {pct(state.defaults.driverPlatformFeeRates[tier])}
                </td>
              </tr>
            ))}
            <tr>
              <td className="px-5 py-3 font-semibold text-slate-700 dark:text-slate-200">{tr('adminFees.returnFee')}</td>
              <td className="px-5 py-3" colSpan={2}>
                <div className="flex items-center gap-3">
                  <input
                    className={`${inputClass} ${changedFields.has('returnFeeRate') ? 'border-amber-400' : ''}`}
                    inputMode="decimal"
                    aria-label={tr('adminFees.returnFee')}
                    value={draft.returnFee}
                    onChange={(event) => setDraft((current) => (current ? { ...current, returnFee: event.target.value } : current))}
                  />
                  <span className="text-xs text-slate-500">{tr('adminFees.returnFeeNote')}</span>
                </div>
              </td>
              <td className="px-5 py-3 text-xs text-slate-400">{pct(state.defaults.returnFeeRate)}</td>
            </tr>
          </tbody>
        </table>
        <p className="px-5 py-3 text-xs text-slate-400 border-t border-slate-100 dark:border-slate-800/60">
          {tr('adminFees.rules')}
        </p>
      </fieldset>

      <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-200/60 dark:border-slate-800/60">
          <ClockCounterClockwise size={20} className="text-slate-400" />
          <h3 className="font-bold text-slate-800 dark:text-slate-100">{tr('adminFees.schedule')}</h3>
        </div>
        {history.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{tr('adminFees.scheduleEmpty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 bg-slate-50/50 dark:bg-slate-950/40">
                <tr>
                  <th className="px-5 py-3">{tr('adminFees.col.scheduledAt')}</th>
                  <th className="px-5 py-3">{tr('adminFees.col.effective')}</th>
                  <th className="px-5 py-3">{tr('adminPromotions.col.status')}</th>
                  <th className="px-5 py-3">{tr('adminFees.col.changes')}</th>
                  <th className="px-5 py-3">{tr('adminPricing.col.reason')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 align-top">
                {history.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {dateTime(entry.createdAt)}
                      <div className="text-[11px] text-slate-400">{entry.createdByName || '—'}</div>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">{day(entry.effectiveAt)}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          entry.status === 'SCHEDULED'
                            ? 'bg-white text-amber-800 dark:bg-slate-900 dark:text-amber-300 border border-slate-200 dark:border-slate-700'
                            : entry.status === 'APPLIED'
                              ? 'bg-white text-blue-700 dark:bg-slate-900 dark:text-blue-300 border border-slate-200 dark:border-slate-700'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {entry.status === 'SCHEDULED' ? tr('adminFees.status.SCHEDULED') : entry.status === 'APPLIED' ? tr('adminPricing.action.UPDATE') : tr('adminFees.status.CANCELED')}
                      </span>
                      {entry.status === 'CANCELED' && entry.cancelReason && (
                        <div className="mt-1 text-[11px] text-slate-400 max-w-[14rem]">{entry.cancelReason}</div>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <ChangeList changes={entry.changes} />
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{entry.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(dialog === 'save' || dialog === 'reset') && (
        <Dialog
          title={dialog === 'save' ? tr('adminFees.confirmSaveTitle') : tr('adminFees.confirmResetTitle')}
          confirmLabel={tr('adminPricing.confirmAndNotify')}
          busy={busy}
          disabled={!reasonOk || !dateOk}
          onCancel={() => setDialog(null)}
          onConfirm={() => void submit()}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr.rich('adminFees.reviewNote', { days: state.reminderDays, b: (chunks) => <b>{chunks}</b> })}
            
            {state.pending && tr('adminPricing.replacePending2')}
          </p>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <ChangeList changes={dialog === 'save' ? changes : resetChanges} />
          </div>
          {dialog === 'save' && proposed && (
            <WarningsPreview policy={proposed} />
          )}
          <label className="block text-xs font-semibold text-slate-500">
            {tr('adminPricing.effectiveLabel', { date: day(state.minimumEffectiveAt) })}
            <input
              type="date"
              value={effectiveDate}
              min={minimumDate}
              onChange={(event) => setEffectiveDate(event.target.value)}
              className={`mt-1 block w-[14rem] bg-slate-50 dark:bg-slate-950 border rounded-xl px-4 py-2.5 text-sm ${
                dateOk ? 'border-slate-200 dark:border-slate-800' : 'border-rose-400'
              }`}
            />
            {!dateOk && (
              <span className="mt-1 block text-rose-600">
                {tr('adminPricing.noticeRule', { days: state.noticeDays, date: day(state.minimumEffectiveAt) })}
              </span>
            )}
          </label>
          <label className="block text-xs font-semibold text-slate-500">
            {tr('adminPricing.reasonLabel')}
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-3 text-sm outline-none focus:border-blue-500"
              placeholder={tr('adminFees.reasonPlaceholder')}
            />
          </label>
          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-blue-900 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-100 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <BellRinging size={14} /> {tr('adminPricing.noticePreview')}
            </div>
            <div>
              <b>{tr('adminFees.noticeTitleLabel')}</b> {tr('adminFees.noticeTitleText')}{' '}
              {effectiveDate ? day(`${effectiveDate}T00:00:00+07:00`) : '…'}
            </div>
            <div>
              {tr.rich('adminFees.noticeBody', { reason: reasonOk ? tr('adminPricing.noticeReason', { reason: reason.trim() }) : '', b: (chunks) => <b>{chunks}</b> })}
              
              
            </div>
            <div>
              {tr.rich('adminPricing.noticeRecipients', { b: (chunks) => <b>{chunks}</b> })}
            </div>
          </div>
        </Dialog>
      )}

      {dialog === 'cancel' && state.pending && (
        <Dialog
          title={tr('adminPricing.cancelTitle', { date: day(state.pending.effectiveAt) })}
          confirmLabel={tr('adminPricing.cancelAndNotify')}
          busy={busy}
          disabled={!reasonOk}
          onCancel={() => setDialog(null)}
          onConfirm={() => void submit()}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr('adminFees.cancelBody')}
          </p>
          <label className="block text-xs font-semibold text-slate-500">
            {tr('adminPricing.cancelReasonLabel')}
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-3 text-sm outline-none focus:border-blue-500"
            />
          </label>
        </Dialog>
      )}

      {dialog === 'discard' && (
        <Dialog title={tr('adminPricing.discardTitle')} confirmLabel={tr('adminPricing.discard')} busy={false} onCancel={() => setDialog(null)} onConfirm={discard}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr('adminFees.discardBody', { count: changes.length })}
          </p>
        </Dialog>
      )}
    </PageLayout>
  );
}

/** Cảnh báo giống server (FeePolicyService.warnings): ưu đãi cao nhất vượt phí nền tảng thấp nhất. */
function WarningsPreview({ policy }: { policy: Policy }) {
  const maxDiscount = policy.enterpriseDiscountRates.KIM_CUONG;
  const minFee = policy.driverPlatformFeeRates.KIM_CUONG;
  if (maxDiscount <= minFee) return null;
  return (
    <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs text-amber-900 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-200">
      <WarningOctagon size={16} className="flex-shrink-0" />
      {tr('adminFees.marginWarning', { discount: pct(maxDiscount), fee: pct(minFee) })}
      
    </div>
  );
}
