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
import { tr, dateLocale } from '@/i18n/runtime';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';
const POLL_MS = 1_500;

const STATUS_BADGE: Record<AssistantActionView['status'], { label: string; className: string }> = {
  PENDING: { label: tr('assistant.card.status.PENDING'), className: 'bg-white text-amber-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
  EXECUTING: { label: tr('assistant.card.status.EXECUTING'), className: 'bg-white text-blue-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-blue-400' },
  PARTIAL: { label: tr('assistant.card.status.PARTIAL'), className: 'bg-white text-amber-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
  DONE: { label: tr('assistant.card.status.DONE'), className: 'bg-white text-emerald-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400' },
  FAILED: { label: tr('assistant.card.status.FAILED'), className: 'bg-white text-red-700 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-red-400' },
  CANCELED: { label: tr('assistant.card.status.CANCELED'), className: 'bg-slate-100 text-slate-500 ring-slate-200' },
  EXPIRED: { label: tr('assistant.card.status.EXPIRED'), className: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

const LOCATION_LABEL: Record<DraftLocation['status'], string> = {
  OK: tr('assistant.card.location.OK'),
  NEEDS_CONFIRM: tr('assistant.card.location.NEEDS_CONFIRM'),
  FAILED: tr('assistant.card.location.FAILED'),
  PENDING: tr('assistant.card.location.PENDING'),
};

const paymentLabel = (method: DraftOrderView['paymentMethod']) =>
  method === 'PREPAID' ? tr('assistant.card.payment.PREPAID') : method === 'COD' ? tr('assistant.card.payment.COD') : '—';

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
      ? tr('assistant.card.createRemaining', { count: pendingCount })
      : tr('assistant.card.createN', { count: pendingCount })
    : tr('assistant.card.createOne');

  return (
    <div className="mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
        <Package size={16} className="text-blue-600" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {isBatch
            ? (preview.source ? tr('assistant.card.batchDraftFrom', { count: preview.totals.orders, file: preview.source.fileName }) : tr('assistant.card.batchDraft', { count: preview.totals.orders }))
            : fromDocument
              ? tr('assistant.card.draftFrom', { file: preview.source?.fileName ?? '' })
              : tr('assistant.card.draft')}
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
              <AlertTriangle size={13} /> {tr('assistant.card.blockersTitle')}
            </p>
            <ul className="space-y-0.5">
              {preview.blockers.slice(0, 6).map((blocker, index) => (
                <li key={`${blocker.code}-${blocker.orderId ?? index}`}>• {blocker.message}</li>
              ))}
              {preview.blockers.length > 6 && <li>• {tr('assistant.card.moreBlockers', { count: preview.blockers.length - 6 })}</li>}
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
            <span className="font-semibold">{tr('assistant.card.reviewedTitle')}</span> {tr('assistant.card.reviewedText')}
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
            {tr('assistant.card.discard')}
          </button>
          <button
            type="button"
            onClick={() => patch('requote', { op: 'requote' })}
            disabled={!!busy}
            title={tr('assistant.card.requote')}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 disabled:opacity-50 dark:hover:bg-slate-800"
          >
            <RefreshCw size={13} className={busy === 'requote' ? 'animate-spin' : ''} /> {tr('assistant.card.requote')}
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
          <Loader2 size={13} className="animate-spin" />{' '}
          {tr('assistant.card.executing', { created: preview.totals.created, included: preview.totals.included })}
        </div>
      )}

      {editing && (
        <LocationEditorModal
          kicker={editing.kind === 'pickup' ? tr('assistant.card.pickupKicker') : tr('assistant.card.dropoffKicker')}
          title={editing.kind === 'pickup' ? tr('assistant.card.pickPickup') : tr('assistant.card.pickDropoff', { name: editing.order.receiverName || tr('assistant.card.recipient') })}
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
          {tr('assistant.card.aiReadFrom')} <span className="font-semibold">{fileName}</span> {tr('assistant.card.handwriting')}
        </span>
        <button
          type="button"
          onClick={() => setViewing(true)}
          className="flex flex-shrink-0 items-center gap-1 font-semibold hover:underline"
        >
          <ExternalLink size={12} /> {tr('assistant.card.viewOriginal')}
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
  if (!location) return <span className="text-[11px] text-amber-600">{tr('assistant.card.noLocation')}</span>;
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
          {tr('assistant.card.pickup')}{pickup.label ? ` · ${pickup.label}` : ''}
          {pickup.origin === 'DEFAULT' && (
            <span className="ml-1 rounded bg-white px-1 py-px text-[11px] font-semibold text-amber-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400">{tr('assistant.card.defaultAddress')}</span>
          )}
        </p>
        <p className="line-clamp-2 text-[13px]">{pickup.address || pickup.location.message || tr('assistant.card.noPickupAddress')}</p>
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
      <MapPin size={12} /> {tr('assistant.card.repin')}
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
            {tr('assistant.card.deliverTo')} <span className="font-semibold text-slate-800 dark:text-slate-100">{order.receiverName}</span> ·{' '}
            {order.receiverPhone}
            {order.receiverLabel ? ` · ${order.receiverLabel}` : ''}
          </p>
          <p className="line-clamp-2 text-[13px]">{order.receiverAddress}</p>
          {(needsPin || order.location?.source === 'GEOCODE') && <LocationBadge location={order.location} />}
          {order.location?.status === 'NEEDS_CONFIRM' && order.location.matchedAddress && (
            <p className="text-xs text-slate-400">{tr('assistant.card.mapMatched')} {order.location.matchedAddress}</p>
          )}
        </div>
        {open && order.editable && <PinButton onClick={onPin} highlight={needsPin} />}
      </div>

      {mapUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mapUrl} alt={tr('assistant.card.mapAlt')} className="h-32 w-full rounded-xl object-cover" />
      )}

      <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
        {order.items.map((item) => (
          <p key={item.line} className="flex justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate">
              {item.quantity} × {item.itemName}
              {item.isFragile ? tr('assistant.card.fragile') : ''}
              {item.goodsPaid ? tr('assistant.card.goodsPaid') : ''}
            </span>
            <span className="whitespace-nowrap text-xs text-slate-500">
              {item.weight} kg · {item.length}×{item.width}×{item.height} cm
            </span>
          </p>
        ))}
        <p className="mt-1 text-xs text-slate-500">
          {tr('assistant.card.packages', { count: order.packageCount })} · {order.totalWeightKg} kg · {order.serviceType === 'EXPRESS' ? tr('statement.serviceType.EXPRESS') : tr('statement.serviceType.STANDARD')} ·{' '}
          {paymentLabel(order.paymentMethod)}
        </p>
        {packageDefaultsLabel(order) && (
          <p className="mt-1 w-fit rounded bg-white px-1.5 py-0.5 text-xs font-semibold text-amber-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400">
            {packageDefaultsLabel(order)}
          </p>
        )}
        {order.note && <p className="mt-0.5 text-xs text-slate-500">{tr('assistant.card.noteLabel')} {order.note}</p>}
      </div>

      <dl className="space-y-1 text-[13px]">
        {quote ? (
          <>
            {quote.baseShippingFee !== undefined && quote.baseShippingFee !== quote.shippingFee && (
              <Line label={tr('assistant.card.baseFee')} value={formatVnd(quote.baseShippingFee)} />
            )}
            {(quote.surgeFee ?? 0) > 0 && <Line label={tr('assistant.card.surge')} value={formatVnd(quote.surgeFee)} />}
            {(quote.tierDiscountAmount ?? 0) > 0 && (
              <Line label={tr('assistant.card.tierDiscount', { tier: quote.tierLabel ?? '' })} value={`−${formatVnd(quote.tierDiscountAmount)}`} />
            )}
            <Line label={tr('assistant.card.shippingFee')} value={formatVnd(quote.shippingFee)} strong />
            {order.codAmount > 0 && <Line label={tr('assistant.card.codAmount')} value={formatVnd(order.codAmount)} />}
            <p className="text-xs text-slate-400">
              {quote.distanceKm !== undefined ? `${quote.distanceKm.toFixed(1)} km` : ''}
              {open &&
                `${quote.distanceKm !== undefined ? ' · ' : ''}${tr('assistant.card.quoteHold', {
                  time: new Date(quote.quoteExpiresAt).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' }),
                })}`}
            </p>
          </>
        ) : (
          <p className="text-xs text-slate-500">{order.quoteError ?? tr('assistant.card.noQuote')}</p>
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
  if (order.create.status === 'CREATED') return { label: order.create.orderCode ?? tr('assistant.card.row.created'), tone: 'text-emerald-600' };
  if (order.create.status !== 'IDLE') {
    const bad = ['FAILED', 'NEEDS_REVIEW', 'SKIPPED', 'PRICE_CHANGED', 'UNKNOWN'].includes(order.create.status);
    return { label: order.create.statusLabel, tone: bad ? 'text-red-600' : 'text-blue-600' };
  }
  if (!order.included) return { label: tr('assistant.card.row.skipped'), tone: 'text-slate-400' };
  if (order.errors.length) return { label: tr('assistant.card.row.error'), tone: 'text-red-600' };
  if (order.location?.status !== 'OK') return { label: tr('assistant.card.row.needPin'), tone: 'text-amber-600' };
  if (!order.quote) return { label: tr('assistant.card.row.notQuoted'), tone: 'text-amber-600' };
  return { label: tr('assistant.card.row.valid'), tone: 'text-emerald-600' };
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
            {tr('assistant.card.mapping', { count: preview.source.mapping.length })}
          </summary>
          <ul className="mt-1 grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
            {preview.source.mapping.map((entry) => (
              <li key={entry.field}>
                {entry.field} ← <span className="font-medium text-slate-800 dark:text-slate-100">{entry.column}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-slate-400">{tr('assistant.card.mappingHint')}</p>
        </details>
      )}
      {preview.fileErrors.length > 0 && (
        <p className="rounded-xl bg-white px-3 py-2 text-xs text-red-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-red-400">{preview.fileErrors.join(' ')}</p>
      )}
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        <Chip>{tr('assistant.card.chipSelected', { included: totals.included, orders: totals.orders })}</Chip>
        {totals.invalid > 0 && <Chip tone="red">{tr('assistant.card.chipInvalid', { count: totals.invalid })}</Chip>}
        {totals.needPin > 0 && <Chip tone="amber">{tr('assistant.card.chipNeedPin', { count: totals.needPin })}</Chip>}
        {totals.created > 0 && <Chip tone="green">{tr('assistant.card.chipCreated', { count: totals.created })}</Chip>}
        <Chip>{tr('assistant.card.chipPendingFee', { amount: formatVnd(totals.pendingFee) })}</Chip>
        {totals.prepaidFee > 0 && (
          <Chip tone={totals.walletAvailable !== null && totals.prepaidFee > totals.walletAvailable ? 'red' : undefined}>
            {tr('assistant.card.chipWallet', { fee: formatVnd(totals.prepaidFee), available: formatVnd(totals.walletAvailable) })}
          </Chip>
        )}
      </div>

      {open && mergeGroups.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs text-blue-800 dark:bg-slate-900 dark:text-blue-200 border border-slate-200 dark:border-slate-700">
          <Merge size={14} className="flex-shrink-0" />
          <p className="flex-1">
            {tr('assistant.card.mergeHint', { count: mergeGroups.length, name: mergeGroups[0].receiverName })}
          </p>
          <button
            type="button"
            onClick={onMerge}
            disabled={!!busy}
            className="rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy === 'merge' ? <Loader2 size={12} className="animate-spin" /> : tr('assistant.card.merge')}
          </button>
        </div>
      )}

      <div className="max-h-72 overflow-auto rounded-xl border border-slate-100 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-800">
            <tr>
              <th className="w-6 px-2 py-1.5" />
              <th className="px-2 py-1.5">{tr('assistant.card.col.line')}</th>
              <th className="px-2 py-1.5">{tr('assistant.card.col.recipient')}</th>
              <th className="px-2 py-1.5">{tr('assistant.card.col.packages')}</th>
              <th className="px-2 py-1.5 text-right">{tr('assistant.card.col.fee')}</th>
              <th className="px-2 py-1.5">{tr('assistant.card.col.status')}</th>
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
                      aria-label={tr('assistant.card.selectRow', { line: order.lines[0] })}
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
                    {order.packageCount} · {order.paymentMethod === 'PREPAID' ? tr('assistant.card.walletShort') : 'COD'}
                    {packageDefaultsLabel(order) && (
                      <span
                        title={packageDefaultsLabel(order) ?? undefined}
                        className="mt-0.5 block w-fit rounded bg-white px-1 text-[11px] font-semibold text-amber-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400"
                      >
                        {tr('assistant.card.sharedSpec')}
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
                        {tr('assistant.card.pin')}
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
          <XCircle size={13} /> {tr('assistant.card.canceledNote')}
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
            {tr('assistant.card.createdList', {
              count: created.length,
              codes: created
                .slice(0, 8)
                .map((order) => order.orderCode)
                .filter(Boolean)
                .join(', '),
              more: created.length > 8 ? '…' : '',
            })}
          </span>
        </p>
      )}
      {file && (
        <button
          type="button"
          onClick={() => downloadAssistantFile(file.id, file.fileName).catch((failure) => setDownloadError(failure.message))}
          className="flex items-center gap-1.5 font-semibold hover:underline"
        >
          <Download size={13} /> {tr('assistant.card.downloadResult', { file: file.fileName })}
        </button>
      )}
      {downloadError && <p className="text-red-600">{downloadError}</p>}
    </div>
  );
}
