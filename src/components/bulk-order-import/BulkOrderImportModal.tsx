'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, MapPin, PauseCircle, RefreshCw, Upload, Wallet, X,
} from 'lucide-react';
import { authFetch } from '../../lib/authFetch';
import { useGetMeQuery } from '../../features/auth/api/authApi';
import { useGetSavedAddressesQuery } from '../../store/api/savedAddressApi';
import { useGetDepositQrQuery, useGetWalletByUserIdQuery } from '../../store/api/paymentApi';
import {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  buildImportCreatePayload,
  buildImportQuotePayload,
  buildResultTable,
  orderPackageSummary,
  parseImportRows,
  type DraftOrder,
  type PickupPoint,
  type ResolvedLocation,
} from '../../lib/bulk-order-import';
import {
  ImportFileError,
  XLSX_MIME,
  buildResultXlsx,
  buildTemplateCsv,
  buildTemplateXlsx,
  downloadBlob,
  readImportFile,
  sha256Hex,
  toCsv,
} from '../../lib/bulk-order-import-files';
import { geocodeAddress, mapWithConcurrency } from '../../lib/bulk-order-import-geocode';
import {
  CREATE_STATUS_LABELS,
  INITIAL_CREATE_STATE,
  WalletBudget,
  applyOutcome,
  canSubmit,
  classifyCreateResponse,
  hasUncertainOutcome,
  isQuoteFresh,
  markSending,
  mustReplayAttempt,
  prepareAttempt,
  type RowCreateState,
} from '../../lib/bulk-order-import-submit';
import { LocationEditorModal } from './LocationEditorModal';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';
const VND = new Intl.NumberFormat('vi-VN');
const money = (value: number) => `${VND.format(Math.round(value))}đ`;
const GEOCODE_CONCURRENCY = 4;
const QUOTE_CONCURRENCY = 3;
const SESSION_VERSION = 1;
const HISTORY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type QuoteState = {
  status: 'IDLE' | 'LOADING' | 'OK' | 'FAILED';
  fee?: number;
  quoteId?: string;
  expiresAt?: string;
  distanceKm?: number;
  tierDiscount?: number;
  message?: string;
};

type ImportRow = {
  order: DraftOrder;
  location: ResolvedLocation | null;
  quote: QuoteState;
  /** Giá trước lần báo giá lại gần nhất — hiện khi giá đổi để doanh nghiệp xác nhận lại. */
  previousFee?: number;
  selected: boolean;
  create: RowCreateState;
};

type Stage = 'upload' | 'review' | 'running' | 'done';
type Filter = 'all' | 'problem' | 'confirm' | 'ready';

type StoredSession = {
  version: number;
  fileName: string;
  fileHash: string;
  savedAt: number;
  running: boolean;
  pickup: PickupPoint;
  rows: ImportRow[];
};

type HistoryEntry = { hash: string; fileName: string; at: number; created: number };

// ---------------------------------------------------------------------------
// localStorage: phiên đang nhập (để mở lại sau khi tải lại trang mà vẫn giữ
// Idempotency-Key của từng dòng) + lịch sử file đã nhập (cảnh báo nhập trùng).
// ---------------------------------------------------------------------------

const sessionKey = (userId: string) => `vector.bulkImport.session.${userId}`;
const historyKey = (userId: string) => `vector.bulkImport.history.${userId}`;

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Hết dung lượng / chế độ riêng tư: phiên vẫn chạy bình thường trong bộ nhớ.
  }
}

function removeKey(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // bỏ qua
  }
}

// ---------------------------------------------------------------------------

function isCreatable(row: ImportRow): boolean {
  return row.order.errors.length === 0
    && row.location?.status === 'OK'
    && row.quote.status === 'OK'
    && canSubmit(row.create)
    && !mustReplayAttempt(row.create);
}

function rowFee(row: ImportRow): number {
  return row.create.chargedFee ?? row.quote.fee ?? 0;
}

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'slate';

function rowStatus(row: ImportRow): { tone: Tone; label: string; details: string[] } {
  const { create } = row;
  if (create.status !== 'IDLE') {
    const tone: Tone = create.status === 'CREATED' ? 'green'
      : create.status === 'SENDING' ? 'blue'
        : create.status === 'FAILED' || create.status === 'NEEDS_REVIEW' ? 'red'
          : create.status === 'SKIPPED' ? 'slate' : 'amber';
    return { tone, label: CREATE_STATUS_LABELS[create.status], details: create.message ? [create.message] : [] };
  }
  if (row.order.errors.length > 0) return { tone: 'red', label: 'Lỗi dữ liệu', details: row.order.errors };
  if (!row.location || row.location.status === 'PENDING') return { tone: 'blue', label: 'Đang tìm vị trí', details: [] };
  if (row.location.status === 'FAILED') return { tone: 'red', label: 'Chưa có vị trí', details: [row.location.message ?? ''] };
  if (row.quote.status === 'LOADING' || row.quote.status === 'IDLE') return { tone: 'blue', label: 'Đang báo giá', details: [] };
  if (row.quote.status === 'FAILED') return { tone: 'red', label: 'Không báo giá được', details: [row.quote.message ?? ''] };
  if (row.location.status === 'NEEDS_CONFIRM') {
    return { tone: 'amber', label: 'Cần xác nhận vị trí', details: [row.location.message ?? ''] };
  }
  return { tone: 'green', label: 'Sẵn sàng', details: [] };
}

const TONE_CLASSES: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-800',
  red: 'bg-red-50 text-red-700',
  blue: 'bg-blue-50 text-blue-700',
  slate: 'bg-slate-100 text-slate-600',
};

function ConfirmDialog({
  title, eyebrow, children, confirmLabel, onConfirm, onClose, danger = false,
}: {
  title: string;
  eyebrow: string;
  children: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  danger?: boolean;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm" role="presentation" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-confirm-title"
        className="w-full max-w-md rounded-2xl border border-white/70 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className={`text-xs font-semibold uppercase tracking-[0.16em] ${danger ? 'text-red-600' : 'text-primary-blue'}`}>{eyebrow}</p>
        <h2 id="bulk-confirm-title" className="mt-2 text-lg font-bold tracking-tight text-slate-heading">{title}</h2>
        <div className="mt-2 text-sm leading-6 text-slate-body">{children}</div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-xl border border-border-strong px-4 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50">
            Quay lại
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-semibold text-white ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-blue hover:bg-blue-700'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

function SummaryTile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'red' | 'amber' }) {
  return (
    <div className="rounded-2xl border border-border-strong/50 bg-surface-main p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-muted">{label}</p>
      <p className={`mt-2 text-xl font-bold tabular-nums ${tone === 'red' ? 'text-red-600' : tone === 'amber' ? 'text-amber-700' : 'text-slate-heading'}`}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-slate-muted">{hint}</p>}
    </div>
  );
}

