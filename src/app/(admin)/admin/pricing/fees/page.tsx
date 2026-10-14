'use client';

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
  Percent,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import { authFetch } from '../../../../../lib/authFetch';
import { PricingTabs } from '../../../../../components/pricing/PricingTabs';

/*
 * Ưu đãi & phí theo hạng (order-service, /api/v1/tiers/fee-policy/admin): giảm
 * cước doanh nghiệp, phí nền tảng tài xế theo hạng và phí hoàn hàng. Cùng luật với
 * bảng giá cước: mặc định chỉ xem, "Sửa" → "Xác nhận sửa" → hẹn ngày áp dụng
 * ≥ hôm nay + 30 ngày, lý do bắt buộc, DN và tài xế được báo (chuông, đẩy, email).
 * Đơn tạo trước ngày áp dụng giữ mức cũ, kể cả khi giao / hoàn sau đó.
 */

const API = '/api/v1/tiers/fee-policy/admin';
const TIERS = ['DONG', 'BAC', 'VANG', 'KIM_CUONG'] as const;
type Tier = (typeof TIERS)[number];
const TIER_LABELS: Record<Tier, string> = { DONG: 'Đồng', BAC: 'Bạc', VANG: 'Vàng', KIM_CUONG: 'Kim cương' };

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
    if (discount === null) return { error: `Giảm cước hạng ${TIER_LABELS[tier]} phải là số %, tối đa 2 chữ số thập phân.` };
    const fee = parsePercent(draft.fees[tier]);
    if (fee === null) return { error: `Phí nền tảng hạng ${TIER_LABELS[tier]} phải là số %, tối đa 2 chữ số thập phân.` };
    discounts[tier] = discount;
    fees[tier] = fee;
  }
  const returnFee = parsePercent(draft.returnFee);
  if (returnFee === null) return { error: 'Phí hoàn hàng phải là số %.' };
  return { policy: { enterpriseDiscountRates: discounts, driverPlatformFeeRates: fees, returnFeeRate: returnFee } };
};

/** Cùng thứ tự / nhãn với FeePolicy#diff ở server. */
const diff = (before: Policy, after: Policy): Change[] => {
  const changes: Change[] = [];
  for (const tier of TIERS) {
    if (before.enterpriseDiscountRates[tier] !== after.enterpriseDiscountRates[tier]) {
      changes.push({
        field: `enterpriseDiscountRates.${tier}`,
        label: `Giảm cước doanh nghiệp hạng ${TIER_LABELS[tier]}`,
        before: before.enterpriseDiscountRates[tier],
        after: after.enterpriseDiscountRates[tier],
      });
    }
  }
  for (const tier of TIERS) {
    if (before.driverPlatformFeeRates[tier] !== after.driverPlatformFeeRates[tier]) {
      changes.push({
        field: `driverPlatformFeeRates.${tier}`,
        label: `Phí nền tảng tài xế hạng ${TIER_LABELS[tier]}`,
        before: before.driverPlatformFeeRates[tier],
        after: after.driverPlatformFeeRates[tier],
      });
    }
  }
  if (before.returnFeeRate !== after.returnFeeRate) {
    changes.push({ field: 'returnFeeRate', label: 'Phí hoàn hàng (đơn không giao được)', before: before.returnFeeRate, after: after.returnFeeRate });
  }
  return changes;
};

const readError = async (response: Response) => {
  const body = await response.json().catch(() => null);
  if (body && typeof body.message === 'string') return body.message as string;
  if (response.status === 403) return 'Chỉ quản trị viên (SUPER_ADMIN) được sửa ưu đãi & phí.';
  return `Máy chủ trả lỗi ${response.status}.`;
};

const inputClass =
  'w-24 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-sm text-right font-mono outline-none focus:border-blue-500 disabled:opacity-80';

