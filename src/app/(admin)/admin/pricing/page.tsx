'use client';

import { PageLayout } from '../../../../components/layout/PageLayout';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Plus,
  Trash,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import { authFetch } from '../../../../lib/authFetch';
import { PricingTabs } from '../../../../components/pricing/PricingTabs';
import { tr } from '@/i18n/runtime';

/*
 * Bảng giá cước do ai-routing-service tính (xem BaoCao mục 4.2.1 / 7.3).
 * API: /api/v1/pricing/admin/* — chỉ SUPER_ADMIN; gateway chuyển mọi đường
 * dẫn chứa /pricing sang ai-routing-service.
 *
 * Đổi giá phải hẹn trước: trang mặc định chỉ xem; bấm "Sửa" mới nhập được,
 * "Xác nhận sửa" mở hộp kiểm tra (cũ → mới, ngày áp dụng ≥ hôm nay + 30 ngày,
 * lý do bắt buộc) rồi mới tạo lịch thay đổi. Doanh nghiệp và tài xế được báo
 * ngay lúc hẹn, nhắc trước 7 ngày và lúc áp dụng (chuông, đẩy; email làm sau).
 *
 * Đổi giá chỉ áp dụng cho báo giá mới: order-service lưu từng báo giá (giữ
 * 10 phút) và số tiền trên đơn, nên đơn đã chốt giá không bị đổi.
 */

const API = '/api/v1/pricing/admin';

type PeakWindow = { startHour: number; endHour: number };
type DemandTier = { minDemandRatio: number; surcharge: number };
type RainTier = { minMmPerHour: number; surcharge: number };

type PricingTable = {
  baseFare: number;
  ratePerKm: number;
  expressMultiplier: number;
  peakHourMultiplier: number;
  peakWindows: PeakWindow[];
  demandTiers: DemandTier[];
  maxSurgeMultiplier: number;
  rainTiers: RainTier[];
};

type FieldKey = keyof PricingTable;

type Limits = {
  maxBaseFare: number;
  maxRatePerKm: number;
  minMultiplier: number;
  maxMultiplier: number;
  maxTierSurcharge: number;
  maxTiers: number;
  maxPeakWindows: number;
};

type HistoryChange = { field: FieldKey; label: string; before: unknown; after: unknown };

type Schedule = {
  id: string;
  action: 'UPDATE' | 'RESET';
  before: PricingTable;
  after: PricingTable;
  changes: HistoryChange[];
  effectiveAt: string;
  status: 'SCHEDULED' | 'APPLIED' | 'CANCELED';
  reason: string | null;
  createdByName: string | null;
  createdAt: string;
  notices: Record<string, string> | null;
};

type ConfigView = {
  effective: PricingTable;
  defaults: PricingTable;
  overridden: boolean;
  version: number;
  updatedBy: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
  overrideError: string | null;
  limits: Limits;
  pending: Schedule | null;
  noticeDays: number;
  reminderDays: number;
  minimumEffectiveAt: string;
};

type HistoryEntry = {
  id: number;
  action: 'UPDATE' | 'RESET' | 'SCHEDULE' | 'CANCEL';
  changedBy: string;
  changedByName: string | null;
  changedAt: string;
  reason: string | null;
  changes: HistoryChange[];
  effectiveAt?: string;
};