/**
 * Tạo đơn hàng loạt — modal mở từ form tạo đơn trên dashboard.
 * Không cho đóng khi đang gửi đơn (đóng giữa chừng sẽ ngắt vòng gửi); phiên
 * nhập vẫn lưu localStorage nên đóng lúc khác rồi mở lại vẫn tiếp tục được.
 */
export function BulkOrderImportModal({ onClose }: { onClose: () => void }) {
  const { data: profileResponse } = useGetMeQuery();
  const profile = profileResponse?.data;
  const enterprise = profile?.enterpriseProfile ?? null;
  const userId = profile?.id;
  const { data: savedAddresses, isLoading: isAddressBookLoading } = useGetSavedAddressesQuery(undefined, { skip: !enterprise });
  const { data: wallet, refetch: refetchWallet } = useGetWalletByUserIdQuery(userId!, { skip: !userId });

  const [stage, setStage] = useState<Stage>('upload');
  const [rows, setRowsState] = useState<ImportRow[]>([]);
  const rowsRef = useRef<ImportRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [fileHash, setFileHash] = useState('');
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [isReading, setIsReading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [pickupChoice, setPickupChoice] = useState<string>('');
  const [lockedPickup, setLockedPickup] = useState<PickupPoint | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | { kind: 'create'; ids: string[] } | { kind: 'confirmAll' } | { kind: 'discard'; then: () => void }>(null);
  const [runProgress, setRunProgress] = useState<{ done: number; total: number } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [resumable, setResumable] = useState<StoredSession | null>(null);
  const generationRef = useRef(0);
  const stopRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const commitRows = useCallback((next: ImportRow[]) => {
    rowsRef.current = next;
    setRowsState(next);
  }, []);

  const updateRow = useCallback((id: string, update: (row: ImportRow) => ImportRow) => {
    commitRows(rowsRef.current.map((row) => (row.order.id === id ? update(row) : row)));
  }, [commitRows]);

  const getRow = (id: string) => rowsRef.current.find((row) => row.order.id === id);

  // ---------------------------------------------------------------- điểm lấy
  const pickupOptions = useMemo(() => {
    const options: { id: string; title: string; point: PickupPoint }[] = (savedAddresses ?? []).map((address) => ({
      id: `saved:${address.id}`,
      title: `${address.label || 'Địa chỉ đã lưu'}${address.isDefault ? ' (mặc định)' : ''} — ${address.address}`,
      point: { lng: address.longitude, lat: address.latitude, address: address.address, label: address.label || undefined },
    }));
    if (enterprise?.longitude != null && enterprise?.latitude != null && enterprise.streetAddress) {
      options.push({
        id: 'enterprise',
        title: `Địa chỉ đăng ký doanh nghiệp — ${enterprise.streetAddress}`,
        point: { lng: enterprise.longitude, lat: enterprise.latitude, address: enterprise.streetAddress },
      });
    }
    return options;
  }, [savedAddresses, enterprise]);

  // Mặc định giống /dashboard: địa chỉ "mặc định" trong sổ, không có thì địa chỉ KYC.
  useEffect(() => {
    if (pickupChoice || isAddressBookLoading || pickupOptions.length === 0) return;
    const defaultSaved = savedAddresses?.find((address) => address.isDefault);
    setPickupChoice(defaultSaved ? `saved:${defaultSaved.id}` : pickupOptions[pickupOptions.length - 1].id);
  }, [pickupChoice, isAddressBookLoading, pickupOptions, savedAddresses]);

  const selectedPickup = pickupOptions.find((option) => option.id === pickupChoice)?.point ?? null;
  // Sau khi đã gửi tạo đơn thì điểm lấy được chốt theo phiên (mở lại phiên cũng dùng đúng điểm đó).
  const pickup = lockedPickup ?? selectedPickup;
  const sender = {
    name: enterprise?.companyLegalName?.trim() ?? '',
    phone: profile?.phoneNumber?.trim() ?? '',
  };
  const isApproved = enterprise?.verifyStatus === 'APPROVED';

  // ---------------------------------------------------------------- phiên lưu
  const persistSession = useCallback((running: boolean) => {
    if (!userId || !pickup) return;
    const session: StoredSession = {
      version: SESSION_VERSION,
      fileName,
      fileHash,
      savedAt: Date.now(),
      running,
      pickup,
      rows: rowsRef.current,
    };
    writeJson(sessionKey(userId), session);
  }, [userId, pickup, fileName, fileHash]);

  useEffect(() => {
    if (!userId) return;
    const session = readJson<StoredSession>(sessionKey(userId));
    if (!session || session.version !== SESSION_VERSION || !Array.isArray(session.rows)) return;
    const unfinished = session.running || session.rows.some((row) => hasUncertainOutcome(row.create));
    if (unfinished) setResumable(session);
    else removeKey(sessionKey(userId));
  }, [userId]);

  const resumeSession = () => {
    if (!resumable) return;
    generationRef.current += 1;
    // Đang gửi dở lúc trang bị đóng → coi như chưa rõ kết quả: lần sau gửi lại đúng key.
    // Tìm vị trí/báo giá đang chạy dở thì không tự chạy tiếp — để doanh nghiệp bấm lại.
    commitRows(resumable.rows.map((row) => ({
      ...row,
      location: row.location?.status === 'PENDING'
        ? { status: 'FAILED', source: 'GEOCODE', message: 'Chưa tìm xong vị trí — bấm "Chọn vị trí".' }
        : row.location,
      quote: row.quote.status === 'LOADING' || row.quote.status === 'IDLE'
        ? { status: 'FAILED', message: 'Chưa có báo giá — bấm "Báo giá lại".' }
        : row.quote,
      create: row.create.status === 'SENDING'
        ? { ...row.create, status: 'UNKNOWN', message: 'Trang bị đóng khi đang gửi — bấm "Kiểm tra lại" để hỏi lại đúng yêu cầu này.' }
        : row.create,
    })));
    setFileName(resumable.fileName);
    setFileHash(resumable.fileHash);
    setLockedPickup(resumable.pickup);
    setFileErrors([]);
    setNotices([`Đã mở lại phiên nhập "${resumable.fileName}" lúc ${new Date(resumable.savedAt).toLocaleString('vi-VN')}.`]);
    setStage('done');
    setResumable(null);
  };

  const recordHistory = (created: number) => {
    if (!userId || !fileHash || created <= 0) return;
    const now = Date.now();
    const entries = (readJson<HistoryEntry[]>(historyKey(userId)) ?? []).filter((entry) => now - entry.at < HISTORY_TTL_MS && entry.hash !== fileHash);
    writeJson(historyKey(userId), [{ hash: fileHash, fileName, at: now, created }, ...entries].slice(0, 20));
  };

  // ---------------------------------------------------------------- báo giá
  const fetchQuote = useCallback(async (row: ImportRow, point: PickupPoint): Promise<QuoteState> => {
    if (!row.location || row.location.lng === undefined || row.location.lat === undefined) {
      return { status: 'FAILED', message: 'Chưa có vị trí giao.' };
    }
    try {
      const response = await authFetch('/api/v1/orders/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildImportQuotePayload(row.order, row.location, point, enterprise?.id)),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.data) {
        return { status: 'FAILED', message: body?.message || 'Không tính được phí vận chuyển.' };
      }
      const data = body.data;
      return {
        status: 'OK',
        fee: Number(data.shippingFee),
        quoteId: data.quoteId,
        expiresAt: data.quoteExpiresAt,
        distanceKm: Number(data.distanceKm),
        tierDiscount: Number(data.tierDiscountAmount ?? 0),
      };
    } catch {
      return { status: 'FAILED', message: 'Mất kết nối khi báo giá — thử "Báo giá lại".' };
    }
  }, [enterprise?.id]);

  const quoteRows = useCallback(async (ids: string[], point: PickupPoint) => {
    const generation = generationRef.current;
    const targets = ids.filter((id) => {
      const row = getRow(id);
      return row && row.order.errors.length === 0 && row.location && row.location.lng !== undefined
        && row.location.status !== 'FAILED' && row.create.status !== 'CREATED' && !mustReplayAttempt(row.create);
    });
    targets.forEach((id) => updateRow(id, (row) => ({ ...row, quote: { ...row.quote, status: 'LOADING' } })));
    await mapWithConcurrency(targets, QUOTE_CONCURRENCY, async (id) => {
      const row = getRow(id);
      if (!row) return;
      const quote = await fetchQuote(row, point);
      if (generation !== generationRef.current) return;
      updateRow(id, (current) => {
        const oldFee = current.quote.fee;
        const changed = quote.status === 'OK' && oldFee !== undefined && oldFee !== quote.fee;
        return { ...current, quote, previousFee: changed ? oldFee : current.previousFee };
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchQuote, updateRow]);

  // ---------------------------------------------------------------- vị trí
  const resolveLocations = useCallback(async (point: PickupPoint) => {
    const generation = generationRef.current;
    const pending = rowsRef.current.filter((row) => row.order.errors.length === 0 && row.location?.status === 'PENDING');
    const cache = new Map<string, Promise<ResolvedLocation>>();
    await mapWithConcurrency(pending, GEOCODE_CONCURRENCY, async (row) => {
      const key = row.order.receiverAddress.trim().toLowerCase();
      if (!cache.has(key)) {
        cache.set(key, geocodeAddress(row.order.receiverAddress, { token: MAPBOX_TOKEN, proximity: [point.lng, point.lat] })
          .catch((): ResolvedLocation => ({ status: 'FAILED', source: 'GEOCODE', message: 'Không tra được vị trí — thử lại hoặc chọn trên bản đồ.' })));
      }
      const location = await cache.get(key)!;
      if (generation !== generationRef.current) return;
      updateRow(row.order.id, (current) => ({ ...current, location }));
    });
  }, [updateRow]);

  // ---------------------------------------------------------------- tải file
  const startNewImport = (file: File) => {
    const proceed = () => void handleFile(file);
    if (rowsRef.current.some((row) => hasUncertainOutcome(row.create))) {
      setDialog({ kind: 'discard', then: proceed });
    } else {
      proceed();
    }
  };

  const handleFile = async (file: File) => {
    if (!pickup) {
      toast.error('Chọn điểm lấy hàng trước khi tải file.');
      return;
    }
    generationRef.current += 1;
    const generation = generationRef.current;
    if (userId) removeKey(sessionKey(userId));
    setResumable(null);
    setLockedPickup(null);
    setIsReading(true);
    setFileErrors([]);
    setNotices([]);
    setRunError(null);
    setRunProgress(null);
    setFilter('all');
    commitRows([]);
    setFileName(file.name);
    try {
      const { rows: sheetRows, notices: fileNotices, bytes } = await readImportFile(file, file.name);
      const hash = await sha256Hex(bytes);
      const parsed = parseImportRows(sheetRows, { savedAddresses: savedAddresses ?? [] });
      if (generation !== generationRef.current) return;
      setFileHash(hash);
      const allNotices = [...fileNotices, ...parsed.notices];
      const previous = userId ? (readJson<HistoryEntry[]>(historyKey(userId)) ?? []).find((entry) => entry.hash === hash && Date.now() - entry.at < HISTORY_TTL_MS) : undefined;
      if (previous) {
        allNotices.unshift(`Cảnh báo: file này (nội dung giống hệt) đã được dùng để tạo ${previous.created} đơn lúc ${new Date(previous.at).toLocaleString('vi-VN')}. Tạo tiếp sẽ sinh đơn trùng.`);
      }
      setNotices(allNotices);
      if (parsed.fileErrors.length > 0) {
        setFileErrors(parsed.fileErrors);
        setStage('upload');
        return;
      }
      commitRows(parsed.orders.map((order) => ({
        order,
        location: order.errors.length > 0 ? order.location : order.location ?? { status: 'PENDING', source: 'GEOCODE' },
        quote: { status: 'IDLE' },
        selected: true,
        create: INITIAL_CREATE_STATE,
      })));
      setStage('review');
      await resolveLocations(pickup);
      if (generation !== generationRef.current) return;
      await quoteRows(rowsRef.current.map((row) => row.order.id), pickup);
    } catch (error) {
      setFileErrors([error instanceof ImportFileError ? error.message : 'Không đọc được file.']);
      setStage('upload');
    } finally {
      if (generation === generationRef.current) setIsReading(false);
    }
  };

  // Đổi điểm lấy sau khi đã báo giá → mọi báo giá cũ không còn đúng.
  const changePickup = (choice: string) => {
    setPickupChoice(choice);
    const point = pickupOptions.find((option) => option.id === choice)?.point;
    if (stage === 'review' && point && rowsRef.current.length > 0) {
      void quoteRows(rowsRef.current.map((row) => row.order.id), point);
    }
  };

  // ---------------------------------------------------------------- tạo đơn
  const runCreate = async (ids: string[]) => {
    if (!pickup || !userId || !enterprise) return;
    setDialog(null);
    setRunError(null);
    stopRef.current = false;
    setLockedPickup(pickup);
    setStage('running');
    const point = pickup;

    let balance = wallet?.balance ?? 0;
    try {
      const latest = await refetchWallet();
      if (latest.data) balance = latest.data.balance;
    } catch {
      // dùng số dư đã có
    }
    const budget = new WalletBudget(balance);
    const targets = ids.filter((id) => {
      const row = getRow(id);
      return row && (mustReplayAttempt(row.create) || isCreatable(row));
    });
    setRunProgress({ done: 0, total: targets.length });
    persistSession(true);

    let processed = 0;
    for (const id of targets) {
      if (stopRef.current) break;
      let row = getRow(id);
      if (!row) continue;
      const replay = mustReplayAttempt(row.create);

      if (!replay) {
        if (!isCreatable(row)) continue;
        // Báo giá sắp hết hạn: lấy giá mới; giá khác giá đã hiển thị thì KHÔNG tạo, chờ xác nhận lại.
        if (!isQuoteFresh(row.quote.expiresAt, Date.now())) {
          const fresh = await fetchQuote(row, point);
          if (fresh.status !== 'OK') {
            updateRow(id, (current) => ({ ...current, quote: fresh, create: { ...current.create, status: 'FAILED', message: fresh.message } }));
            processed += 1;
            setRunProgress({ done: processed, total: targets.length });
            continue;
          }
          if (fresh.fee !== row.quote.fee) {
            updateRow(id, (current) => ({
              ...current,
              quote: fresh,
              previousFee: current.quote.fee,
              create: {
                ...current.create,
                status: 'PRICE_CHANGED',
                message: `Báo giá cũ đã hết hạn, giá mới ${money(fresh.fee ?? 0)} (trước ${money(current.quote.fee ?? 0)}) — chưa tạo. Xem lại rồi bấm tạo lần nữa.`,
              },
            }));
            processed += 1;
            setRunProgress({ done: processed, total: targets.length });
            continue;
          }
          updateRow(id, (current) => ({ ...current, quote: fresh }));
          row = getRow(id)!;
        }
        if (row.order.paymentMethod === 'PREPAID' && !budget.canAfford(row.quote.fee ?? 0)) {
          updateRow(id, (current) => ({
            ...current,
            create: { ...current.create, status: 'SKIPPED', message: `Ví không đủ cho đơn này (còn ${money(budget.available)}) — chưa gửi tạo đơn.` },
          }));
          processed += 1;
          setRunProgress({ done: processed, total: targets.length });
          continue;
        }
      }

      const current = row;
      const { attempt } = prepareAttempt(current.create, () => JSON.stringify(buildImportCreatePayload({
        order: current.order,
        location: current.location as ResolvedLocation,
        pickup: point,
        sender,
        customerId: userId,
        enterpriseId: enterprise.id,
        quoteId: current.quote.quoteId as string,
      })));
      updateRow(id, (value) => ({ ...value, create: markSending(value.create, attempt) }));
      persistSession(true);

      let httpStatus: number | null = null;
      let body: unknown = null;
      try {
        const response = await authFetch('/api/v1/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.key },
          body: attempt.body,
        });
        httpStatus = response.status;
        body = await response.json().catch(() => null);
      } catch {
        httpStatus = null;
      }
      const outcome = classifyCreateResponse(httpStatus, body);
      updateRow(id, (value) => ({
        ...value,
        create: applyOutcome(value.create, outcome),
        // Báo giá bị server từ chối (hết hạn/không khớp) → lần tạo lại phải báo giá mới.
        quote: outcome.kind === 'QUOTE_STALE' ? { ...value.quote, expiresAt: undefined } : value.quote,
      }));
      if (!replay && current.order.paymentMethod === 'PREPAID' && (outcome.kind === 'CREATED' || outcome.kind === 'PAYMENT_PENDING')) {
        budget.spend(outcome.shippingFee ?? current.quote.fee ?? 0);
      }
      persistSession(true);
      processed += 1;
      setRunProgress({ done: processed, total: targets.length });
      if (outcome.kind === 'REJECTED' && outcome.fatal) {
        setRunError(`Đã dừng: ${outcome.message}`);
        break;
      }
    }

    const finalRows = rowsRef.current;
    const anyUncertain = finalRows.some((value) => hasUncertainOutcome(value.create));
    persistSession(false);
    if (!anyUncertain && userId) removeKey(sessionKey(userId));
    recordHistory(finalRows.filter((value) => value.create.status === 'CREATED' || value.create.status === 'PAYMENT_PENDING').length);
    void refetchWallet();
    setStage('done');
    if (stopRef.current) toast('Đã tạm dừng. Các đơn chưa gửi vẫn giữ nguyên.');
  };

  // Rời trang khi đang gửi → hỏi lại (phiên vẫn được lưu để mở lại).
  useEffect(() => {
    if (stage !== 'running') return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [stage]);

  const canClose = stage !== 'running';
  const requestClose = useCallback(() => {
    if (canClose) onClose();
  }, [canClose, onClose]);

  // Esc đóng modal — trừ khi đang mở hộp thoại con (chúng tự xử lý Esc).
  const hasInnerDialog = Boolean(dialog) || editingId !== null;
  useEffect(() => {
    if (hasInnerDialog) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [hasInnerDialog, requestClose]);

  // ---------------------------------------------------------------- số liệu
  const counts = useMemo(() => {
    const result = { total: rows.length, errors: 0, confirm: 0, ready: 0, created: 0, pending: 0, uncertain: 0, failed: 0 };
    for (const row of rows) {
      const status = row.create.status;
      if (status === 'CREATED') result.created += 1;
      else if (status === 'PAYMENT_PENDING') result.pending += 1;
      else if (status === 'UNKNOWN' || status === 'SENDING') result.uncertain += 1;
      else if (['FAILED', 'PRICE_CHANGED', 'SKIPPED', 'NEEDS_REVIEW'].includes(status)) result.failed += 1;
      if (row.order.errors.length > 0 || row.location?.status === 'FAILED' || row.quote.status === 'FAILED') result.errors += 1;
      else if (row.location?.status === 'NEEDS_CONFIRM') result.confirm += 1;
      if (isCreatable(row)) result.ready += 1;
    }
    return result;
  }, [rows]);

  const selectedIds = useMemo(() => rows.filter((row) => row.selected && isCreatable(row)).map((row) => row.order.id), [rows]);
  const uncertainIds = useMemo(() => rows.filter((row) => mustReplayAttempt(row.create)).map((row) => row.order.id), [rows]);

  const totalsFor = useCallback((ids: string[]) => {
    const picked = rows.filter((row) => ids.includes(row.order.id));
    let fee = 0;
    let prepaid = 0;
    let codGoods = 0;
    let packages = 0;
    for (const row of picked) {
      const summary = orderPackageSummary(row.order);
      fee += rowFee(row);
      packages += summary.packageCount;
      if (row.order.paymentMethod === 'PREPAID') prepaid += rowFee(row);
      else codGoods += summary.declaredTotal;
    }
    return { count: picked.length, fee, prepaid, codGoods, packages };
  }, [rows]);

  const selectedTotals = totalsFor(selectedIds);
  const balance = wallet?.balance ?? 0;
  const shortfall = Math.max(0, selectedTotals.prepaid - Math.max(0, balance));
  const { data: depositQr } = useGetDepositQrQuery(
    { userId: userId!, amount: shortfall },
    { skip: !userId || shortfall <= 0 },
  );
  const quoting = rows.some((row) => row.quote.status === 'LOADING' || row.location?.status === 'PENDING');
  const earliestExpiry = rows
    .filter((row) => row.selected && isCreatable(row) && row.quote.expiresAt)
    .map((row) => Date.parse(row.quote.expiresAt as string))
    .sort((a, b) => a - b)[0];

  const blockers: string[] = [];
  if (!isApproved) blockers.push(enterprise?.verifyStatus === 'REJECTED' ? 'Hồ sơ doanh nghiệp đã bị từ chối nên chưa thể tạo đơn.' : 'Hồ sơ doanh nghiệp đang chờ duyệt nên chưa thể tạo đơn.');
  if (!sender.name || !sender.phone) blockers.push('Hồ sơ doanh nghiệp chưa có tên hoặc số điện thoại liên hệ — cập nhật ở trang Tài khoản trước khi tạo đơn.');
  if (balance < 0) blockers.push(`Ví doanh nghiệp đang âm ${money(-balance)} — nạp tiền trước khi tạo đơn mới.`);
  if (shortfall > 0) blockers.push(`Ví thiếu ${money(shortfall)} cho các đơn trả phí ship qua ví — nạp thêm hoặc bỏ chọn bớt đơn.`);
  if (!pickup) blockers.push('Chưa chọn điểm lấy hàng.');

  const canStart = stage !== 'running' && selectedIds.length > 0 && blockers.length === 0 && !quoting;

  const visibleRows = rows.filter((row) => {
    if (filter === 'problem') return rowStatus(row).tone === 'red';
    if (filter === 'confirm') return row.location?.status === 'NEEDS_CONFIRM' && row.create.status === 'IDLE';
    if (filter === 'ready') return isCreatable(row);
    return true;
  });

  // ---------------------------------------------------------------- hành động
  const confirmAllApproximate = () => {
    commitRows(rowsRef.current.map((row) => (row.location?.status === 'NEEDS_CONFIRM'
      ? { ...row, location: { ...row.location, status: 'OK', message: undefined } }
      : row)));
    setDialog(null);
  };

  const saveManualLocation = (id: string, location: { lng: number; lat: number; matchedAddress: string }) => {
    setEditingId(null);
    updateRow(id, (row) => ({
      ...row,
      location: { status: 'OK', source: 'MANUAL', ...location },
      quote: { status: 'IDLE' },
      previousFee: undefined,
      create: row.create.status === 'IDLE' || mustReplayAttempt(row.create) ? row.create : { ...row.create, status: 'IDLE', message: undefined },
    }));
    if (pickup) void quoteRows([id], pickup);
  };

  const requoteAll = () => {
    if (!pickup) return;
    void quoteRows(rowsRef.current.filter((row) => row.create.status !== 'CREATED').map((row) => row.order.id), pickup);
  };

  const downloadTemplate = async (kind: 'xlsx' | 'csv') => {
    try {
      if (kind === 'xlsx') downloadBlob(await buildTemplateXlsx(), 'mau-tao-don-hang-loat.xlsx');
      else downloadBlob(new Blob([buildTemplateCsv()], { type: 'text/csv;charset=utf-8' }), 'mau-tao-don-hang-loat.csv');
    } catch {
      toast.error('Không tạo được file mẫu.');
    }
  };

  const resultTable = () => buildResultTable(rowsRef.current.map((row) => row.order), (id) => {
    const row = getRow(id)!;
    const status = rowStatus(row);
    const sent = row.create.status !== 'IDLE';
    return {
      status: sent ? CREATE_STATUS_LABELS[row.create.status] : status.tone === 'red' ? status.label : 'Chưa tạo',
      orderCode: row.create.status === 'CREATED' || row.create.status === 'PAYMENT_PENDING' ? row.create.orderCode ?? '' : '',
      fee: row.quote.fee !== undefined || row.create.chargedFee !== undefined ? rowFee(row) : null,
      detail: [...status.details, ...row.order.warnings].filter(Boolean).join(' | '),
    };
  });

  const downloadResult = async (kind: 'xlsx' | 'csv') => {
    const base = fileName.replace(/\.[^.]+$/, '') || 'nhap-don';
    try {
      if (kind === 'xlsx') {
        const blob = await buildResultXlsx(resultTable());
        downloadBlob(new Blob([blob], { type: XLSX_MIME }), `ket-qua-${base}.xlsx`);
      } else {
        downloadBlob(new Blob([toCsv(resultTable())], { type: 'text/csv;charset=utf-8' }), `ket-qua-${base}.csv`);
      }
    } catch {
      toast.error('Không tạo được file kết quả.');
    }
  };

  const toggleAll = (checked: boolean) => {
    commitRows(rowsRef.current.map((row) => (isCreatable(row) ? { ...row, selected: checked } : row)));
  };

  // Đơn đã gửi nhưng chưa thành (lỗi, đổi giá, bỏ qua vì ví) — tạo lại bằng key mới.
  const hasRetryable = rows.some((row) => row.selected && isCreatable(row) && row.create.status !== 'IDLE');
  const createTargetIds = selectedIds;
  const editingRow = editingId ? rows.find((row) => row.order.id === editingId) ?? null : null;

  // ---------------------------------------------------------------- giao diện
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm animate-in fade-in duration-200"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose(); }}
    >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
      className="flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-3xl bg-surface-paper shadow-xl animate-in zoom-in-95 duration-200"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-strong bg-white px-6 py-4">
        <div>
          <h1 id="bulk-import-title" className="text-xl font-bold text-slate-heading">Tạo đơn hàng loạt</h1>
          <p className="mt-0.5 text-sm text-slate-muted">
            Tải file Excel/CSV để tạo nhiều đơn cùng lúc. Mỗi đơn vẫn được kiểm tra, báo giá và giữ phí ship như tạo đơn lẻ.
          </p>
        </div>
        <button
          type="button"
          onClick={requestClose}
          disabled={!canClose}
          title={canClose ? 'Đóng' : 'Đang tạo đơn — bấm "Tạm dừng" và chờ xong lượt rồi mới đóng'}
          aria-label="Đóng"
          className="rounded-full p-2 text-slate-muted transition-colors hover:bg-slate-100 hover:text-slate-heading disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
      <div className="space-y-6">
        <header className="flex flex-wrap justify-end gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void downloadTemplate('xlsx')} className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-white px-4 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> File mẫu .xlsx
            </button>
            <button type="button" onClick={() => void downloadTemplate('csv')} className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-white px-4 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50">
              <Download className="h-4 w-4" /> File mẫu .csv
            </button>
          </div>
        </header>

        {resumable && (
          <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 md:flex-row md:items-center md:justify-between" role="status">
            <span>
              Phiên nhập <strong>{resumable.fileName}</strong> lúc {new Date(resumable.savedAt).toLocaleString('vi-VN')} chưa hoàn tất
              {resumable.rows.some((row) => hasUncertainOutcome(row.create)) ? ' — còn đơn chưa rõ đã tạo hay chưa' : ''}. Mở lại để kiểm tra mà không tạo trùng.
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={resumeSession} className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700">Mở lại phiên</button>
              <button
                type="button"
                onClick={() => setDialog({ kind: 'discard', then: () => { if (userId) removeKey(sessionKey(userId)); setResumable(null); } })}
                className="rounded-lg border border-amber-300 px-3 py-1.5 font-medium hover:bg-amber-100"
              >
                Bỏ qua
              </button>
            </div>
          </div>
        )}

        {/* Bước 1: điểm lấy + file */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-border-strong/50 bg-surface-main p-5 shadow-sm lg:col-span-1">
            <h2 className="flex items-center gap-2 font-semibold text-slate-heading"><MapPin className="h-4 w-4 text-primary-blue" /> Điểm lấy hàng cho cả file</h2>
            {pickupOptions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-muted">
                {isAddressBookLoading ? 'Đang tải sổ địa chỉ…' : (
                  <>Chưa có địa chỉ lấy hàng. <Link href="/dashboard/account" className="font-semibold text-primary-blue underline">Thêm vào sổ địa chỉ</Link>.</>
                )}
              </p>
            ) : (
              <select
                value={lockedPickup ? '' : pickupChoice}
                disabled={Boolean(lockedPickup) || stage === 'running'}
                onChange={(event) => changePickup(event.target.value)}
                className="mt-3 w-full rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-heading focus:outline-none focus:ring-2 focus:ring-primary-blue/20 disabled:bg-slate-50"
                aria-label="Điểm lấy hàng"
              >
                {lockedPickup && <option value="">{lockedPickup.label ? `${lockedPickup.label} — ` : ''}{lockedPickup.address}</option>}
                {pickupOptions.map((option) => (
                  <option key={option.id} value={option.id}>{option.title}</option>
                ))}
              </select>
            )}
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-muted">Người gửi</dt><dd className="text-right font-medium text-slate-heading">{sender.name || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-muted">SĐT người gửi</dt><dd className="text-right font-medium text-slate-heading">{sender.phone || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-muted">Số dư ví</dt><dd className="text-right font-semibold tabular-nums text-slate-heading">{wallet ? money(balance) : '—'}</dd></div>
            </dl>
            {lockedPickup && <p className="mt-3 text-xs text-slate-muted">Điểm lấy đã chốt cho phiên này vì đã có đơn được gửi.</p>}
          </div>

          <div
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-colors lg:col-span-2 ${
              isDragging ? 'border-primary-blue bg-blue-50/60' : 'border-border-strong bg-surface-main'
            }`}
            onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              const file = event.dataTransfer.files?.[0];
              if (file && stage !== 'running') startNewImport(file);
            }}
          >
            {isReading && stage === 'upload' ? (
              <Loader2 className="h-8 w-8 animate-spin text-primary-blue" />
            ) : (
              <Upload className="h-8 w-8 text-primary-blue" />
            )}
            <p className="mt-3 font-semibold text-slate-heading">{fileName ? `File: ${fileName}` : 'Kéo thả file vào đây'}</p>
            <p className="mt-1 text-sm text-slate-muted">
              .xlsx hoặc .csv (UTF-8) · tối đa {MAX_IMPORT_ROWS} dòng · {MAX_IMPORT_FILE_BYTES / 1024 / 1024} MB
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) startNewImport(file);
              }}
            />
            <button
              type="button"
              disabled={stage === 'running' || !pickup}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 rounded-xl bg-primary-blue px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-500/20 hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:shadow-none"
            >
              {fileName ? 'Chọn file khác' : 'Chọn file'}
            </button>
          </div>
        </section>

        {fileErrors.length > 0 && (
          <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            <p className="font-semibold">Không nhập được file:</p>
            <ul className="mt-1 list-disc pl-5">{fileErrors.map((message) => <li key={message}>{message}</li>)}</ul>
          </div>
        )}
        {notices.length > 0 && (
          <ul className="space-y-1 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-body">
            {notices.map((message) => (
              <li key={message} className={message.startsWith('Cảnh báo') ? 'font-semibold text-amber-800' : ''}>{message}</li>
            ))}
          </ul>
        )}

        {rows.length > 0 && (
          <>
            {/* Tổng hợp */}
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <SummaryTile label="Đơn trong file" value={VND.format(counts.total)} hint={quoting ? 'Đang tìm vị trí & báo giá…' : `${counts.ready} đơn sẵn sàng tạo`} />
              <SummaryTile label="Có lỗi" value={VND.format(counts.errors)} tone={counts.errors > 0 ? 'red' : undefined} hint="Sửa file rồi tải lên lại" />
              <SummaryTile label="Cần xác nhận vị trí" value={VND.format(counts.confirm)} tone={counts.confirm > 0 ? 'amber' : undefined} />
              <SummaryTile label="Phí ship đơn đã chọn" value={money(selectedTotals.fee)} hint={`${selectedTotals.count} đơn · ${selectedTotals.packages} kiện`} />
              <SummaryTile
                label="Trừ ví (giữ khi tạo)"
                value={money(selectedTotals.prepaid)}
                tone={shortfall > 0 ? 'red' : undefined}
                hint={`Thu hộ COD (tiền hàng): ${money(selectedTotals.codGoods)}`}
              />
            </section>

            {shortfall > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                  <Wallet className="h-4 w-4" /> Ví thiếu {money(shortfall)} cho các đơn trả phí ship qua ví. Nạp đúng nội dung bên dưới, số dư tự cập nhật.
                </p>
                {depositQr && (
                  <div className="mt-3 flex items-center gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={depositQr.qrImageUrl} alt={`Mã VietQR nạp ${money(shortfall)}`} className="h-28 w-28 rounded-md bg-white object-contain" />
                    <dl className="space-y-1 text-xs text-amber-900">
                      <div><dt className="inline text-amber-700">Ngân hàng: </dt><dd className="inline font-semibold">{depositQr.bankName}</dd></div>
                      <div><dt className="inline text-amber-700">Số tài khoản: </dt><dd className="inline font-mono font-semibold">{depositQr.accountNumber}</dd></div>
                      <div><dt className="inline text-amber-700">Chủ tài khoản: </dt><dd className="inline font-semibold">{depositQr.accountHolder}</dd></div>
                      <div><dt className="inline text-amber-700">Nội dung: </dt><dd className="inline break-all font-mono font-semibold">{depositQr.transferContent}</dd></div>
                    </dl>
                  </div>
                )}
                <button type="button" onClick={() => void refetchWallet()} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-amber-800 hover:underline">
                  <RefreshCw className="h-4 w-4" /> Cập nhật số dư
                </button>
              </div>
            )}

            {/* Thanh hành động */}
            <section className="flex flex-col gap-3 rounded-2xl border border-border-strong/50 bg-surface-main p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap rounded-xl bg-slate-100 p-1 text-sm">
                {([
                  ['all', `Tất cả (${counts.total})`],
                  ['problem', `Lỗi (${rows.filter((row) => rowStatus(row).tone === 'red').length})`],
                  ['confirm', `Cần xác nhận (${counts.confirm})`],
                  ['ready', `Sẵn sàng (${counts.ready})`],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key)}
                    className={`rounded-lg px-3 py-1 font-medium transition-colors ${filter === key ? 'bg-white text-slate-heading shadow-sm' : 'text-slate-muted hover:text-slate-heading'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {counts.confirm > 0 && stage !== 'running' && (
                  <button type="button" onClick={() => setDialog({ kind: 'confirmAll' })} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100">
                    Xác nhận {counts.confirm} vị trí gần đúng
                  </button>
                )}
                {stage !== 'running' && (
                  <button type="button" onClick={requoteAll} disabled={quoting} className="inline-flex items-center gap-1.5 rounded-xl border border-border-strong bg-white px-3 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50 disabled:opacity-50">
                    <RefreshCw className="h-4 w-4" /> Báo giá lại
                  </button>
                )}
                {(stage === 'done' || stage === 'running' || counts.created > 0) && (
                  <>
                    <button type="button" onClick={() => void downloadResult('xlsx')} className="inline-flex items-center gap-1.5 rounded-xl border border-border-strong bg-white px-3 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50">
                      <Download className="h-4 w-4" /> Kết quả .xlsx
                    </button>
                    <button type="button" onClick={() => void downloadResult('csv')} className="rounded-xl border border-border-strong bg-white px-3 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50">
                      .csv
                    </button>
                  </>
                )}
                {stage === 'running' ? (
                  <button type="button" onClick={() => { stopRef.current = true; }} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                    <PauseCircle className="h-4 w-4" /> Tạm dừng
                  </button>
                ) : (
                  <>
                    {uncertainIds.length > 0 && (
                      <button type="button" onClick={() => void runCreate(uncertainIds)} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
                        <RefreshCw className="h-4 w-4" /> Kiểm tra lại {uncertainIds.length} đơn chưa rõ
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!canStart || createTargetIds.length === 0}
                      onClick={() => setDialog({ kind: 'create', ids: createTargetIds })}
                      className="rounded-xl bg-primary-blue px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-500/20 hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:shadow-none"
                    >
                      {stage === 'done' && hasRetryable ?`Tạo lại / tạo tiếp ${createTargetIds.length} đơn` : `Tạo ${createTargetIds.length} đơn`}
                    </button>
                  </>
                )}
              </div>
            </section>

            {stage !== 'running' && blockers.length > 0 && selectedIds.length > 0 && (
              <ul className="space-y-1 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="status">
                {blockers.map((message) => <li key={message}>{message}</li>)}
              </ul>
            )}
            {earliestExpiry && stage === 'review' && (
              <p className="text-xs text-slate-muted">
                Giá được giữ tới {new Date(earliestExpiry).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}; quá giờ, đơn nào đổi giá sẽ không được tạo cho tới khi bạn xác nhận lại giá mới.
              </p>
            )}

            {runProgress && (stage === 'running' || stage === 'done') && (
              <div className="rounded-2xl border border-border-strong/50 bg-surface-main p-4 shadow-sm">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-heading">
                    {stage === 'running' ? 'Đang tạo đơn…' : 'Đã xử lý xong lượt tạo'} {runProgress.done}/{runProgress.total}
                  </span>
                  <span className="text-slate-muted">
                    Đã tạo {counts.created} · Chờ giữ tiền {counts.pending} · Chưa rõ {counts.uncertain} · Chưa thành công {counts.failed}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-primary-blue transition-all" style={{ width: `${runProgress.total ? (runProgress.done / runProgress.total) * 100 : 0}%` }} />
                </div>
                {stage === 'running' && <p className="mt-2 text-xs text-slate-muted">Giữ cửa sổ này mở tới khi xong. Lỡ tải lại trang, mở lại &quot;Tạo đơn hàng loạt&quot; để kiểm tra các đơn đang gửi dở — không tạo trùng.</p>}
                {stage === 'done' && counts.created + counts.pending > 0 && (
                  <p className="mt-2 text-sm text-slate-body">
                    <CheckCircle2 className="mr-1 inline h-4 w-4 text-emerald-600" />
                    Đơn đã tạo nằm trong <Link href="/dashboard/history" className="font-semibold text-primary-blue underline">Lịch sử đơn hàng</Link>.
                  </p>
                )}
              </div>
            )}
            {runError && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">{runError}</p>}

            {/* Bảng đơn */}
            <section className="overflow-hidden rounded-2xl border border-border-strong/50 bg-surface-main shadow-sm">
              <div className="max-h-[60vh] overflow-auto">
                <table className="w-full min-w-[1100px] text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-muted">
                    <tr>
                      <th className="w-10 px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label="Chọn tất cả đơn sẵn sàng"
                          disabled={stage === 'running'}
                          checked={counts.ready > 0 && rows.filter(isCreatable).every((row) => row.selected)}
                          onChange={(event) => toggleAll(event.target.checked)}
                          className="h-4 w-4 accent-blue-600"
                        />
                      </th>
                      <th className="px-3 py-2 font-semibold">Dòng</th>
                      <th className="px-3 py-2 font-semibold">Người nhận</th>
                      <th className="px-3 py-2 font-semibold">Địa chỉ giao / vị trí</th>
                      <th className="px-3 py-2 font-semibold">Hàng</th>
                      <th className="px-3 py-2 font-semibold">Thanh toán</th>
                      <th className="px-3 py-2 text-right font-semibold">Phí ship</th>
                      <th className="px-3 py-2 font-semibold">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-strong/40 align-top">
                    {visibleRows.map((row) => {
                      const { order, location, quote, create } = row;
                      const status = rowStatus(row);
                      const summary = orderPackageSummary(order);
                      const creatable = isCreatable(row);
                      const editable = stage !== 'running' && order.errors.length === 0 && canSubmit(create) && !mustReplayAttempt(create);
                      return (
                        <tr key={order.id} className={create.status === 'CREATED' ? 'bg-emerald-50/30' : ''}>
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Chọn đơn dòng ${order.lines.join(', ')}`}
                              disabled={!creatable || stage === 'running'}
                              checked={creatable && row.selected}
                              onChange={(event) => updateRow(order.id, (value) => ({ ...value, selected: event.target.checked }))}
                              className="h-4 w-4 accent-blue-600"
                            />
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-body">
                            {order.lines.length > 1 ? `${order.lines[0]}–${order.lines[order.lines.length - 1]}` : order.lines[0]}
                            {order.reference && <p className="text-xs text-slate-muted">{order.reference}</p>}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-slate-heading">{order.receiverName || '—'}</p>
                            <p className="text-xs tabular-nums text-slate-muted">{order.receiverPhone || '—'}</p>
                          </td>
                          <td className="max-w-[320px] px-3 py-3">
                            {order.receiverLabel && <p className="text-xs font-semibold text-orange-600">→ {order.receiverLabel}</p>}
                            <p className="text-slate-heading">{order.receiverAddress || '—'}</p>
                            {location?.matchedAddress && location.source !== 'SAVED_ADDRESS' && (
                              <p className="mt-0.5 text-xs text-slate-muted">Bản đồ: {location.matchedAddress}</p>
                            )}
                            {location && location.status !== 'PENDING' && order.errors.length === 0 && (
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                {location.status === 'NEEDS_CONFIRM' && editable && (
                                  <button
                                    type="button"
                                    onClick={() => updateRow(order.id, (value) => ({ ...value, location: { ...value.location!, status: 'OK', message: undefined } }))}
                                    className="rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-200"
                                  >
                                    Đúng vị trí
                                  </button>
                                )}
                                {editable && (
                                  <button type="button" onClick={() => setEditingId(order.id)} className="font-semibold text-primary-blue hover:underline">
                                    {location.status === 'FAILED' ? 'Chọn vị trí' : 'Sửa vị trí'}
                                  </button>
                                )}
                                {location.status === 'OK' && (
                                  <span className="text-emerald-700">
                                    {location.source === 'MANUAL' ? 'Đã chọn tay' : location.source === 'FILE' ? 'Toạ độ trong file' : location.source === 'SAVED_ADDRESS' ? 'Sổ địa chỉ' : 'Đã xác nhận'}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {order.items.map((item) => (
                              <p key={item.line} className="text-slate-heading">
                                {item.itemName} <span className="text-slate-muted">× {item.quantity}</span>
                              </p>
                            ))}
                            {order.items.length > 0 && (
                              <p className="text-xs text-slate-muted">
                                {summary.packageCount} kiện · {summary.totalWeightKg.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} kg
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <p className="font-medium text-slate-heading">{order.paymentMethod === 'PREPAID' ? 'Trừ ví' : order.paymentMethod === 'COD' ? 'COD' : '—'}</p>
                            <p className="text-xs text-slate-muted">{order.serviceType === 'EXPRESS' ? 'Hỏa tốc' : 'Tiêu chuẩn'}</p>
                            {order.paymentMethod === 'COD' && summary.declaredTotal > 0 && (
                              <p className="text-xs text-slate-muted">Thu hộ {money(summary.declaredTotal)}</p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                            {quote.status === 'LOADING' ? (
                              <Loader2 className="ml-auto h-4 w-4 animate-spin text-slate-muted" />
                            ) : quote.fee !== undefined || create.chargedFee !== undefined ? (
                              <>
                                <p className="font-semibold text-slate-heading">{money(rowFee(row))}</p>
                                {row.previousFee !== undefined && row.previousFee !== quote.fee && (
                                  <p className="text-xs text-amber-700 line-through">{money(row.previousFee)}</p>
                                )}
                                {quote.distanceKm !== undefined && Number.isFinite(quote.distanceKm) && (
                                  <p className="text-xs text-slate-muted">{quote.distanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km</p>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-muted">—</span>
                            )}
                          </td>
                          <td className="max-w-[300px] px-3 py-3">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${TONE_CLASSES[status.tone]}`}>
                              {status.tone === 'blue' && <Loader2 className="h-3 w-3 animate-spin" />}
                              {status.tone === 'red' && <AlertTriangle className="h-3 w-3" />}
                              {status.label}
                            </span>
                            {create.orderCode && (create.status === 'CREATED' || create.status === 'PAYMENT_PENDING' || create.status === 'NEEDS_REVIEW') && (
                              <p className="mt-1 font-mono text-xs font-semibold text-slate-heading">{create.orderCode}</p>
                            )}
                            {status.details.filter(Boolean).length > 0 && (
                              <ul className="mt-1 space-y-0.5 text-xs text-slate-body">
                                {status.details.filter(Boolean).map((detail) => <li key={detail}>{detail}</li>)}
                              </ul>
                            )}
                            {order.warnings.length > 0 && (
                              <ul className="mt-1 space-y-0.5 text-xs text-amber-700">
                                {order.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                              </ul>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {visibleRows.length === 0 && (
                      <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-muted">Không có đơn nào trong mục này.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
      </div>
    </div>

      {editingRow && (
        <LocationEditorModal
          receiverName={editingRow.order.receiverName}
          fileAddress={editingRow.order.receiverAddress}
          initial={editingRow.location?.lng !== undefined && editingRow.location?.lat !== undefined
            ? { lng: editingRow.location.lng, lat: editingRow.location.lat, matchedAddress: editingRow.location.matchedAddress }
            : null}
          proximity={pickup ? [pickup.lng, pickup.lat] : undefined}
          onClose={() => setEditingId(null)}
          onSave={(location) => saveManualLocation(editingRow.order.id, location)}
        />
      )}

      {dialog?.kind === 'create' && (() => {
        const totals = totalsFor(dialog.ids);
        return (
          <ConfirmDialog
            eyebrow="Tạo đơn hàng loạt"
            title={`Tạo ${totals.count} đơn?`}
            confirmLabel={`Tạo ${totals.count} đơn`}
            onClose={() => setDialog(null)}
            onConfirm={() => void runCreate(dialog.ids)}
          >
            <ul className="list-disc space-y-1 pl-5">
              <li>Tổng phí ship: <strong>{money(totals.fee)}</strong> ({totals.packages} kiện).</li>
              <li>Giữ từ ví ngay khi tạo: <strong>{money(totals.prepaid)}</strong> (số dư hiện tại {money(balance)}).</li>
              <li>Đơn COD: người nhận trả phí ship {money(totals.fee - totals.prepaid)} + tiền hàng (giá trị khai báo) {money(totals.codGoods)} khi giao.</li>
              <li>Đơn được gửi lần lượt; đơn nào báo giá hết hạn mà giá đổi sẽ không được tạo cho tới khi bạn xác nhận lại.</li>
            </ul>
          </ConfirmDialog>
        );
      })()}
      {dialog?.kind === 'confirmAll' && (
        <ConfirmDialog
          eyebrow="Vị trí gần đúng"
          title={`Xác nhận ${counts.confirm} vị trí gần đúng?`}
          confirmLabel="Xác nhận tất cả"
          onClose={() => setDialog(null)}
          onConfirm={confirmAllApproximate}
        >
          Các vị trí này chỉ khớp theo tên đường/phường, có thể lệch vài trăm mét tới vài km so với số nhà — phí ship và điều phối sẽ tính theo vị trí này.
          Nên mở &quot;Sửa vị trí&quot; cho các đơn ở đường dài hoặc khi địa chỉ bản đồ khác quận với địa chỉ trong file.
        </ConfirmDialog>
      )}
      {dialog?.kind === 'discard' && (
        <ConfirmDialog
          eyebrow="Phiên chưa hoàn tất"
          title="Bỏ phiên nhập hiện tại?"
          confirmLabel="Bỏ phiên"
          danger
          onClose={() => setDialog(null)}
          onConfirm={() => { const then = dialog.then; setDialog(null); then(); }}
        >
          Còn đơn chưa rõ đã tạo hay chưa. Nếu bỏ phiên, trang không thể kiểm tra lại các đơn đó — hãy xem <Link href="/dashboard/history" className="font-semibold text-primary-blue underline">Lịch sử đơn hàng</Link> trước khi tạo lại để tránh trùng.
        </ConfirmDialog>
      )}
    </div>
  );
}