function ChangeList({ changes }: { changes: Change[] }) {
  if (changes.length === 0) return <p className="text-sm text-slate-500">Quay về mức mặc định.</p>;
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
          <button onClick={onCancel} className="p-1 rounded-lg text-slate-400 hover:text-slate-600" aria-label="Đóng">
            <X size={20} />
          </button>
        </div>
        {children}
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onCancel} className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold">
            Quay lại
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
      setLoadError('Không kết nối được máy chủ.');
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
          ? 'Đã huỷ thay đổi đang chờ. Doanh nghiệp và tài xế sẽ nhận thông báo huỷ.'
          : `Đã hẹn thay đổi, áp dụng từ ${day(data.schedule.effectiveAt)}. Đang gửi thông báo cho doanh nghiệp và tài xế.`,
        { duration: 6000 },
      );
      await loadHistory();
      // Thông báo do job nền gửi ngay sau đó: tải lại để thẻ lịch chờ hiện "đã báo".
      setTimeout(() => void load(), 5000);
    } catch {
      toast.error('Không kết nối được máy chủ.');
    } finally {
      setBusy(false);
    }
  };

  if (loadError && !state) {
    return (
      <div className="space-y-6">
        <PricingTabs />
        <div className="max-w-xl rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          <div className="flex items-center gap-2 font-bold">
            <WarningOctagon size={22} /> Không mở được ưu đãi & phí theo hạng
          </div>
          <p className="mt-2 text-sm">{loadError}</p>
        </div>
      </div>
    );
  }
  if (!state || !draft) {
    return (
      <div className="flex items-center justify-center gap-2 p-16 text-slate-500">
        <CircleNotch className="animate-spin" /> Đang tải…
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
    <div className="space-y-6">
      <PricingTabs />
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-3">
            <Percent size={30} className="text-blue-500" />
            Ưu Đãi & Phí Theo Hạng
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1 max-w-3xl">
            Doanh nghiệp được giảm cước theo hạng; tài xế được trả trên cước gốc trừ phí nền tảng theo hạng; đơn giao thất bại
            vì không có người nhận thì doanh nghiệp trả thêm phí hoàn (tỉ lệ trên cước) cho tài xế. Mỗi đơn tính theo mức hiệu
            lực lúc đặt đơn.
          </p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          {mode === 'view' ? (
            <>
              <button
                onClick={() => openSchedule('reset')}
                disabled={resetChanges.length === 0}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
              >
                <ArrowCounterClockwise size={16} /> Khôi phục mặc định
              </button>
              <button
                onClick={startEditing}
                className="flex items-center gap-2 rounded-xl bg-blue-500 hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/10"
              >
                <PencilSimple size={16} weight="bold" /> Sửa
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => (changes.length > 0 ? setDialog('discard') : discard())}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold"
              >
                Huỷ
              </button>
              <button
                onClick={() => openSchedule('save')}
                disabled={!canSave}
                className="flex items-center gap-2 rounded-xl bg-blue-500 hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle size={16} weight="bold" /> Xác nhận sửa
              </button>
            </>
          )}
        </div>
      </div>

      {state.pending && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-100 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-base">
              <CalendarCheck size={22} />
              Thay đổi đang chờ: áp dụng từ 00:00 ngày {day(state.pending.effectiveAt)} (còn {daysUntil(state.pending.effectiveAt)} ngày)
            </div>
            <button
              onClick={() => {
                setReason('');
                setDialog('cancel');
              }}
              disabled={mode === 'edit'}
              className="rounded-xl border border-amber-400 px-3 py-1.5 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-40"
            >
              Huỷ thay đổi
            </button>
          </div>
          <ChangeList changes={state.pending.changes} />
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs opacity-90">
            <span>Lý do: {state.pending.reason}</span>
            <span>
              Người hẹn: {state.pending.createdByName || '—'} lúc {dateTime(state.pending.createdAt)}
            </span>
            <span className="flex items-center gap-1">
              <BellRinging size={14} />
              {state.pending.notices?.SCHEDULED
                ? `Đã báo DN + tài xế lúc ${dateTime(state.pending.notices.SCHEDULED)}`
                : 'Đang gửi thông báo…'}
            </span>
          </div>
        </div>
      )}

      <div
        className={`flex gap-2 rounded-2xl border p-4 text-sm ${
          mode === 'edit'
            ? 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200'
            : 'border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
        }`}
      >
        {mode === 'edit' ? <PencilSimple size={20} className="flex-shrink-0" /> : <Info size={20} className="flex-shrink-0 text-slate-400" />}
        <span>
          {mode === 'edit' ? (
            <>
              <b>Đang sửa.</b> Chưa có gì thay đổi cho tới khi bấm “Xác nhận sửa” và xác nhận lần nữa. Áp dụng sớm nhất sau{' '}
              {state.noticeDays} ngày.
              {state.pending && ' Xác nhận sẽ thay thế thay đổi đang chờ (có thông báo huỷ thay đổi cũ).'}
            </>
          ) : (
            <>
              Đang xem mức đang áp dụng. Bấm <b>Sửa</b> để soạn thay đổi; thay đổi phải báo trước ít nhất {state.noticeDays} ngày và
              được thông báo cho doanh nghiệp, tài xế qua chuông, thông báo đẩy và email.
            </>
          )}
        </span>
      </div>

      {mode === 'edit' && localError && (
        <div className="flex gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          <WarningOctagon size={20} className="flex-shrink-0" /> {localError}
        </div>
      )}
      {state.warnings.length > 0 && mode === 'view' && (
        <div className="flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <WarningOctagon size={20} className="flex-shrink-0" /> {state.warnings.join(' ')}
        </div>
      )}

      <fieldset
        disabled={mode === 'view'}
        className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 overflow-hidden min-w-0"
      >
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-slate-400 bg-slate-50/50 dark:bg-slate-950/40">
            <tr>
              <th className="px-5 py-3">Hạng</th>
              <th className="px-5 py-3">Giảm cước doanh nghiệp (%)</th>
              <th className="px-5 py-3">Phí nền tảng tài xế (%)</th>
              <th className="px-5 py-3 text-slate-400">Mặc định (giảm / phí)</th>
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
                    aria-label={`Giảm cước hạng ${TIER_LABELS[tier]}`}
                    value={draft.discounts[tier]}
                    onChange={(event) => setDiscount(tier, event.target.value)}
                  />
                </td>
                <td className="px-5 py-3">
                  <input
                    className={`${inputClass} ${changedFields.has(`driverPlatformFeeRates.${tier}`) ? 'border-amber-400' : ''}`}
                    inputMode="decimal"
                    aria-label={`Phí nền tảng hạng ${TIER_LABELS[tier]}`}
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
              <td className="px-5 py-3 font-semibold text-slate-700 dark:text-slate-200">Phí hoàn hàng</td>
              <td className="px-5 py-3" colSpan={2}>
                <div className="flex items-center gap-3">
                  <input
                    className={`${inputClass} ${changedFields.has('returnFeeRate') ? 'border-amber-400' : ''}`}
                    inputMode="decimal"
                    aria-label="Phí hoàn hàng"
                    value={draft.returnFee}
                    onChange={(event) => setDraft((current) => (current ? { ...current, returnFee: event.target.value } : current))}
                  />
                  <span className="text-xs text-slate-500">% cước, DN trả cho tài xế khi đơn hoàn vì không có người nhận</span>
                </div>
              </td>
              <td className="px-5 py-3 text-xs text-slate-400">{pct(state.defaults.returnFeeRate)}</td>
            </tr>
          </tbody>
        </table>
        <p className="px-5 py-3 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800/60">
          Luật: mỗi mức 0–30% (phí hoàn 0–100%); hạng cao giảm cước không thấp hơn và phí nền tảng không cao hơn hạng dưới.
        </p>
      </fieldset>

      <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-200/60 dark:border-slate-800/60">
          <ClockCounterClockwise size={20} className="text-slate-400" />
          <h3 className="font-bold text-slate-800 dark:text-slate-100">Lịch thay đổi</h3>
        </div>
        {history.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Chưa có thay đổi nào — đang dùng mức mặc định.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                <tr>
                  <th className="px-5 py-3">Hẹn lúc</th>
                  <th className="px-5 py-3">Áp dụng từ</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3">Thay đổi</th>
                  <th className="px-5 py-3">Lý do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 align-top">
                {history.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {dateTime(entry.createdAt)}
                      <div className="text-[10px] text-slate-400">{entry.createdByName || '—'}</div>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">{day(entry.effectiveAt)}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          entry.status === 'SCHEDULED'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : entry.status === 'APPLIED'
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {entry.status === 'SCHEDULED' ? 'Đang chờ' : entry.status === 'APPLIED' ? 'Đã áp dụng' : 'Đã huỷ'}
                      </span>
                      {entry.status === 'CANCELED' && entry.cancelReason && (
                        <div className="mt-1 text-[10px] text-slate-400 max-w-[14rem]">{entry.cancelReason}</div>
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
          title={dialog === 'save' ? 'Xác nhận sửa ưu đãi & phí' : 'Xác nhận khôi phục mức mặc định'}
          confirmLabel="Xác nhận và gửi thông báo"
          busy={busy}
          disabled={!reasonOk || !dateOk}
          onCancel={() => setDialog(null)}
          onConfirm={() => void submit()}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Kiểm tra lại từng mục. Sau khi xác nhận, mức <b>không đổi ngay</b> mà áp dụng cho đơn đặt từ ngày bạn chọn; doanh
            nghiệp và tài xế được báo ngay, nhắc lại {state.reminderDays} ngày trước và vào ngày áp dụng.
            {state.pending && ' Thay đổi đang chờ hiện tại sẽ bị huỷ và thay bằng thay đổi này.'}
          </p>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <ChangeList changes={dialog === 'save' ? changes : resetChanges} />
          </div>
          {dialog === 'save' && proposed && (
            <WarningsPreview policy={proposed} />
          )}
          <label className="block text-xs font-semibold text-slate-500">
            Ngày áp dụng (từ 00:00 giờ Việt Nam, sớm nhất {day(state.minimumEffectiveAt)})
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
                Phải báo trước ít nhất {state.noticeDays} ngày: chọn từ {day(state.minimumEffectiveAt)} trở đi.
              </span>
            )}
          </label>
          <label className="block text-xs font-semibold text-slate-500">
            Lý do thay đổi (bắt buộc, gửi kèm thông báo cho doanh nghiệp và tài xế)
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-3 text-sm outline-none focus:border-blue-500"
              placeholder="VD: Giảm phí nền tảng để giữ chân tài xế"
            />
          </label>
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <BellRinging size={14} /> Thông báo sẽ gửi (chuông, thông báo đẩy, email)
            </div>
            <div>
              <b>Tiêu đề:</b> Ưu đãi & phí theo hạng thay đổi từ{' '}
              {effectiveDate ? day(`${effectiveDate}T00:00:00+07:00`) : '…'}
            </div>
            <div>
              <b>Nội dung:</b> mọi mục cũ → mới ở trên{reasonOk ? `, lý do “${reason.trim()}”` : ''}, và mức của chính hạng người
              nhận: doanh nghiệp thấy mức giảm cước của hạng mình (ví dụ đơn 30.000đ trả bao nhiêu), tài xế thấy phí nền tảng của
              hạng mình (ví dụ chuyến 30.000đ nhận bao nhiêu); thêm phí hoàn nếu đổi.
            </div>
            <div>
              <b>Người nhận:</b> mọi doanh nghiệp không bị khoá và mọi tài xế đã duyệt hồ sơ.
            </div>
          </div>
        </Dialog>
      )}

      {dialog === 'cancel' && state.pending && (
        <Dialog
          title={`Huỷ thay đổi áp dụng từ ${day(state.pending.effectiveAt)}?`}
          confirmLabel="Huỷ thay đổi và gửi thông báo"
          busy={busy}
          disabled={!reasonOk}
          onCancel={() => setDialog(null)}
          onConfirm={() => void submit()}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Mức hiện hành giữ nguyên. Doanh nghiệp và tài xế đã được báo về thay đổi này sẽ nhận thông báo huỷ.
          </p>
          <label className="block text-xs font-semibold text-slate-500">
            Lý do huỷ (bắt buộc, gửi kèm thông báo)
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
        <Dialog title="Bỏ các chỉnh sửa chưa xác nhận?" confirmLabel="Bỏ chỉnh sửa" busy={false} onCancel={() => setDialog(null)} onConfirm={discard}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Bạn đã sửa {changes.length} mục. Mức đang áp dụng không bị ảnh hưởng.
          </p>
        </Dialog>
      )}
    </div>
  );
}

/** Cảnh báo giống server (FeePolicyService.warnings): ưu đãi cao nhất vượt phí nền tảng thấp nhất. */
function WarningsPreview({ policy }: { policy: Policy }) {
  const maxDiscount = policy.enterpriseDiscountRates.KIM_CUONG;
  const minFee = policy.driverPlatformFeeRates.KIM_CUONG;
  if (maxDiscount <= minFee) return null;
  return (
    <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
      <WarningOctagon size={16} className="flex-shrink-0" />
      Giảm cước cao nhất ({pct(maxDiscount)}) vượt phí nền tảng thấp nhất ({pct(minFee)}): đơn của DN hạng Kim cương giao bởi tài
      xế hạng Kim cương sẽ bị nâng phí nền tảng để nền tảng không lỗ (tài xế nhận ít hơn bảng). Vẫn lưu được.
    </div>
  );
}
