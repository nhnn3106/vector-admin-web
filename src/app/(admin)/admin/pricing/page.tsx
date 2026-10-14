'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  ArrowCounterClockwise,
  BellRinging,
  CalendarCheck,
  CheckCircle,
  CircleNotch,
  ClockCounterClockwise,
  CurrencyCircleDollar,
  Info,
  PencilSimple,
  Plus,
  Trash,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import { authFetch } from '../../../../lib/authFetch';
import { PricingTabs } from '../../../../components/pricing/PricingTabs';

/*
 * Bảng giá cước do ai-routing-service tính (xem BaoCao mục 4.2.1 / 7.3).
 * API: /api/v1/pricing/admin/* — chỉ SUPER_ADMIN; gateway chuyển mọi đường
 * dẫn chứa /pricing sang ai-routing-service.
 *
 * Đổi giá phải hẹn trước: trang mặc định chỉ xem; bấm "Sửa" mới nhập được,
 * "Xác nhận sửa" mở hộp kiểm tra (cũ → mới, ngày áp dụng ≥ hôm nay + 30 ngày,
 * lý do bắt buộc) rồi mới tạo lịch thay đổi. Doanh nghiệp và tài xế được báo
 * ngay lúc hẹn, nhắc trước 7 ngày và lúc áp dụng (chuông, đẩy, email).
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
  SCHEDULE: { label: 'Hẹn thay đổi', className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300' },
  CANCEL: { label: 'Huỷ lịch thay đổi', className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  UPDATE: { label: 'Đã áp dụng', className: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' },
  RESET: { label: 'Đã về mặc định', className: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' },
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
  baseFare: 'Cước mở cửa',
  ratePerKm: 'Đơn giá mỗi km',
  expressMultiplier: 'Hệ số EXPRESS',
  peakHourMultiplier: 'Hệ số giờ cao điểm',
  peakWindows: 'Khung giờ cao điểm',
  demandTiers: 'Bậc phụ phí cung – cầu',
  maxSurgeMultiplier: 'Trần hệ số phụ phí',
  rainTiers: 'Bậc phụ phí mưa',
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
  { label: 'Giờ thường (11h), trời khô, đủ xe', hour: 11, rainMmPerHour: null, demandRatio: null },
  { label: 'Lúc 18h, trời khô, đủ xe', hour: 18, rainMmPerHour: null, demandRatio: null },
  { label: 'Lúc 11h, mưa vừa 4 mm/h', hour: 11, rainMmPerHour: 4, demandRatio: null },
  { label: 'Lúc 18h, mưa vừa 4 mm/h, thiếu xe (cầu/cung = 2)', hour: 18, rainMmPerHour: 4, demandRatio: 2 },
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
  if (value.length === 0) return 'Tắt';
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
  if (baseFare === null) return { error: { message: 'Chưa nhập cước mở cửa.', field: 'baseFare' } };
  const ratePerKm = parseVnd(draft.ratePerKm);
  if (ratePerKm === null) return { error: { message: 'Chưa nhập đơn giá mỗi km.', field: 'ratePerKm' } };

  const multipliers: Array<['expressMultiplier' | 'peakHourMultiplier' | 'maxSurgeMultiplier', string]> = [
    ['expressMultiplier', draft.expressMultiplier],
    ['peakHourMultiplier', draft.peakHourMultiplier],
    ['maxSurgeMultiplier', draft.maxSurgeMultiplier],
  ];
  const parsed: Partial<Record<FieldKey, number>> = {};
  for (const [field, text] of multipliers) {
    const value = parseDecimal(text);
    if (value === null) return { error: { message: `${FIELD_LABELS[field]} phải là một số.`, field } };
    parsed[field] = value;
  }

  const tiers = (rows: TierDraft[], field: 'demandTiers' | 'rainTiers') => {
    const result: Array<{ threshold: number; surcharge: number }> = [];
    for (const row of rows) {
      const threshold = parseDecimal(row.threshold);
      const percent = parseDecimal(row.percent);
      if (threshold === null || percent === null) {
        return { error: { message: `${FIELD_LABELS[field]}: mỗi bậc cần đủ ngưỡng và phụ phí (%).`, field } };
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
  if (response.status === 403) return { message: 'Chỉ quản trị viên (SUPER_ADMIN) được sửa bảng giá cước.' };
  return { message: `Máy chủ trả lỗi ${response.status}.` };
};

// ---- giao diện -----------------------------------------------------------------

const inputClass =
  'w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors font-mono';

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
      {rows.length === 0 && <p className="text-xs italic text-slate-400">Không có bậc nào — phụ phí này đang tắt.</p>}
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
            Phụ phí cộng thêm (%)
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
            aria-label="Xoá bậc"
            title="Xoá bậc"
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
        <Plus size={14} weight="bold" /> Thêm bậc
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

const LOCKED_PRICE_NOTE = (
  <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
    <Info size={20} className="flex-shrink-0 mt-0.5" />
    <span>
      <b>Áp dụng từ ngày đã hẹn, chỉ cho báo giá mới.</b> Đơn tạo trước ngày đó giữ nguyên phí ship; báo giá đã gửi
      cho doanh nghiệp vẫn giữ giá cũ tới khi hết hạn (10 phút).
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
      setLoadError({ message: 'Không kết nối được máy chủ.' });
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
          ? 'Đã huỷ thay đổi đang chờ. Doanh nghiệp và tài xế sẽ nhận thông báo huỷ.'
          : `Đã hẹn thay đổi, áp dụng từ ${formatDay(body.data.schedule.effectiveAt)}. Đang gửi thông báo cho doanh nghiệp và tài xế.`,
        { duration: 6000 },
      );
      closeDialog();
      await loadHistory();
      // Thông báo do job nền phát ngay sau đó: tải lại để thẻ lịch đang chờ hiện "đã báo".
      setTimeout(() => void refreshPending(), 4000);
    } catch {
      toast.error('Không kết nối được máy chủ.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  if (isLoading && !view) {
    return (
      <div className="flex items-center justify-center gap-2 p-16 text-slate-500">
        <CircleNotch className="animate-spin" /> Đang tải bảng giá…
      </div>
    );
  }

  if (loadError && !view) {
    return (
      <div className="max-w-xl mx-auto mt-12 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
        <div className="flex items-center gap-2 font-bold">
          <WarningOctagon size={22} /> Không mở được bảng giá cước
        </div>
        <p className="mt-2 text-sm">{loadError.message}</p>
        <button onClick={() => void loadConfig()} className="mt-4 rounded-xl border px-4 py-2 text-sm font-semibold">
          Thử lại
        </button>
      </div>
    );
  }

  if (!view || !draft) return null;
  const limits = view.limits;
  const invalidField = validationError?.field;
  const resetChanges = diffTables(view.effective, view.defaults);

  return (
    <div className="space-y-6">
      <PricingTabs />
      {/* Tiêu đề */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-3">
            <CurrencyCircleDollar size={30} className="text-blue-500" />
            Bảng Giá Cước
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1 max-w-3xl">
            Phí ship = làm tròn 1.000đ của (cước mở cửa + đơn giá km × km) × hệ số dịch vụ × hệ số phụ phí, với hệ số
            phụ phí = min(trần, 1 + phụ phí cao điểm + phụ phí mưa + phụ phí cung – cầu). Ưu đãi hạng doanh nghiệp, phí
            nền tảng và phí hoàn sửa ở tab “Ưu đãi &amp; phí theo hạng”.
          </p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          {mode === 'view' ? (
            <>
              <button
                onClick={() => openSchedule('reset')}
                disabled={!view.overridden && !view.overrideError}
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
                onClick={() => (changes.length > 0 ? setDialog('discard') : discardEditing())}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold"
              >
                Huỷ
              </button>
              <button
                onClick={() => openSchedule('save')}
                disabled={!canSave}
                title={changes.length === 0 ? 'Chưa sửa mục nào so với bảng giá đang áp dụng' : undefined}
                className="flex items-center gap-2 rounded-xl bg-blue-500 hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle size={16} weight="bold" /> Xác nhận sửa
              </button>
            </>
          )}
        </div>
      </div>

      {/* Trạng thái */}
      {view.overrideError && (
        <div className="flex gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          <WarningOctagon size={20} className="flex-shrink-0" />
          <span>{view.overrideError} Lưu lại một bảng giá hợp lệ hoặc bấm “Khôi phục mặc định”.</span>
        </div>
      )}
      <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-6 gap-y-1">
        <span>
          Nguồn:{' '}
          <b className={view.overridden ? 'text-blue-600 dark:text-blue-400' : ''}>
            {view.overridden ? 'Bảng giá do quản trị viên chỉnh' : 'Mặc định của hệ thống (biến môi trường)'}
          </b>
        </span>
        {view.overridden && (
          <span>
            Sửa lần cuối: <b>{view.updatedByName || view.updatedBy?.slice(0, 8) || '—'}</b> lúc {formatDateTime(view.updatedAt)}
          </span>
        )}
        <span>Phiên bản: {view.version}</span>
      </div>

      {view.pending && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-100 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-base">
              <CalendarCheck size={22} />
              Thay đổi đang chờ: áp dụng từ 00:00 ngày {formatDay(view.pending.effectiveAt)} (còn{' '}
              {daysUntil(view.pending.effectiveAt)} ngày)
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
          <div className="space-y-1">
            {view.pending.changes.length === 0 && <div>Quay về bảng giá mặc định.</div>}
            {view.pending.changes.map((change) => (
              <div key={change.field}>
                <span className="font-semibold">{change.label}:</span>{' '}
                <span className="line-through opacity-70">{formatFieldValue(change.field, change.before)}</span> →{' '}
                <b>{formatFieldValue(change.field, change.after)}</b>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs opacity-90">
            <span>Lý do: {view.pending.reason || '—'}</span>
            <span>
              Người hẹn: {view.pending.createdByName || '—'} lúc {formatDateTime(view.pending.createdAt)}
            </span>
            <span className="flex items-center gap-1">
              <BellRinging size={14} />
              {view.pending.notices?.SCHEDULED
                ? `Đã báo DN + tài xế lúc ${formatDateTime(view.pending.notices.SCHEDULED)}`
                : 'Đang gửi thông báo…'}
              {view.pending.notices?.REMINDER && ` · đã nhắc lúc ${formatDateTime(view.pending.notices.REMINDER)}`}
            </span>
          </div>
        </div>
      )}

      {mode === 'edit' ? (
        <div className="flex gap-2 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
          <PencilSimple size={20} className="flex-shrink-0" />
          <span>
            <b>Đang sửa.</b> Chưa có gì thay đổi cho tới khi bấm “Xác nhận sửa” và xác nhận lần nữa trong hộp kiểm tra. Giá mới
            áp dụng sớm nhất sau {view.noticeDays} ngày.
            {view.pending && ' Xác nhận sẽ thay thế thay đổi đang chờ (có thông báo huỷ thay đổi cũ).'}
          </span>
        </div>
      ) : (
        <div className="flex gap-2 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
          <Info size={20} className="flex-shrink-0 text-slate-400" />
          <span>
            Đang xem bảng giá đang áp dụng. Bấm <b>Sửa</b> để soạn thay đổi; thay đổi phải báo trước ít nhất{' '}
            {view.noticeDays} ngày và được thông báo cho doanh nghiệp, tài xế qua chuông, thông báo đẩy và email.
          </span>
        </div>
      )}

      {mode === 'edit' && validationError && (
        <div className="flex gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          <WarningOctagon size={20} className="flex-shrink-0" />
          <span>
            <b>Chưa xác nhận được:</b> {validationError.message}
          </span>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* Biểu mẫu — chỉ nhập được ở chế độ sửa */}
        <fieldset disabled={mode === 'view'} className={`space-y-4 min-w-0 ${mode === 'view' ? 'opacity-80' : ''}`}>
          <div className="grid gap-4 md:grid-cols-2">
            <Section
              title="Cước mở cửa"
              hint={`Khoản cố định cộng vào mọi đơn, bất kể quãng đường. Tối đa ${formatVnd(limits.maxBaseFare)}.`}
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
              title="Đơn giá mỗi km"
              hint={`Nhân với số km đường đi thực tế (OSRM, ngoài bản đồ thì Mapbox). Tối đa ${formatVnd(limits.maxRatePerKm)}/km.`}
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
              title="Hệ số EXPRESS"
              hint="Nhân thêm cho đơn EXPRESS (chuyến riêng, đi ngay). 1,5 = đắt hơn STANDARD 50%. STANDARD luôn là 1."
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
              title="Trần hệ số phụ phí"
              hint="Hệ số phụ phí (cao điểm + mưa + cung – cầu) không vượt quá số này; khi chạm trần, cung – cầu bị cắt trước, rồi mưa. Trần không áp lên hệ số EXPRESS: đơn EXPRESS tối đa = hệ số EXPRESS × trần."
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
            title="Giờ cao điểm"
            hint={
              <>
                Trong khung giờ cao điểm, cộng (hệ số − 1) vào hệ số phụ phí: 1,5 = +50%, đặt 1 để tắt. Giờ Việt Nam, so theo
                giờ nguyên và tính cả hai đầu: khung 7–9 nghĩa là 7:00–9:59. Khung qua nửa đêm tách làm hai (22–23 và 0–1).
                Không có khung nào = không thu phụ phí cao điểm.
              </>
            }
            invalid={invalidField === 'peakWindows' || invalidField === 'peakHourMultiplier'}
          >
            <label className="block text-xs text-slate-500 max-w-[12rem]">
              Hệ số giờ cao điểm
              <input
                className={inputClass}
                inputMode="decimal"
                value={draft.peakHourMultiplier}
                onChange={(event) => setField('peakHourMultiplier', event.target.value)}
              />
            </label>
            <div className="space-y-2">
              {draft.peakWindows.length === 0 && (
                <p className="text-xs italic text-slate-400">Không có khung giờ cao điểm nào.</p>
              )}
              {draft.peakWindows.map((window, index) => (
                <div key={index} className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500 w-14">Từ</span>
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
                  <span className="text-slate-500">đến hết</span>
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
                    aria-label="Xoá khung giờ"
                    title="Xoá khung giờ"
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
                <Plus size={14} weight="bold" /> Thêm khung giờ
              </button>
            </div>
          </Section>

          <Section
            title="Phụ phí mưa"
            hint="Theo cường độ mưa (mm/h) lớn nhất trong các điểm của đơn, lấy từ Open-Meteo. Lấy bậc cao nhất mà lượng mưa đạt tới. Tham khảo: mưa nhỏ < 2,5 · mưa vừa 2,5–7,6 · mưa to > 7,6 mm/h. Không lấy được dữ liệu thời tiết thì không thu. Không có bậc nào = tắt."
            invalid={invalidField === 'rainTiers'}
          >
            <TierEditor
              rows={draft.rainTiers}
              thresholdLabel="Mưa (mm/h)"
              maxRows={limits.maxTiers}
              onChange={(rows) => setField('rainTiers', rows)}
            />
          </Section>

          <Section
            title="Phụ phí cung – cầu"
            hint="Tỉ lệ cầu/cung = (đơn chờ + 2 × đơn đang thiếu tài xế) / (tài xế online + 1) trong bán kính 3 km quanh điểm lấy. Tỉ lệ ≥ 1 nghĩa là mỗi tài xế có ít nhất một đơn đang chờ. Lấy bậc cao nhất đạt tới; ngưỡng phải tăng dần và phụ phí không giảm. Không có bậc nào = tắt."
            invalid={invalidField === 'demandTiers'}
          >
            <TierEditor
              rows={draft.demandTiers}
              thresholdLabel="Tỉ lệ cầu/cung"
              maxRows={limits.maxTiers}
              onChange={(rows) => setField('demandTiers', rows)}
            />
          </Section>
        </fieldset>

        {/* Xem trước */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 p-5 space-y-4 xl:sticky xl:top-24">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">Giá mẫu: trước và sau khi đổi</h3>
              {isPreviewing && <CircleNotch size={16} className="animate-spin text-slate-400" />}
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="text-xs text-slate-500">
                Quãng đường (km)
                <input
                  className={`${inputClass} max-w-[7rem]`}
                  inputMode="decimal"
                  value={distanceKm}
                  onChange={(event) => setDistanceKm(event.target.value)}
                />
              </label>
              <label className="text-xs text-slate-500">
                Dịch vụ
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
                <thead className="text-slate-400 uppercase tracking-wider">
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 pr-2">Tình huống</th>
                    <th className="py-2 px-2 text-right">Hiện tại</th>
                    <th className="py-2 px-2 text-right">Sau khi đổi</th>
                    <th className="py-2 pl-2 text-right">Chênh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {SCENARIOS.map((scenario, index) => {
                    const row = preview?.[index];
                    const difference = row?.difference ?? null;
                    return (
                      <tr key={scenario.label}>
                        <td className="py-2.5 pr-2 text-slate-600 dark:text-slate-300">{scenario.label}</td>
                        <td className="py-2.5 px-2 text-right font-mono">
                          {row ? formatVnd(row.current.shippingFee) : '—'}
                          {row?.current.isPeakTime && <div className="text-[10px] text-amber-600">cao điểm</div>}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold text-slate-800 dark:text-slate-100">
                          {row?.proposed ? formatVnd(row.proposed.shippingFee) : '—'}
                          {row?.proposed?.isPeakTime && <div className="text-[10px] font-normal text-amber-600">cao điểm</div>}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-mono ${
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
            <p className="text-[11px] leading-relaxed text-slate-400">
              Giá trước ưu đãi hạng doanh nghiệp. “Hiện tại” là bảng giá đang áp dụng cho báo giá mới; “Sau khi đổi” là
              bảng giá đang soạn (chưa xác nhận).
            </p>
            {LOCKED_PRICE_NOTE}
          </div>
        </div>
      </div>

      {/* Lịch sử */}
      <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-200/60 dark:border-slate-800/60">
          <ClockCounterClockwise size={20} className="text-slate-400" />
          <h3 className="font-bold text-slate-800 dark:text-slate-100">Lịch sử thay đổi</h3>
        </div>
        {history.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Chưa có thay đổi nào — đang dùng bảng giá mặc định.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                <tr>
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-5 py-3">Người sửa</th>
                  <th className="px-5 py-3">Thao tác</th>
                  <th className="px-5 py-3">Thay đổi (cũ → mới)</th>
                  <th className="px-5 py-3">Lý do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 align-top">
                {history.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {formatDateTime(entry.changedAt)}
                      <div className="text-[10px] text-slate-400">phiên bản {entry.id}</div>
                    </td>
                    <td className="px-5 py-3 text-slate-700 dark:text-slate-200">
                      {entry.changedByName || '—'}
                      <div className="font-mono text-[10px] text-slate-400">{entry.changedBy.slice(0, 8)}</div>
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
                        <div className="mt-1 text-[10px] text-slate-400">áp dụng từ {formatDay(entry.effectiveAt)}</div>
                      )}
                    </td>
                    <td className="px-5 py-3 space-y-1">
                      {entry.changes.length === 0 && <span className="text-slate-400">Không đổi giá trị nào</span>}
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
          title={dialog === 'save' ? 'Xác nhận sửa bảng giá' : 'Xác nhận khôi phục bảng giá mặc định'}
          confirmLabel="Xác nhận và gửi thông báo"
          busy={isSubmitting}
          disabled={!reasonOk || !dateOk}
          onCancel={closeDialog}
          onConfirm={() => void submit()}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Kiểm tra lại từng mục. Sau khi xác nhận, bảng giá <b>không đổi ngay</b> mà được hẹn áp dụng từ ngày bạn chọn;
            doanh nghiệp và tài xế được báo ngay, nhắc lại {view.reminderDays} ngày trước và vào ngày áp dụng.
            {view.pending && ' Thay đổi đang chờ hiện tại sẽ bị huỷ và thay bằng thay đổi này.'}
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
              <p className="px-4 py-2 text-slate-500">Bảng giá hiện tại đã trùng với mặc định.</p>
            )}
          </div>
          {dialog === 'save' && preview && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
              <div className="font-semibold text-slate-600 dark:text-slate-300">
                Giá mẫu {distanceKm} km {serviceType} (trước ưu đãi hạng):
              </div>
              {SCENARIOS.map((scenario, index) => {
                const row = preview[index];
                if (!row?.proposed) return null;
                return (
                  <div key={scenario.label} className="flex justify-between gap-3">
                    <span className="text-slate-500">{scenario.label}</span>
                    <span className="font-mono">
                      {formatVnd(row.current.shippingFee)} → <b>{formatVnd(row.proposed.shippingFee)}</b>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <label className="block text-xs font-semibold text-slate-500">
            Ngày áp dụng (từ 00:00 giờ Việt Nam, sớm nhất {formatDay(view.minimumEffectiveAt)})
            <input
              type="date"
              value={effectiveDate}
              min={minimumDate}
              onChange={(event) => setEffectiveDate(event.target.value)}
              className={`mt-1 ${inputClass} max-w-[14rem] ${dateOk ? '' : 'border-rose-400'}`}
            />
            {!dateOk && (
              <span className="mt-1 block text-rose-600">
                Phải báo trước ít nhất {view.noticeDays} ngày: chọn từ {formatDay(view.minimumEffectiveAt)} trở đi.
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
              placeholder="VD: Giá xăng tăng, điều chỉnh đơn giá km"
            />
          </label>
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <BellRinging size={14} /> Thông báo sẽ gửi (chuông, thông báo đẩy, email)
            </div>
            <div>
              <b>Tiêu đề:</b> Bảng giá cước thay đổi từ {effectiveDate ? formatDay(`${effectiveDate}T00:00:00+07:00`) : '…'}
            </div>
            <div>
              <b>Nội dung:</b> từng mục cũ → mới ở trên{reasonOk ? `, lý do “${reason.trim()}”` : ''}, và ví dụ giá theo hạng
              của người nhận: doanh nghiệp thấy phí ship sau giảm cước theo hạng, tài xế thấy thu nhập sau phí nền tảng theo
              hạng.
            </div>
            <div>
              <b>Người nhận:</b> mọi doanh nghiệp không bị khoá và mọi tài xế đã duyệt hồ sơ.
            </div>
          </div>
          {LOCKED_PRICE_NOTE}
        </ConfirmDialog>
      )}

      {dialog === 'cancel' && view.pending && (
        <ConfirmDialog
          title={`Huỷ thay đổi áp dụng từ ${formatDay(view.pending.effectiveAt)}?`}
          confirmLabel="Huỷ thay đổi và gửi thông báo"
          busy={isSubmitting}
          disabled={!reasonOk}
          onCancel={closeDialog}
          onConfirm={() => void submit()}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Bảng giá hiện hành giữ nguyên. Doanh nghiệp và tài xế đã được báo về thay đổi này sẽ nhận thông báo huỷ.
          </p>
          <label className="block text-xs font-semibold text-slate-500">
            Lý do huỷ (bắt buộc, gửi kèm thông báo)
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-3 text-sm outline-none focus:border-blue-500"
              placeholder="VD: Nhập nhầm đơn giá"
            />
          </label>
        </ConfirmDialog>
      )}

      {dialog === 'discard' && (
        <ConfirmDialog
          title="Bỏ các chỉnh sửa chưa xác nhận?"
          confirmLabel="Bỏ chỉnh sửa"
          busy={false}
          onCancel={closeDialog}
          onConfirm={discardEditing}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Bạn đã sửa {changes.length} mục. Bảng giá đang áp dụng không bị ảnh hưởng.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