const HISTORY_ACTIONS: Record<HistoryEntry['action'], { label: string; className: string }> = {
  SCHEDULE: { label: tr('adminPricing.action.SCHEDULE'), className: 'bg-white text-amber-800 dark:bg-slate-900 dark:text-amber-300 border border-slate-200 dark:border-slate-700' },
  CANCEL: { label: tr('adminPricing.action.CANCEL'), className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  UPDATE: { label: tr('adminPricing.action.UPDATE'), className: 'bg-white text-blue-700 dark:bg-slate-900 dark:text-blue-300 border border-slate-200 dark:border-slate-700' },
  RESET: { label: tr('adminPricing.action.RESET'), className: 'bg-white text-blue-700 dark:bg-slate-900 dark:text-blue-300 border border-slate-200 dark:border-slate-700' },
};

type PriceBreakdown = {
  shippingFee: number;
  baseFare: number;
  distanceFee: number;
  serviceMultiplier: number;
  surgeMultiplier: number;
  isPeakTime: boolean;
  peakFee: number;
  rainFee: number;
  demandFee: number;
};

type PreviewRow = {
  current: PriceBreakdown;
  proposed: PriceBreakdown | null;
  difference: number | null;
};

type TierDraft = { threshold: string; percent: string };

type Draft = {
  baseFare: string;
  ratePerKm: string;
  expressMultiplier: string;
  peakHourMultiplier: string;
  maxSurgeMultiplier: string;
  peakWindows: PeakWindow[];
  demandTiers: TierDraft[];
  rainTiers: TierDraft[];
};

type ApiError = { message: string; field?: string | null };

const FIELD_LABELS: Record<FieldKey, string> = {
  baseFare: tr('adminPricing.field.baseFare'),
  ratePerKm: tr('adminPricing.field.ratePerKm'),
  expressMultiplier: tr('adminPricing.field.expressMultiplier'),
  peakHourMultiplier: tr('adminPricing.field.peakHourMultiplier'),
  peakWindows: tr('adminPricing.field.peakWindows'),
  demandTiers: tr('adminPricing.field.demandTiers'),
  maxSurgeMultiplier: tr('adminPricing.field.maxSurgeMultiplier'),
  rainTiers: tr('adminPricing.field.rainTiers'),
};

const FIELD_ORDER: FieldKey[] = [
  'baseFare',
  'ratePerKm',
  'expressMultiplier',
  'peakHourMultiplier',
  'peakWindows',
  'demandTiers',
  'maxSurgeMultiplier',
  'rainTiers',
];

const SCENARIOS = [
  { label: tr('adminPricing.scenario.normal'), hour: 11, rainMmPerHour: null, demandRatio: null },
  { label: tr('adminPricing.scenario.peak'), hour: 18, rainMmPerHour: null, demandRatio: null },
  { label: tr('adminPricing.scenario.rain'), hour: 11, rainMmPerHour: 4, demandRatio: null },
  { label: tr('adminPricing.scenario.all'), hour: 18, rainMmPerHour: 4, demandRatio: 2 },
] as const;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

// ---- định dạng ------------------------------------------------------------------

const formatVnd = (amount: number) => `${Math.round(amount).toLocaleString('vi-VN')}đ`;
const formatDecimal = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
const toPercent = (rate: number) => Number((rate * 100).toFixed(4));
const formatPercent = (rate: number) => `${formatDecimal(toPercent(rate))}%`;
const formatDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN') : '—');
const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const formatDay = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: VN_TIME_ZONE });
/** "2026-11-13T00:00:00+07:00" → "2026-11-13" (ngày theo giờ VN, cho ô chọn ngày). */
const vnDateOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: VN_TIME_ZONE });
const daysUntil = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
const formatVndInput = (raw: string) => {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits ? Number(digits).toLocaleString('vi-VN') : '';
};

const parseVnd = (text: string): number | null => {
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits) : null;
};

const parseDecimal = (text: string): number | null => {
  const normalized = text.trim().replace(',', '.');
  if (!normalized || !/^-?\d*\.?\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
};

const formatFieldValue = (field: FieldKey, value: unknown): string => {
  if (value === null || value === undefined) return '—';
  if (field === 'baseFare' || field === 'ratePerKm') {
    return typeof value === 'number' ? formatVnd(value) + (field === 'ratePerKm' ? '/km' : '') : String(value);
  }
  if (field === 'expressMultiplier' || field === 'peakHourMultiplier' || field === 'maxSurgeMultiplier') {
    return typeof value === 'number' ? `×${formatDecimal(value)}` : String(value);
  }
  if (!Array.isArray(value)) return String(value);
  if (value.length === 0) return tr('adminPricing.off');
  if (field === 'peakWindows') {
    return (value as PeakWindow[]).map((window) => `${window.startHour}–${window.endHour}h`).join(', ');
  }
  if (field === 'demandTiers') {
    return (value as DemandTier[])
      .map((tier) => `≥${formatDecimal(tier.minDemandRatio)}: +${formatPercent(tier.surcharge)}`)
      .join(' · ');
  }
  return (value as RainTier[])
    .map((tier) => `≥${formatDecimal(tier.minMmPerHour)} mm/h: +${formatPercent(tier.surcharge)}`)
    .join(' · ');
};

// ---- bản nháp ↔ bảng giá -----------------------------------------------------------

const toDraft = (table: PricingTable): Draft => ({
  baseFare: formatVndInput(String(table.baseFare)),
  ratePerKm: formatVndInput(String(table.ratePerKm)),
  expressMultiplier: String(table.expressMultiplier),
  peakHourMultiplier: String(table.peakHourMultiplier),
  maxSurgeMultiplier: String(table.maxSurgeMultiplier),
  peakWindows: table.peakWindows.map((window) => ({ ...window })),
  demandTiers: table.demandTiers.map((tier) => ({
    threshold: String(tier.minDemandRatio),
    percent: String(toPercent(tier.surcharge)),
  })),
  rainTiers: table.rainTiers.map((tier) => ({
    threshold: String(tier.minMmPerHour),
    percent: String(toPercent(tier.surcharge)),
  })),
});

/** Bản nháp → JSON gửi server; chỉ kiểm "đã nhập số chưa", luật thật do server kiểm. */
const fromDraft = (draft: Draft): { table: PricingTable } | { error: ApiError } => {
  const baseFare = parseVnd(draft.baseFare);
  if (baseFare === null) return { error: { message: tr('adminPricing.baseFareMissing'), field: 'baseFare' } };
  const ratePerKm = parseVnd(draft.ratePerKm);
  if (ratePerKm === null) return { error: { message: tr('adminPricing.ratePerKmMissing'), field: 'ratePerKm' } };

  const multipliers: Array<['expressMultiplier' | 'peakHourMultiplier' | 'maxSurgeMultiplier', string]> = [
    ['expressMultiplier', draft.expressMultiplier],
    ['peakHourMultiplier', draft.peakHourMultiplier],
    ['maxSurgeMultiplier', draft.maxSurgeMultiplier],
  ];
  const parsed: Partial<Record<FieldKey, number>> = {};
  for (const [field, text] of multipliers) {
    const value = parseDecimal(text);
    if (value === null) return { error: { message: tr('adminPricing.mustBeNumber', { field: FIELD_LABELS[field] }), field } };
    parsed[field] = value;
  }

  const tiers = (rows: TierDraft[], field: 'demandTiers' | 'rainTiers') => {
    const result: Array<{ threshold: number; surcharge: number }> = [];
    for (const row of rows) {
      const threshold = parseDecimal(row.threshold);
      const percent = parseDecimal(row.percent);
      if (threshold === null || percent === null) {
        return { error: { message: tr('adminPricing.tierIncomplete', { field: FIELD_LABELS[field] }), field } };
      }
      result.push({ threshold, surcharge: Number((percent / 100).toFixed(6)) });
    }
    return { result };
  };
  const demand = tiers(draft.demandTiers, 'demandTiers');
  if ('error' in demand) return { error: demand.error as ApiError };
  const rain = tiers(draft.rainTiers, 'rainTiers');
  if ('error' in rain) return { error: rain.error as ApiError };

  return {
    table: {
      baseFare,
      ratePerKm,
      expressMultiplier: parsed.expressMultiplier as number,
      peakHourMultiplier: parsed.peakHourMultiplier as number,
      peakWindows: draft.peakWindows.map((window) => ({ ...window })),
      demandTiers: demand.result.map((tier) => ({ minDemandRatio: tier.threshold, surcharge: tier.surcharge })),
      maxSurgeMultiplier: parsed.maxSurgeMultiplier as number,
      rainTiers: rain.result.map((tier) => ({ minMmPerHour: tier.threshold, surcharge: tier.surcharge })),
    },
  };
};

const diffTables = (before: PricingTable, after: PricingTable) =>
  FIELD_ORDER.filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field])).map((field) => ({
    field,
    before: before[field],
    after: after[field],
  }));

