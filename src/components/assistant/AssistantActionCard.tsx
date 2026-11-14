'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileImage,
  Loader2,
  MapPin,
  Merge,
  Package,
  RefreshCw,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import {
  ActionPatch,
  AssistantActionView,
  cancelAction,
  confirmAction,
  DraftLocation,
  DraftOrderView,
  downloadAssistantFile,
  formatVnd,
  getAction,
  OrderActionView,
  patchAction,
} from '../../lib/assistant-actions';
import { AttachmentPreviewModal } from './AttachmentPreviewModal';
import { LocationEditorModal } from './LocationEditorModal';
import { WithdrawalActionCard } from './WithdrawalActionCard';
import { packageDefaultsLabel } from '../../lib/packageDefaultsLabel';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';
const POLL_MS = 1_500;

const STATUS_BADGE: Record<AssistantActionView['status'], { label: string; className: string }> = {
  PENDING: { label: 'Chờ bạn xác nhận', className: 'bg-white text-amber-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
  EXECUTING: { label: 'Đang tạo đơn', className: 'bg-white text-blue-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-blue-400' },
  PARTIAL: { label: 'Đã tạo một phần', className: 'bg-white text-amber-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
  DONE: { label: 'Đã tạo xong', className: 'bg-white text-emerald-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400' },
  FAILED: { label: 'Không thành công', className: 'bg-white text-red-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-red-400' },
  CANCELED: { label: 'Đã bỏ', className: 'bg-slate-100 text-slate-500 ring-slate-200' },
  EXPIRED: { label: 'Hết hạn', className: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

const LOCATION_LABEL: Record<DraftLocation['status'], string> = {
  OK: 'Đã có vị trí',
  NEEDS_CONFIRM: 'Vị trí gần đúng — cần ghim lại',
  FAILED: 'Chưa có vị trí — cần ghim',
  PENDING: 'Đang tìm vị trí',
};

const paymentLabel = (method: DraftOrderView['paymentMethod']) =>
  method === 'PREPAID' ? 'Trừ ví doanh nghiệp' : method === 'COD' ? 'Người nhận trả (COD)' : '—';

/** Ảnh bản đồ tĩnh hai điểm lấy (A) – giao (B); sửa vị trí thì mở cửa sổ bản đồ tương tác. */
function staticMapUrl(pickup?: DraftLocation, dropoff?: DraftLocation | null) {
  const pins: string[] = [];
  if (pickup?.lng !== undefined && pickup.lat !== undefined) pins.push(`pin-s-a+2563eb(${pickup.lng},${pickup.lat})`);
  if (dropoff?.lng !== undefined && dropoff.lat !== undefined) pins.push(`pin-s-b+f97316(${dropoff.lng},${dropoff.lat})`);
  if (!MAPBOX_TOKEN || !pins.length) return null;
  return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${pins.join(',')}/auto/640x240@2x?padding=48&access_token=${MAPBOX_TOKEN}`;
}

type Editing =
  | { kind: 'pickup' }
  | { kind: 'order'; order: DraftOrderView }
  | null;

interface AssistantActionCardProps {
  action: AssistantActionView;
  onChange: (action: AssistantActionView) => void;
}

/**
 * Thẻ nháp do trợ lý AI soạn (tạo đơn / rút tiền). Việc thật chỉ chạy khi
 * người dùng bấm nút trên thẻ; server chuyển trạng thái nguyên tử nên bấm hai
 * lần cũng chỉ làm một lần.
 */
export function AssistantActionCard({ action, onChange }: AssistantActionCardProps) {
  if (action.type === 'CREATE_WITHDRAWAL') return <WithdrawalActionCard action={action} onChange={onChange} />;
  return <OrderActionCard action={action} onChange={onChange} />;
}

function OrderActionCard({ action, onChange }: { action: OrderActionView; onChange: (action: AssistantActionView) => void }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<Editing>(null);
  const [reviewed, setReviewed] = React.useState(false);
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;

  // Đợt nhiều đơn chạy nền ở server: hỏi lại tiến độ tới khi xong.
  React.useEffect(() => {
    if (action.status !== 'EXECUTING') return;
    const timer = window.setInterval(() => {
      getAction(action.id)
        .then((next) => onChangeRef.current(next))
        .catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [action.id, action.status]);

  const run = async (key: string, work: () => Promise<AssistantActionView>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      onChange(await work());
    } catch (failure) {
      setError((failure as Error).message);
      // Thẻ có thể đã đổi ở nơi khác (tab khác bấm trước): tải lại trạng thái thật.
      getAction(action.id).then(onChange).catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  const patch = (key: string, body: ActionPatch) => run(key, () => patchAction(action.id, body));

  const { preview } = action;
  const open = action.status === 'PENDING' || action.status === 'PARTIAL';
  const badge = STATUS_BADGE[action.status];
  const isBatch = action.type === 'CREATE_ORDERS_BATCH';
  const fromDocument = preview.source?.kind === 'DOCUMENT';
  const pendingCount = preview.orders.filter(
    (order) => order.included && order.create.status !== 'CREATED' && order.create.status !== 'NEEDS_REVIEW',
  ).length;
  const canConfirm = open && preview.blockers.length === 0 && !busy && (!fromDocument || reviewed);
  const proximity: [number, number] | undefined =
    preview.pickup.location.lng !== undefined && preview.pickup.location.lat !== undefined
      ? [preview.pickup.location.lng, preview.pickup.location.lat]
      : undefined;

  const confirmLabel = isBatch
    ? action.status === 'PARTIAL'
      ? `Tạo tiếp ${pendingCount} đơn còn lại`
      : `Tạo ${pendingCount} đơn`
    : 'Tạo đơn';

  return (
    <div className="mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
        <Package size={16} className="text-blue-600" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {isBatch
            ? `Nháp ${preview.totals.orders} đơn${preview.source ? ` từ ${preview.source.fileName}` : ''}`
            : fromDocument
              ? `Nháp đơn từ ${preview.source?.fileName}`
              : 'Nháp đơn giao hàng'}
        </p>
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${badge.className}`}>
          {badge.label}
        </span>
      </div>

      <div className="space-y-3 px-3.5 py-3 text-sm">
        {fromDocument && preview.source && <DocumentSource fileId={preview.source.fileId} fileName={preview.source.fileName} />}
        <PickupRow
          pickup={preview.pickup}
          editable={open && preview.orders.every((order) => order.editable)}
          onEdit={() => setEditing({ kind: 'pickup' })}
        />

        {isBatch ? (
          <BatchSection
            action={action}
            open={open}
            busy={busy}
            onToggle={(order) => patch(`toggle-${order.id}`, { op: 'set_included', orderId: order.id, included: !order.included })}
            onPin={(order) => setEditing({ kind: 'order', order })}
            onMerge={() => patch('merge', { op: 'merge_same_recipient' })}
          />
        ) : (
          preview.orders[0] && (
            <SingleSection
              order={preview.orders[0]}
              pickupLocation={preview.pickup.location}
              open={open}
              onPin={() => setEditing({ kind: 'order', order: preview.orders[0] })}
            />
          )
        )}

        {preview.notices.length > 0 && (
          <ul className="space-y-0.5 text-xs text-slate-500">
            {preview.notices.map((notice) => (
              <li key={notice}>• {notice}</li>
            ))}
          </ul>
        )}

        {open && preview.blockers.length > 0 && (
          <div className="rounded-xl bg-white px-3 py-2 text-xs text-amber-800 dark:bg-slate-900 dark:text-amber-200 border border-slate-200 dark:border-slate-700">
            <p className="mb-1 flex items-center gap-1.5 font-semibold">
              <AlertTriangle size={13} /> Cần xử lý trước khi tạo
            </p>
            <ul className="space-y-0.5">
              {preview.blockers.slice(0, 6).map((blocker, index) => (
                <li key={`${blocker.code}-${blocker.orderId ?? index}`}>• {blocker.message}</li>
              ))}
              {preview.blockers.length > 6 && <li>• … và {preview.blockers.length - 6} vấn đề khác</li>}
            </ul>
          </div>
        )}

        {(action.error || error) && (
          <p className="rounded-xl bg-white px-3 py-2 text-xs text-red-700 dark:bg-slate-900 dark:text-red-300 border border-slate-200 dark:border-slate-700">
            {error ?? action.error}
          </p>
        )}

        <ResultSection action={action} />
      </div>

      {open && fromDocument && (
        <label className="flex cursor-pointer items-start gap-2 border-t border-slate-100 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-200">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={reviewed}
            onChange={(event) => setReviewed(event.target.checked)}
          />
          <span>
            <span className="font-semibold">Đã kiểm tra:</span> tôi đã đối chiếu tên, SĐT, địa chỉ, cân nặng, kích thước trên thẻ với
            file gốc.
          </span>
        </label>
      )}

      {open && (
        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/30">
          <button
            type="button"
            onClick={() => run('cancel', () => cancelAction(action.id))}
            disabled={!!busy}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 disabled:opacity-50 dark:hover:bg-slate-800"
          >
            Bỏ
          </button>
          <button
            type="button"
            onClick={() => patch('requote', { op: 'requote' })}
            disabled={!!busy}
            title="Báo giá lại"
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 disabled:opacity-50 dark:hover:bg-slate-800"
          >
            <RefreshCw size={13} className={busy === 'requote' ? 'animate-spin' : ''} /> Báo giá lại
          </button>
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => run('confirm', () => confirmAction(action.id, { reviewed: fromDocument ? reviewed : undefined }))}
            disabled={!canConfirm}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
          >
            {busy === 'confirm' && <Loader2 size={13} className="animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      )}
      {action.status === 'EXECUTING' && (
        <div className="flex items-center gap-2 border-t border-slate-100 px-3.5 py-2.5 text-xs text-blue-700 dark:border-slate-800">
          <Loader2 size={13} className="animate-spin" /> Đang tạo đơn — đã xong {preview.totals.created}/
          {preview.totals.included}. Có thể đóng khung chat, việc tạo vẫn tiếp tục.
        </div>
      )}

      {editing && (
        <LocationEditorModal
          kicker={editing.kind === 'pickup' ? 'Vị trí điểm lấy' : 'Vị trí điểm giao'}
          title={editing.kind === 'pickup' ? 'Chọn vị trí lấy hàng' : `Chọn vị trí giao cho ${editing.order.receiverName || 'người nhận'}`}
          referenceAddress={editing.kind === 'pickup' ? preview.pickup.address : editing.order.receiverAddress}
          initial={locationOf(editing.kind === 'pickup' ? preview.pickup.location : editing.order.location)}
          proximity={proximity}
          onClose={() => setEditing(null)}
          onSave={(location) => {
            const target = editing;
            setEditing(null);
            void patch(
              'pin',
              target.kind === 'pickup'
                ? { op: 'set_pickup_location', lng: location.lng, lat: location.lat, address: location.matchedAddress }
                : { op: 'set_order_location', orderId: target.order.id, lng: location.lng, lat: location.lat, address: location.matchedAddress },
            );
          }}
        />
      )}
    </div>
  );
}

/** Đơn do AI đọc từ ảnh/PDF: nhắc rõ và cho mở file gốc để đối chiếu. */
function DocumentSource({ fileId, fileName }: { fileId: string; fileName: string }) {
  const [viewing, setViewing] = React.useState(false);
  return (
    <div className="rounded-xl bg-white px-3 py-2 text-xs text-violet-800 dark:bg-slate-900 dark:text-violet-200 border border-slate-200 dark:border-slate-700">
      <p className="flex items-center gap-1.5">
        <FileImage size={13} className="flex-shrink-0" />
        <span className="min-w-0 flex-1">
          AI đọc từ <span className="font-semibold">{fileName}</span> — có thể đọc nhầm chữ viết tay.
        </span>
        <button
          type="button"
          onClick={() => setViewing(true)}
          className="flex flex-shrink-0 items-center gap-1 font-semibold hover:underline"
        >
          <ExternalLink size={12} /> Xem file gốc
        </button>
      </p>
      {viewing && <AttachmentPreviewModal fileId={fileId} fileName={fileName} onClose={() => setViewing(false)} />}
    </div>
  );
}

const locationOf = (location: DraftLocation | null | undefined) =>
  location?.lng !== undefined && location.lat !== undefined
    ? { lng: location.lng, lat: location.lat, matchedAddress: location.matchedAddress }
    : null;

function LocationBadge({ location }: { location: DraftLocation | null }) {
  if (!location) return <span className="text-[11px] text-amber-600">Chưa có vị trí</span>;
  const ok = location.status === 'OK';
  return (
    <span className={`text-[11px] font-medium ${ok ? 'text-emerald-600' : 'text-amber-600'}`}>
      {LOCATION_LABEL[location.status]}
    </span>
  );
}

function PickupRow({
  pickup,
  editable,
  onEdit,
}: {
  pickup: OrderActionView['preview']['pickup'];
  editable: boolean;
  onEdit: () => void;
}) {
  const needsPin = pickup.location.status !== 'OK';
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-blue-700 dark:bg-slate-900 dark:text-blue-400">
        A
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-500">
          Lấy hàng{pickup.label ? ` · ${pickup.label}` : ''}
          {pickup.origin === 'DEFAULT' && (
            <span className="ml-1 rounded bg-white px-1 py-px text-[11px] font-semibold text-amber-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400">địa chỉ mặc định</span>
          )}
        </p>
        <p className="line-clamp-2 text-[13px]">{pickup.address || pickup.location.message || 'Chưa có địa chỉ lấy hàng'}</p>
        {needsPin && <LocationBadge location={pickup.location} />}
      </div>
      {editable && (needsPin || pickup.location.source !== 'SAVED_ADDRESS') && (
        <PinButton onClick={onEdit} highlight={needsPin} />
      )}
    </div>
  );
}

function PinButton({ onClick, highlight }: { onClick: () => void; highlight?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
        highlight
          ? 'bg-white text-amber-800 hover:bg-slate-50 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400'
          : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
    >
      <MapPin size={12} /> Ghim lại
    </button>
  );
}

function SingleSection({
  order,
  pickupLocation,
  open,
  onPin,
}: {
  order: DraftOrderView;
  pickupLocation: DraftLocation;
  open: boolean;
  onPin: () => void;
}) {
  const mapUrl = staticMapUrl(pickupLocation, order.location);
  const needsPin = order.location?.status !== 'OK';
  const quote = order.quote;
  return (
    <>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-orange-700 dark:bg-slate-900 dark:text-orange-400">
          B
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-500">
            Giao cho <span className="font-semibold text-slate-800 dark:text-slate-100">{order.receiverName}</span> ·{' '}
            {order.receiverPhone}
            {order.receiverLabel ? ` · ${order.receiverLabel}` : ''}
          </p>
          <p className="line-clamp-2 text-[13px]">{order.receiverAddress}</p>
          {(needsPin || order.location?.source === 'GEOCODE') && <LocationBadge location={order.location} />}
          {order.location?.status === 'NEEDS_CONFIRM' && order.location.matchedAddress && (
            <p className="text-xs text-slate-400">Bản đồ khớp: {order.location.matchedAddress}</p>
          )}
        </div>
        {open && order.editable && <PinButton onClick={onPin} highlight={needsPin} />}
      </div>

      {mapUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mapUrl} alt="Bản đồ điểm lấy (A) và điểm giao (B)" className="h-32 w-full rounded-xl object-cover" />
      )}

      <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
        {order.items.map((item) => (
          <p key={item.line} className="flex justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate">
              {item.quantity} × {item.itemName}
              {item.isFragile ? ' · dễ vỡ' : ''}
            </span>
            <span className="whitespace-nowrap text-xs text-slate-500">
              {item.weight} kg · {item.length}×{item.width}×{item.height} cm
            </span>
          </p>
        ))}
        <p className="mt-1 text-xs text-slate-500">
          {order.packageCount} kiện · {order.totalWeightKg} kg · {order.serviceType === 'EXPRESS' ? 'Hoả tốc' : 'Tiêu chuẩn'} ·{' '}
          {paymentLabel(order.paymentMethod)}
        </p>
        {packageDefaultsLabel(order) && (
          <p className="mt-1 w-fit rounded bg-white px-1.5 py-0.5 text-xs font-semibold text-amber-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400">
            {packageDefaultsLabel(order)}
          </p>
        )}
        {order.note && <p className="mt-0.5 text-xs text-slate-500">Ghi chú: {order.note}</p>}
      </div>

      <dl className="space-y-1 text-[13px]">
        {quote ? (
          <>
            {quote.baseShippingFee !== undefined && quote.baseShippingFee !== quote.shippingFee && (
              <Line label="Cước gốc" value={formatVnd(quote.baseShippingFee)} />
            )}
            {(quote.surgeFee ?? 0) > 0 && <Line label="Phụ phí cao điểm/thời tiết" value={formatVnd(quote.surgeFee)} />}
            {(quote.tierDiscountAmount ?? 0) > 0 && (
              <Line label={`Ưu đãi hạng ${quote.tierLabel ?? ''}`} value={`−${formatVnd(quote.tierDiscountAmount)}`} />
            )}
            <Line label="Phí ship" value={formatVnd(quote.shippingFee)} strong />
            {order.codAmount > 0 && <Line label="Người nhận trả tiền hàng (COD)" value={formatVnd(order.codAmount)} />}
            <p className="text-xs text-slate-400">
              {quote.distanceKm !== undefined ? `${quote.distanceKm.toFixed(1)} km` : ''}
              {open &&
                `${quote.distanceKm !== undefined ? ' · ' : ''}Giữ giá đến ${new Date(quote.quoteExpiresAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })} (hết hạn thì tự báo giá lại khi bấm tạo)`}
            </p>
          </>
        ) : (
          <p className="text-xs text-slate-500">{order.quoteError ?? 'Chưa có báo giá — cần đủ vị trí lấy và giao.'}</p>
        )}
      </dl>
      {order.warnings.map((warning) => (
        <p key={warning} className="flex items-start gap-1.5 text-xs text-amber-700">
          <TriangleAlert size={13} className="mt-px flex-shrink-0" aria-hidden="true" />
          {warning}
        </p>
      ))}
    </>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${strong ? 'font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function rowState(order: DraftOrderView): { label: string; tone: string } {
  if (order.create.status === 'CREATED') return { label: order.create.orderCode ?? 'Đã tạo', tone: 'text-emerald-600' };
  if (order.create.status !== 'IDLE') {
    const bad = ['FAILED', 'NEEDS_REVIEW', 'SKIPPED', 'PRICE_CHANGED', 'UNKNOWN'].includes(order.create.status);
    return { label: order.create.statusLabel, tone: bad ? 'text-red-600' : 'text-blue-600' };
  }
  if (!order.included) return { label: 'Bỏ qua', tone: 'text-slate-400' };
  if (order.errors.length) return { label: 'Lỗi', tone: 'text-red-600' };
  if (order.location?.status !== 'OK') return { label: 'Cần ghim', tone: 'text-amber-600' };
  if (!order.quote) return { label: 'Chưa báo giá', tone: 'text-amber-600' };
  return { label: 'Hợp lệ', tone: 'text-emerald-600' };
}

function BatchSection({
  action,
  open,
  busy,
  onToggle,
  onPin,
  onMerge,
}: {
  action: OrderActionView;
  open: boolean;
  busy: string | null;
  onToggle: (order: DraftOrderView) => void;
  onPin: (order: DraftOrderView) => void;
  onMerge: () => void;
}) {
  const { preview } = action;
  const { totals } = preview;
  const mergeGroups = preview.mergeSuggestions;
  return (
    <>
      {preview.source?.mapping && (
        <details className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          <summary className="cursor-pointer font-semibold">
            File khác mẫu — trợ lý đã ghép {preview.source.mapping.length} cột (bấm để soát)
          </summary>
          <ul className="mt-1 grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
            {preview.source.mapping.map((entry) => (
              <li key={entry.field}>
                {entry.field} ← <span className="font-medium text-slate-800 dark:text-slate-100">{entry.column}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-slate-400">Ghép sai thì nhắn trợ lý cột đúng để soạn lại.</p>
        </details>
      )}
      {preview.fileErrors.length > 0 && (
        <p className="rounded-xl bg-white px-3 py-2 text-xs text-red-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-red-400">{preview.fileErrors.join(' ')}</p>
      )}
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        <Chip>{totals.included}/{totals.orders} đơn được chọn</Chip>
        {totals.invalid > 0 && <Chip tone="red">{totals.invalid} lỗi</Chip>}
        {totals.needPin > 0 && <Chip tone="amber">{totals.needPin} cần ghim</Chip>}
        {totals.created > 0 && <Chip tone="green">{totals.created} đã tạo</Chip>}
        <Chip>Phí còn lại {formatVnd(totals.pendingFee)}</Chip>
        {totals.prepaidFee > 0 && (
          <Chip tone={totals.walletAvailable !== null && totals.prepaidFee > totals.walletAvailable ? 'red' : undefined}>
            Trừ ví {formatVnd(totals.prepaidFee)} / khả dụng {formatVnd(totals.walletAvailable)}
          </Chip>
        )}
      </div>

      {open && mergeGroups.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs text-blue-800 dark:bg-slate-900 dark:text-blue-200 border border-slate-200 dark:border-slate-700">
          <Merge size={14} className="flex-shrink-0" />
          <p className="flex-1">
            {mergeGroups.length} nhóm đơn cùng người nhận (VD: {mergeGroups[0].receiverName}) có thể gộp thành đơn nhiều kiện để tiết
            kiệm phí.
          </p>
          <button
            type="button"
            onClick={onMerge}
            disabled={!!busy}
            className="rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy === 'merge' ? <Loader2 size={12} className="animate-spin" /> : 'Gộp'}
          </button>
        </div>
      )}

      <div className="max-h-72 overflow-auto rounded-xl border border-slate-100 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-800">
            <tr>
              <th className="w-6 px-2 py-1.5" />
              <th className="px-2 py-1.5">Dòng</th>
              <th className="px-2 py-1.5">Người nhận</th>
              <th className="px-2 py-1.5">Kiện</th>
              <th className="px-2 py-1.5 text-right">Phí</th>
              <th className="px-2 py-1.5">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {preview.orders.map((order) => {
              const state = rowState(order);
              const detail =
                order.create.message ?? order.errors[0] ?? (order.location?.status !== 'OK' ? order.location?.message : undefined) ?? order.quoteError ?? order.warnings[0];
              return (
                <tr key={order.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="px-2 py-1.5">
                    <input
                      type="checkbox"
                      aria-label={`Chọn đơn dòng ${order.lines[0]}`}
                      checked={order.included}
                      disabled={!open || !order.editable || !!busy}
                      onChange={() => onToggle(order)}
                    />
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 tabular-nums text-slate-500">{order.lines.join(', ')}</td>
                  <td className="px-2 py-1.5">
                    <p className="font-medium">{order.receiverName || '—'}</p>
                    <p className="line-clamp-1 text-xs text-slate-400">{order.receiverAddress}</p>
                    {detail && <p className="text-xs text-slate-500">{detail}</p>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5">
                    {order.packageCount} · {order.paymentMethod === 'PREPAID' ? 'Ví' : 'COD'}
                    {packageDefaultsLabel(order) && (
                      <span
                        title={packageDefaultsLabel(order) ?? undefined}
                        className="mt-0.5 block w-fit rounded bg-white px-1 text-[11px] font-semibold text-amber-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400"
                      >
                        Quy cách chung
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                    {formatVnd(order.create.chargedFee ?? order.quote?.shippingFee)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5">
                    <span className={`font-semibold ${state.tone}`}>{state.label}</span>
                    {open && order.editable && order.included && !order.errors.length && order.location?.status !== 'OK' && (
                      <button
                        type="button"
                        onClick={() => onPin(order)}
                        className="ml-1 text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        Ghim
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Chip({ children, tone }: { children: React.ReactNode; tone?: 'red' | 'amber' | 'green' }) {
  const toneClass =
    tone === 'red'
      ? 'bg-white text-red-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-red-400'
      : tone === 'amber'
        ? 'bg-white text-amber-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400'
        : tone === 'green'
          ? 'bg-white text-emerald-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400'
          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  return <span className={`rounded-full px-2 py-0.5 font-medium ${toneClass}`}>{children}</span>;
}

function ResultSection({ action }: { action: OrderActionView }) {
  const created = action.result?.created ?? [];
  const file = action.result?.resultFile;
  const [downloadError, setDownloadError] = React.useState<string | null>(null);
  if (!created.length && !file) {
    if (action.status === 'CANCELED') {
      return (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <XCircle size={13} /> Đã bỏ thẻ này, không có đơn nào được tạo.
        </p>
      );
    }
    return null;
  }
  return (
    <div className="space-y-1.5 rounded-xl bg-white px-3 py-2 text-xs text-emerald-800 dark:bg-slate-900 dark:text-emerald-200 border border-slate-200 dark:border-slate-700">
      {created.length > 0 && (
        <p className="flex items-start gap-1.5">
          <CheckCircle2 size={13} className="mt-0.5 flex-shrink-0" />
          <span>
            Đã tạo {created.length} đơn:{' '}
            {created
              .slice(0, 8)
              .map((order) => order.orderCode)
              .filter(Boolean)
              .join(', ')}
            {created.length > 8 ? '…' : ''}. Theo dõi ở trang Tổng quan hoặc Lịch sử đơn.
          </span>
        </p>
      )}
      {file && (
        <button
          type="button"
          onClick={() => downloadAssistantFile(file.id, file.fileName).catch((failure) => setDownloadError(failure.message))}
          className="flex items-center gap-1.5 font-semibold hover:underline"
        >
          <Download size={13} /> Tải file kết quả ({file.fileName})
        </button>
      )}
      {downloadError && <p className="text-red-600">{downloadError}</p>}
    </div>
  );
}