const readError = async (response: Response): Promise<ApiError> => {
  const body = await response.json().catch(() => null);
  const detail = body?.detail;
  if (typeof detail === 'string') return { message: detail };
  if (detail && typeof detail.message === 'string') return { message: detail.message, field: detail.field };
  if (response.status === 403) return { message: tr('adminPricing.superAdminOnly') };
  return { message: tr('adminPricing.serverError', { status: response.status }) };
};

// ---- giao diện -----------------------------------------------------------------

const inputClass =
  'w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors tabular-nums';

function Section({
  title,
  hint,
  invalid,
  children,
}: {
  title: string;
  hint: React.ReactNode;
  invalid?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 space-y-3 bg-white dark:bg-slate-900 ${
        invalid ? 'border-rose-400 ring-2 ring-rose-400/30' : 'border-slate-200/60 dark:border-slate-800/60'
      }`}
    >
      <div>
        <h3 className="font-bold text-slate-800 dark:text-slate-100">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function TierEditor({
  rows,
  thresholdLabel,
  maxRows,
  onChange,
}: {
  rows: TierDraft[];
  thresholdLabel: string;
  maxRows: number;
  onChange: (rows: TierDraft[]) => void;
}) {
  const update = (index: number, patch: Partial<TierDraft>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  return (
    <div className="space-y-2">
      {rows.length === 0 && <p className="text-xs italic text-slate-400">{tr('adminPricing.noTiers')}</p>}
      {rows.map((row, index) => (
        <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
          <label className="text-xs text-slate-500">
            {thresholdLabel} ≥
            <input
              className={inputClass}
              inputMode="decimal"
              value={row.threshold}
              onChange={(event) => update(index, { threshold: event.target.value })}
            />
          </label>
          <label className="text-xs text-slate-500">
            {tr('adminPricing.surchargePercent')}
            <input
              className={inputClass}
              inputMode="decimal"
              value={row.percent}
              onChange={(event) => update(index, { percent: event.target.value })}
            />
          </label>
          <button
            type="button"
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
            className="mt-4 p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={tr('adminPricing.removeTier')}
            title={tr('adminPricing.removeTier')}
          >
            <Trash size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={rows.length >= maxRows}
        onClick={() => onChange([...rows, { threshold: '', percent: '' }])}
        className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 disabled:opacity-40"
      >
        <Plus size={14} weight="bold" /> {tr('adminPricing.addTier')}
      </button>
    </div>
  );
}

function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busy,
  disabled = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  busy: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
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

const LOCKED_PRICE_NOTE = (
  <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-amber-900 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-200">
    <Info size={20} className="flex-shrink-0 mt-0.5" />
    <span>
      {tr.rich('adminPricing.scheduleNote', { b: (chunks) => <b>{chunks}</b> })}
      
    </span>
  </div>
);

export default function PricingAdminPage() {
  const [view, setView] = useState<ConfigView | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [serverError, setServerError] = useState<ApiError | null>(null);

  const [distanceKm, setDistanceKm] = useState('8');
  const [serviceType, setServiceType] = useState<'STANDARD' | 'EXPRESS'>('STANDARD');
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const previewRequest = useRef(0);

  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [dialog, setDialog] = useState<'save' | 'reset' | 'cancel' | 'discard' | null>(null);
  const [reason, setReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadHistory = useCallback(async () => {
    const response = await authFetch(`${API}/history?limit=50`);
    if (response.ok) {
      const body = await response.json();
      setHistory(body.data || []);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await authFetch(`${API}/config`);
      if (!response.ok) {
        setLoadError(await readError(response));
        return;
      }
      const body = await response.json();
      const data = body.data as ConfigView;
      setView(data);
      setDraft(toDraft(data.effective));
      setMode('view');
      setServerError(null);
      setLoadError(null);
      await loadHistory();
    } catch {
      setLoadError({ message: tr('adminPricing.noConnection') });
    } finally {
      setIsLoading(false);
    }
  }, [loadHistory]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const parsedDraft = useMemo(() => (draft ? fromDraft(draft) : null), [draft]);
  const proposed = parsedDraft && 'table' in parsedDraft ? parsedDraft.table : null;
  const localError = parsedDraft && 'error' in parsedDraft ? parsedDraft.error : null;
  const changes = useMemo(
    () => (view && proposed ? diffTables(view.effective, proposed) : []),
    [view, proposed],
  );
  const proposedKey = proposed ? JSON.stringify(proposed) : '';

  // Xem trước (và để server kiểm luôn bảng giá đang nháp) sau khi ngừng gõ một chút.
  useEffect(() => {
    if (!view) return;
    const distance = parseDecimal(distanceKm);
    if (distance === null || distance <= 0 || distance > 1000) return;
    const requestId = ++previewRequest.current;
    const timer = setTimeout(async () => {
      setIsPreviewing(true);
      try {
        const response = await authFetch(`${API}/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            config: proposedKey ? JSON.parse(proposedKey) : null,
            samples: SCENARIOS.map((scenario) => ({
              distanceKm: distance,
              serviceType,
              hour: scenario.hour,
              rainMmPerHour: scenario.rainMmPerHour,
              demandRatio: scenario.demandRatio,
            })),
          }),
        });
        if (requestId !== previewRequest.current) return;
        if (response.ok) {
          const body = await response.json();
          setPreview(body.data.rows);
          setServerError(null);
        } else if (response.status === 400) {
          setServerError(await readError(response));
          setPreview(null);
        }
      } finally {
        if (requestId === previewRequest.current) setIsPreviewing(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [view, proposedKey, distanceKm, serviceType]);

  const validationError = localError || serverError;
  const canSave =
    mode === 'edit' && !!view && !!proposed && changes.length > 0 && !validationError && !isPreviewing;

  const closeDialog = () => {
    setDialog(null);
    setReason('');
  };

  const openSchedule = (kind: 'save' | 'reset') => {
    if (!view) return;
    setEffectiveDate(vnDateOf(view.minimumEffectiveAt));
    setReason('');
    setDialog(kind);
  };

  const startEditing = () => {
    if (!view) return;
    // Có lịch đang chờ thì sửa tiếp từ bảng giá đã hẹn, không bắt nhập lại từ đầu.
    setDraft(toDraft(view.pending?.after ?? view.effective));
    setServerError(null);
    setMode('edit');
  };

  const discardEditing = () => {
    if (!view) return;
    setDraft(toDraft(view.effective));
    setServerError(null);
    setMode('view');
    closeDialog();
  };

  const refreshPending = async () => {
    const response = await authFetch(`${API}/config`);
    if (!response.ok) return;
    const body = await response.json();
    const data = body.data as ConfigView;
    // Chỉ cập nhật phần trạng thái; không đụng bản nháp nếu admin đã bấm Sửa tiếp.
    setView((current) => (current && current.version === data.version ? data : current));
  };

  const minimumDate = view ? vnDateOf(view.minimumEffectiveAt) : '';
  const reasonOk = reason.trim().length > 0;
  const dateOk = !!effectiveDate && effectiveDate >= minimumDate;

  const submit = async () => {
    if (!view || !dialog || dialog === 'discard') return;
    setIsSubmitting(true);
    try {
      const response =
        dialog === 'cancel'
          ? await authFetch(`${API}/schedules/${view.pending?.id}/cancel`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ expectedVersion: view.version, reason: reason.trim() }),
            })
          : await authFetch(`${API}/schedules`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...(dialog === 'save' ? { config: proposed } : { reset: true }),
                expectedVersion: view.version,
                reason: reason.trim(),
                effectiveAt: `${effectiveDate}T00:00:00+07:00`,
              }),
            });
      if (!response.ok) {
        const error = await readError(response);
        toast.error(error.message, { duration: 6000 });
        if (response.status === 400 && dialog === 'save') setServerError(error);
        if (response.status === 409) {
          closeDialog();
          await loadConfig();
        }
        return;
      }
      const body = await response.json();
      const data = body.data.config as ConfigView;
      setView(data);
      setDraft(toDraft(data.effective));
      setMode('view');
      toast.success(
        dialog === 'cancel'
          ? tr('adminPricing.pendingCanceled')
          : tr('adminPricing.scheduled', { date: formatDay(body.data.schedule.effectiveAt) }),
        { duration: 6000 },
      );
      closeDialog();
      await loadHistory();
      // Thông báo do job nền phát ngay sau đó: tải lại để thẻ lịch đang chờ hiện "đã báo".
      setTimeout(() => void refreshPending(), 4000);
    } catch {
      toast.error(tr('adminPricing.noConnection'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  if (isLoading && !view) {
    return (
      <div className="flex items-center justify-center gap-2 p-16 text-slate-500">
        <CircleNotch className="animate-spin" /> {tr('adminPricing.loading')}
      </div>
    );
  }

  if (loadError && !view) {
    return (
      <div className="max-w-xl mx-auto mt-12 rounded-2xl border border-slate-200 bg-white p-6 text-rose-800 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-200">
        <div className="flex items-center gap-2 font-bold">
          <WarningOctagon size={22} /> {tr('adminPricing.loadFailed')}
        </div>
        <p className="mt-2 text-sm">{loadError.message}</p>
        <button onClick={() => void loadConfig()} className="mt-4 rounded-xl border px-4 py-2 text-sm font-semibold">
          {tr('common.actions.retry')}
        </button>
      </div>
    );
  }

  if (!view || !draft) return null;
  const limits = view.limits;
  const invalidField = validationError?.field;
  const resetChanges = diffTables(view.effective, view.defaults);

  return (
    <PageLayout
      variant="admin"
      title={tr('ui.pricingTabs.rates')}
      description={tr('adminPricing.description')}
      contentClassName="space-y-6"
      actions={
        <div className="flex gap-2 flex-shrink-0">
          {mode === 'view' ? (
            <>
              <button
                onClick={() => openSchedule('reset')}
                disabled={!view.overridden && !view.overrideError}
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
                onClick={() => (changes.length > 0 ? setDialog('discard') : discardEditing())}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold"
              >
                {tr('common.actions.cancel')}
              </button>
              <button
                onClick={() => openSchedule('save')}
                disabled={!canSave}
                title={changes.length === 0 ? tr('adminPricing.nothingChanged') : undefined}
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

      {/* Trạng thái */}
      {view.overrideError && (
        <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-rose-800 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-200">
          <WarningOctagon size={20} className="flex-shrink-0" />
          <span>{tr('adminPricing.overrideErrorHint', { error: view.overrideError ?? '' })}</span>
        </div>
      )}
      <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-6 gap-y-1">
        <span>
          {tr('adminPricing.source')}{' '}
          <b className={view.overridden ? 'text-blue-600 dark:text-blue-400' : ''}>
            {view.overridden ? tr('adminPricing.sourceAdmin') : tr('adminPricing.sourceDefault')}
          </b>
        </span>
        {view.overridden && (
          <span>
            {tr.rich('adminPricing.lastEdited', { name: view.updatedByName || view.updatedBy?.slice(0, 8) || '—', time: formatDateTime(view.updatedAt), b: (chunks) => <b>{chunks}</b> })}
          </span>
        )}
        <span>{tr('adminPricing.version', { version: view.version })}</span>
      </div>

      {view.pending && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-amber-900 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-100 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-base">
              <CalendarCheck size={22} />
              {tr('adminPricing.pendingBanner', { date: formatDay(view.pending.effectiveAt), days: daysUntil(view.pending.effectiveAt) })}
              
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
          <div className="space-y-1">
            {view.pending.changes.length === 0 && <div>{tr('adminPricing.backToDefault')}</div>}
            {view.pending.changes.map((change) => (
              <div key={change.field}>
                <span className="font-semibold">{change.label}:</span>{' '}
                <span className="line-through opacity-70">{formatFieldValue(change.field, change.before)}</span> →{' '}
                <b>{formatFieldValue(change.field, change.after)}</b>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs opacity-90">
            <span>{tr('adminPricing.reason', { reason: view.pending.reason || '—' })}</span>
            <span>
              {tr('adminPricing.scheduledBy', { name: view.pending.createdByName || '—', time: formatDateTime(view.pending.createdAt) })}
            </span>
            <span className="flex items-center gap-1">
              <BellRinging size={14} />
              {view.pending.notices?.SCHEDULED
                ? tr('adminPricing.notifiedAt', { time: formatDateTime(view.pending.notices.SCHEDULED) })
                : tr('adminPricing.notifying')}
              {view.pending.notices?.REMINDER && tr('adminPricing.remindedAt', { time: formatDateTime(view.pending.notices.REMINDER) })}
            </span>
          </div>
        </div>
      )}

      {mode === 'edit' ? (
        <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-blue-900 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-200">
          <PencilSimple size={20} className="flex-shrink-0" />
          <span>
            {tr.rich('adminPricing.editingNote', { days: view.noticeDays, b: (chunks) => <b>{chunks}</b> })}
            
            {view.pending && tr('adminPricing.replacePending')}
          </span>
        </div>
      ) : (
        <div className="flex gap-2 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
          <Info size={20} className="flex-shrink-0 text-slate-400" />
          <span>
            {tr.rich('adminPricing.viewingNote', { days: view.noticeDays, b: (chunks) => <b>{chunks}</b> })}
            
          </span>
        </div>
      )}

      {mode === 'edit' && validationError && (
        <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-rose-800 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-200">
          <WarningOctagon size={20} className="flex-shrink-0" />
          <span>
            {tr.rich('adminPricing.notConfirmed', { message: validationError.message, b: (chunks) => <b>{chunks}</b> })}
          </span>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* Biểu mẫu — chỉ nhập được ở chế độ sửa */}
        <fieldset disabled={mode === 'view'} className={`space-y-4 min-w-0 ${mode === 'view' ? 'opacity-80' : ''}`}>
          <div className="grid gap-4 md:grid-cols-2">
            <Section
              title={tr('adminPricing.field.baseFare')}
              hint={tr('adminPricing.baseFareHint', { max: formatVnd(limits.maxBaseFare) })}
              invalid={invalidField === 'baseFare'}
            >
              <div className="relative">
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={draft.baseFare}
                  onChange={(event) => setField('baseFare', formatVndInput(event.target.value))}
                />
                <span className="absolute right-4 top-2.5 text-sm text-slate-400">đ</span>
              </div>
            </Section>
            <Section
              title={tr('adminPricing.field.ratePerKm')}
              hint={tr('adminPricing.ratePerKmHint', { max: formatVnd(limits.maxRatePerKm) })}
              invalid={invalidField === 'ratePerKm'}
            >
              <div className="relative">
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={draft.ratePerKm}
                  onChange={(event) => setField('ratePerKm', formatVndInput(event.target.value))}
                />
                <span className="absolute right-4 top-2.5 text-sm text-slate-400">đ/km</span>
              </div>
            </Section>
            <Section
              title={tr('adminPricing.field.expressMultiplier')}
              hint={tr('adminPricing.expressHint')}
              invalid={invalidField === 'expressMultiplier'}
            >
              <input
                className={inputClass}
                inputMode="decimal"
                value={draft.expressMultiplier}
                onChange={(event) => setField('expressMultiplier', event.target.value)}
              />
            </Section>
            <Section
              title={tr('adminPricing.field.maxSurgeMultiplier')}
              hint={tr('adminPricing.capHint')}
              invalid={invalidField === 'maxSurgeMultiplier'}
            >
              <input
                className={inputClass}
                inputMode="decimal"
                value={draft.maxSurgeMultiplier}
                onChange={(event) => setField('maxSurgeMultiplier', event.target.value)}
              />
            </Section>
          </div>

          <Section
            title={tr('adminPricing.peakTitle')}
            hint={
              <>
                {tr('adminPricing.peakHint')}
                
                
              </>
            }
            invalid={invalidField === 'peakWindows' || invalidField === 'peakHourMultiplier'}
          >
            <label className="block text-xs text-slate-500 max-w-[12rem]">
              {tr('adminPricing.field.peakHourMultiplier')}
              <input
                className={inputClass}
                inputMode="decimal"
                value={draft.peakHourMultiplier}
                onChange={(event) => setField('peakHourMultiplier', event.target.value)}
              />
            </label>
            <div className="space-y-2">
              {draft.peakWindows.length === 0 && (
                <p className="text-xs italic text-slate-400">{tr('adminPricing.noWindows')}</p>
              )}
              {draft.peakWindows.map((window, index) => (
                <div key={index} className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500 w-14">{tr('adminRevenue.from')}</span>
                  <select
                    className={`${inputClass} max-w-[6rem]`}
                    value={window.startHour}
                    onChange={(event) =>
                      setField(
                        'peakWindows',
                        draft.peakWindows.map((w, i) => (i === index ? { ...w, startHour: Number(event.target.value) } : w)),
                      )
                    }
                  >
                    {HOURS.map((hour) => (
                      <option key={hour} value={hour}>
                        {hour}:00
                      </option>
                    ))}
                  </select>
                  <span className="text-slate-500">{tr('adminPricing.through')}</span>
                  <select
                    className={`${inputClass} max-w-[6rem]`}
                    value={window.endHour}
                    onChange={(event) =>
                      setField(
                        'peakWindows',
                        draft.peakWindows.map((w, i) => (i === index ? { ...w, endHour: Number(event.target.value) } : w)),
                      )
                    }
                  >
                    {HOURS.map((hour) => (
                      <option key={hour} value={hour}>
                        {hour}:59
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setField('peakWindows', draft.peakWindows.filter((_, i) => i !== index))}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label={tr('adminPricing.removeWindow')}
                    title={tr('adminPricing.removeWindow')}
                  >
                    <Trash size={16} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={draft.peakWindows.length >= limits.maxPeakWindows}
                onClick={() => setField('peakWindows', [...draft.peakWindows, { startHour: 11, endHour: 12 }])}
                className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 disabled:opacity-40"
              >
                <Plus size={14} weight="bold" /> {tr('adminPricing.addWindow')}
              </button>
            </div>
          </Section>

          <Section
            title={tr('adminPricing.rainTitle')}
            hint={tr('adminPricing.rainHint')}
            invalid={invalidField === 'rainTiers'}
          >
            <TierEditor
              rows={draft.rainTiers}
              thresholdLabel={tr('adminPricing.rainThreshold')}
              maxRows={limits.maxTiers}
              onChange={(rows) => setField('rainTiers', rows)}
            />
          </Section>

          <Section
            title={tr('adminPricing.demandTitle')}
            hint={tr('adminPricing.demandHint')}
            invalid={invalidField === 'demandTiers'}
          >
            <TierEditor
              rows={draft.demandTiers}
              thresholdLabel={tr('adminPricing.demandThreshold')}
              maxRows={limits.maxTiers}
              onChange={(rows) => setField('demandTiers', rows)}
            />
          </Section>
        </fieldset>

        {/* Xem trước */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 p-5 space-y-4 xl:sticky xl:top-24">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">{tr('adminPricing.sampleTitle')}</h3>
              {isPreviewing && <CircleNotch size={16} className="animate-spin text-slate-400" />}
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="text-xs text-slate-500">
                {tr('adminPricing.distance')}
                <input
                  className={`${inputClass} max-w-[7rem]`}
                  inputMode="decimal"
                  value={distanceKm}
                  onChange={(event) => setDistanceKm(event.target.value)}
                />
              </label>
              <label className="text-xs text-slate-500">
                {tr('lib.revenue.xlsx.col.service')}
                <select
                  className={inputClass}
                  value={serviceType}
                  onChange={(event) => setServiceType(event.target.value as 'STANDARD' | 'EXPRESS')}
                >
                  <option value="STANDARD">STANDARD</option>
                  <option value="EXPRESS">EXPRESS</option>
                </select>
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400">
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 pr-2">{tr('adminPricing.col.scenario')}</th>
                    <th className="py-2 px-2 text-right">{tr('adminPricing.col.current')}</th>
                    <th className="py-2 px-2 text-right">{tr('adminPricing.col.proposed')}</th>
                    <th className="py-2 pl-2 text-right">{tr('adminPricing.col.diff')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {SCENARIOS.map((scenario, index) => {
                    const row = preview?.[index];
                    const difference = row?.difference ?? null;
                    return (
                      <tr key={scenario.label}>
                        <td className="py-2.5 pr-2 text-slate-600 dark:text-slate-300">{scenario.label}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {row ? formatVnd(row.current.shippingFee) : '—'}
                          {row?.current.isPeakTime && <div className="text-[11px] text-amber-600">{tr('adminPricing.peak')}</div>}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums font-bold text-slate-800 dark:text-slate-100">
                          {row?.proposed ? formatVnd(row.proposed.shippingFee) : '—'}
                          {row?.proposed?.isPeakTime && <div className="text-[11px] font-normal text-amber-600">{tr('adminPricing.peak')}</div>}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right tabular-nums ${
                            difference === null || difference === 0
                              ? 'text-slate-400'
                              : difference > 0
                                ? 'text-rose-600'
                                : 'text-emerald-600'
                          }`}
                        >
                          {difference === null ? '—' : `${difference > 0 ? '+' : ''}${formatVnd(difference)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              {tr('adminPricing.sampleNote')}
              
            </p>
            {LOCKED_PRICE_NOTE}
          </div>
        </div>
      </div>

      {/* Lịch sử */}
      <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-200/60 dark:border-slate-800/60">
          <ClockCounterClockwise size={20} className="text-slate-400" />
          <h3 className="font-bold text-slate-800 dark:text-slate-100">{tr('adminPricing.history')}</h3>
        </div>
        {history.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{tr('adminPricing.historyEmpty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 bg-slate-50/50 dark:bg-slate-950/40">
                <tr>
                  <th className="px-5 py-3">{tr('adminPricing.col.time')}</th>
                  <th className="px-5 py-3">{tr('adminPricing.col.editor')}</th>
                  <th className="px-5 py-3">{tr('common.actionsCol')}</th>
                  <th className="px-5 py-3">{tr('adminPricing.col.changes')}</th>
                  <th className="px-5 py-3">{tr('adminPricing.col.reason')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 align-top">
                {history.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {formatDateTime(entry.changedAt)}
                      <div className="text-[11px] text-slate-400">{tr('adminPricing.versionRow', { id: entry.id })}</div>
                    </td>
                    <td className="px-5 py-3 text-slate-700 dark:text-slate-200">
                      {entry.changedByName || '—'}
                      <div className="font-mono text-[11px] text-slate-400">{entry.changedBy.slice(0, 8)}</div>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          (HISTORY_ACTIONS[entry.action] ?? HISTORY_ACTIONS.UPDATE).className
                        }`}
                      >
                        {(HISTORY_ACTIONS[entry.action] ?? HISTORY_ACTIONS.UPDATE).label}
                      </span>
                      {entry.effectiveAt && (
                        <div className="mt-1 text-[11px] text-slate-400">{tr('adminPricing.effectiveFrom', { date: formatDay(entry.effectiveAt) })}</div>
                      )}
                    </td>
                    <td className="px-5 py-3 space-y-1">
                      {entry.changes.length === 0 && <span className="text-slate-400">{tr('adminPricing.noValueChanged')}</span>}
                      {entry.changes.map((change) => (
                        <div key={change.field}>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{change.label}:</span>{' '}
                          <span className="text-slate-500 line-through">{formatFieldValue(change.field, change.before)}</span>{' '}
                          → <span className="font-semibold">{formatFieldValue(change.field, change.after)}</span>
                        </div>
                      ))}
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{entry.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(dialog === 'save' || dialog === 'reset') && (
        <ConfirmDialog
          title={dialog === 'save' ? tr('adminPricing.confirmSaveTitle') : tr('adminPricing.confirmResetTitle')}
          confirmLabel={tr('adminPricing.confirmAndNotify')}
          busy={isSubmitting}
          disabled={!reasonOk || !dateOk}
          onCancel={closeDialog}
          onConfirm={() => void submit()}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr.rich('adminPricing.reviewNote', { days: view.reminderDays, b: (chunks) => <b>{chunks}</b> })}
            
            {view.pending && tr('adminPricing.replacePending2')}
          </p>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {(dialog === 'save' ? changes : resetChanges).map((change) => (
              <div key={change.field} className="grid grid-cols-[10rem_1fr] gap-3 px-4 py-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">{FIELD_LABELS[change.field]}</span>
                <span>
                  <span className="text-slate-500 line-through">{formatFieldValue(change.field, change.before)}</span>{' '}
                  → <span className="font-bold">{formatFieldValue(change.field, change.after)}</span>
                </span>
              </div>
            ))}
            {dialog === 'reset' && resetChanges.length === 0 && (
              <p className="px-4 py-2 text-slate-500">{tr('adminPricing.alreadyDefault')}</p>
            )}
          </div>
          {dialog === 'save' && preview && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
              <div className="font-semibold text-slate-600 dark:text-slate-300">
                {tr('adminPricing.sampleLine', { km: distanceKm, service: serviceType })}
              </div>
              {SCENARIOS.map((scenario, index) => {
                const row = preview[index];
                if (!row?.proposed) return null;
                return (
                  <div key={scenario.label} className="flex justify-between gap-3">
                    <span className="text-slate-500">{scenario.label}</span>
                    <span className="tabular-nums">
                      {formatVnd(row.current.shippingFee)} → <b>{formatVnd(row.proposed.shippingFee)}</b>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <label className="block text-xs font-semibold text-slate-500">
            {tr('adminPricing.effectiveLabel', { date: formatDay(view.minimumEffectiveAt) })}
            <input
              type="date"
              value={effectiveDate}
              min={minimumDate}
              onChange={(event) => setEffectiveDate(event.target.value)}
              className={`mt-1 ${inputClass} max-w-[14rem] ${dateOk ? '' : 'border-rose-400'}`}
            />
            {!dateOk && (
              <span className="mt-1 block text-rose-600">
                {tr('adminPricing.noticeRule', { days: view.noticeDays, date: formatDay(view.minimumEffectiveAt) })}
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
              placeholder={tr('adminPricing.reasonPlaceholder')}
            />
          </label>
          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-blue-900 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-100 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <BellRinging size={14} /> {tr('adminPricing.noticePreview')}
            </div>
            <div>
              {tr.rich('adminPricing.noticeTitle', { date: effectiveDate ? formatDay(`${effectiveDate}T00:00:00+07:00`) : '…', b: (chunks) => <b>{chunks}</b> })}
            </div>
            <div>
              {tr.rich('adminPricing.noticeBody', { reason: reasonOk ? tr('adminPricing.noticeReason', { reason: reason.trim() }) : '', b: (chunks) => <b>{chunks}</b> })}
              
              
            </div>
            <div>
              {tr.rich('adminPricing.noticeRecipients', { b: (chunks) => <b>{chunks}</b> })}
            </div>
          </div>
          {LOCKED_PRICE_NOTE}
        </ConfirmDialog>
      )}

      {dialog === 'cancel' && view.pending && (
        <ConfirmDialog
          title={tr('adminPricing.cancelTitle', { date: formatDay(view.pending.effectiveAt) })}
          confirmLabel={tr('adminPricing.cancelAndNotify')}
          busy={isSubmitting}
          disabled={!reasonOk}
          onCancel={closeDialog}
          onConfirm={() => void submit()}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr('adminPricing.cancelBody')}
          </p>
          <label className="block text-xs font-semibold text-slate-500">
            {tr('adminPricing.cancelReasonLabel')}
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-3 text-sm outline-none focus:border-blue-500"
              placeholder={tr('adminPricing.cancelReasonPlaceholder')}
            />
          </label>
        </ConfirmDialog>
      )}

      {dialog === 'discard' && (
        <ConfirmDialog
          title={tr('adminPricing.discardTitle')}
          confirmLabel={tr('adminPricing.discard')}
          busy={false}
          onCancel={closeDialog}
          onConfirm={discardEditing}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr('adminPricing.discardBody', { count: changes.length })}
          </p>
        </ConfirmDialog>
      )}
    </PageLayout>
  );
}
