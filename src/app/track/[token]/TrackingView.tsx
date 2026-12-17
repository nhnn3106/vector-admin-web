'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HandCoins,
  MapPin,
  Package,
  RefreshCw,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import {
  fetchPublicTracking,
  PublicOrderTracking,
  TRACKING_STEPS,
  TrackingNotFoundError,
  trackingStep,
} from '../../../lib/orderTracking';
import { isTerminalOrderStatus } from '../../../lib/order';
import { tr } from '@/i18n/runtime';
import { formatVnd } from '@/lib/money';
import { RecipientMissingReport } from '../../../components/claims/RecipientMissingReport';

/** Người nhận ở Việt Nam: luôn hiển thị theo giờ VN, kể cả khi máy đặt múi giờ khác. */
const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const REFRESH_MS = 60_000;

const VND = { format: formatVnd };
const TIME = new Intl.DateTimeFormat('vi-VN', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat('vi-VN', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit' });
const DAY_KEY = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

function formatMoment(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const sameDay = DAY_KEY.format(date) === DAY_KEY.format(new Date());
  return sameDay ? tr('tracking.today', { time: TIME.format(date) }) : `${TIME.format(date)}, ${DAY.format(date)}`;
}

type Tone = 'progress' | 'success' | 'warning' | 'danger';

function toneOf(status: string): Tone {
  if (status === 'DELIVERED') return 'success';
  if (status === 'CANCELED' || status === 'RETURNED') return 'danger';
  if (status === 'DELAYED' || status === 'RETURNING') return 'warning';
  return 'progress';
}

const TONE_STYLES: Record<Tone, { badge: string; icon: React.ElementType }> = {
  progress: { badge: 'bg-white text-blue-700 border border-slate-200', icon: Truck },
  success: { badge: 'bg-white text-emerald-700 border border-slate-200', icon: CheckCircle2 },
  warning: { badge: 'bg-white text-amber-700 border border-slate-200', icon: AlertTriangle },
  danger: { badge: 'bg-white text-red-700 border border-slate-200', icon: XCircle },
};

type ViewState =
  | { kind: 'loading' }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: PublicOrderTracking };

export function TrackingView({ token }: { token: string }) {
  const [view, setView] = React.useState<ViewState>({ kind: 'loading' });
  const [refreshing, setRefreshing] = React.useState(false);
  const [refreshFailed, setRefreshFailed] = React.useState(false);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);
  const controllerRef = React.useRef<AbortController | null>(null);

  const load = React.useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setRefreshing(true);
    try {
      const data = await fetchPublicTracking(token, controller.signal);
      setView({ kind: 'ready', data });
      setLastUpdated(new Date());
      setRefreshFailed(false);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof TrackingNotFoundError) {
        setView({ kind: 'not-found' });
      } else {
        // Đã có dữ liệu thì giữ nguyên, chỉ báo nhẹ là lần làm mới vừa rồi lỗi.
        setRefreshFailed(true);
        setView((current) => current.kind === 'ready'
          ? current
          : { kind: 'error', message: error instanceof Error ? error.message : tr('lib.orderTracking.loadFailed') });
      }
    } finally {
      if (controllerRef.current === controller) setRefreshing(false);
    }
  }, [token]);

  React.useEffect(() => {
    void load();
    return () => controllerRef.current?.abort();
  }, [load]);

  const finished = view.kind === 'ready' && isTerminalOrderStatus(view.data.status);
  const notFound = view.kind === 'not-found';

  // Tự làm mới khi đơn còn chạy và tab đang mở; quay lại tab thì làm mới ngay.
  React.useEffect(() => {
    if (finished || notFound) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [finished, notFound, load]);

  return (
    <div className="min-h-dvh bg-surface-paper">
      <header className="bg-surface-main border-b border-border-strong">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3">
          <span className="text-lg font-extrabold tracking-tight text-gradient">Vector</span>
          <span className="text-xs font-medium text-slate-muted">{tr('tracking.title')}</span>
        </div>
      </header>

      <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-5">
        {view.kind === 'loading' && <LoadingSkeleton />}

        {view.kind === 'not-found' && (
          <MessageCard
            icon={Package}
            title={tr('tracking.notFoundTitle')}
            body={tr('tracking.notFoundBody')}
          />
        )}

        {view.kind === 'error' && (
          <MessageCard
            icon={AlertTriangle}
            title={tr('tracking.errorTitle')}
            body={view.message}
            action={(
              <button
                type="button"
                onClick={() => void load()}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary-blue px-4 py-2.5 text-sm font-semibold text-white"
              >
                <RefreshCw className="h-4 w-4" /> {tr('common.actions.retry')}
              </button>
            )}
          />
        )}

        {view.kind === 'ready' && (
          <TrackingDetails
            token={token}
            data={view.data}
            lastUpdated={lastUpdated}
            refreshing={refreshing}
            refreshFailed={refreshFailed}
            autoRefresh={!finished}
            onRefresh={() => void load()}
          />
        )}
      </main>
    </div>
  );
}

function TrackingDetails({
  token,
  data,
  lastUpdated,
  refreshing,
  refreshFailed,
  autoRefresh,
  onRefresh,
}: {
  token: string;
  data: PublicOrderTracking;
  lastUpdated: Date | null;
  refreshing: boolean;
  refreshFailed: boolean;
  autoRefresh: boolean;
  onRefresh: () => void;
}) {
  const tone = toneOf(data.status);
  const { badge, icon: StatusIcon } = TONE_STYLES[tone];
  const step = trackingStep(data);
  const eta = formatMoment(data.estimatedDeliveryAt);
  const deliveredAt = formatMoment(data.deliveredAt);
  const cod = data.cashOnDelivery;

  return (
    <>
      {/* Trạng thái hiện tại */}
      <section className="rounded-2xl border border-border-strong bg-surface-main p-5 shadow-sm">
        <p className="text-xs font-medium text-slate-muted">{tr('ui.tracking.orderCode')}</p>
        <p className="mt-0.5 font-mono text-base font-semibold text-slate-heading break-all">{data.orderCode}</p>

        <div className="mt-4 flex items-start gap-3">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${badge}`}>
            <StatusIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-tight text-slate-heading">{data.statusLabel}</h1>
            {data.status === 'DELIVERED' && deliveredAt && (
              <p className="mt-1 text-sm text-slate-body">{tr('tracking.deliveredAt', { time: deliveredAt })}</p>
            )}
            {eta && data.status !== 'DELIVERED' && (
              <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-primary-blue">
                <Clock className="h-4 w-4" /> {tr('tracking.eta', { eta })}
              </p>
            )}
            {data.status === 'RETURNING' && (
              <p className="mt-1 text-sm text-slate-body">{tr('tracking.returning')}</p>
            )}
            {data.status === 'DELAYED' && (
              <p className="mt-1 text-sm text-slate-body">{tr('tracking.delayed')}</p>
            )}
          </div>
        </div>

        {step !== null && <ProgressSteps current={step} />}
      </section>

      {/* Tiền cần chuẩn bị */}
      {cod && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
            <HandCoins className="h-5 w-5" />
            {data.status === 'DELIVERED' ? tr('tracking.paidOnDelivery') : tr('tracking.payOnDelivery')}
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-heading">{VND.format(cod.totalAmount)}</p>
          <dl className="mt-3 space-y-1.5 text-sm">
            {cod.goodsAmount > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-slate-body">{tr('tracking.goodsValue')}</dt>
                <dd className="font-medium text-slate-heading">{VND.format(cod.goodsAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-slate-body">{tr('tracking.shippingFee')}</dt>
              <dd className="font-medium text-slate-heading">{VND.format(cod.shippingFee)}</dd>
            </div>
          </dl>
        </section>
      )}

      {/* Tài xế đang giao */}
      {data.drivers.length > 0 && (
        <section className="rounded-2xl border border-border-strong bg-surface-main p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-heading">{tr('tracking.driverTitle')}</h2>
          <ul className="mt-3 space-y-3">
            {data.drivers.map((driver, index) => (
              <li key={`${driver.plateNumber ?? ''}-${index}`} className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-primary-blue">
                  <Truck className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-slate-heading">{driver.name ? tr('tracking.driverNamed', { name: driver.name }) : tr('ui.tracking.defaultDriver')}</p>
                  {driver.plateNumber && (
                    <p className="font-mono text-sm text-slate-body">{tr('tracking.plate', { plate: driver.plateNumber })}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Thông tin đơn */}
      <section className="rounded-2xl border border-border-strong bg-surface-main p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-heading">{tr('ui.orderDetails.title')}</h2>
        <dl className="mt-3 divide-y divide-border-strong text-sm">
          <InfoRow icon={MapPin} label={tr('adminRevenue.from')} value={data.pickupArea} />
          <InfoRow icon={MapPin} label={tr('tracking.to')} value={data.deliveryArea} />
          <InfoRow icon={User} label={tr('tracking.sender')} value={data.senderName} />
          <InfoRow
            icon={User}
            label={tr('tracking.recipient')}
            value={[data.receiverNameMasked, data.receiverPhoneMasked].filter(Boolean).join(' · ') || null}
          />
          <InfoRow
            icon={Package}
            label={tr('tracking.parcelCount')}
            value={data.packageCount > 0
              ? data.deliveredPackageCount > 0 && data.deliveredPackageCount < data.packageCount
                ? tr('tracking.partial', { delivered: data.deliveredPackageCount, total: data.packageCount })
                : tr('tracking.parcels', { count: data.packageCount })
              : null}
          />
          <InfoRow icon={Truck} label={tr('lib.revenue.xlsx.col.service')} value={data.serviceLabel} />
        </dl>
      </section>

      {/* Hành trình */}
      <section className="rounded-2xl border border-border-strong bg-surface-main p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-heading">{tr('tracking.journey')}</h2>
        {data.timeline.length === 0 ? (
          <p className="mt-3 text-sm text-slate-muted">{tr('tracking.noUpdates')}</p>
        ) : (
          <ol className="mt-4">
            {data.timeline.map((entry, index) => {
              const latest = index === 0;
              const last = index === data.timeline.length - 1;
              const dot = entry.problem
                ? 'bg-amber-500'
                : latest
                  ? entry.status === 'DELIVERED' ? 'bg-primary-green' : 'bg-primary-blue'
                  : 'bg-slate-300';
              return (
                <li key={`${entry.at ?? ''}-${index}`} className="relative flex gap-3 pb-5 last:pb-0">
                  {!last && <span className="absolute left-[5px] top-4 bottom-0 w-px bg-border-strong" aria-hidden />}
                  <span className={`relative mt-1.5 h-3 w-3 shrink-0 rounded-full ring-4 ring-surface-main ${dot}`} />
                  <div className="min-w-0">
                    <p className={`text-sm ${latest ? 'font-semibold text-slate-heading' : 'text-slate-body'}`}>{entry.title}</p>
                    {entry.at && <p className="mt-0.5 text-xs text-slate-muted">{formatMoment(entry.at)}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Đơn giao một phần (phần còn lại bị huỷ) vẫn có kiện tới tay người nhận;
          đơn 1 kiện cũng phải báo được khi kiện duy nhất không tới. Hạn 24 giờ
          tính từ deliveredAt do chính component kiểm. */}
      {(data.status === 'DELIVERED' || data.status === 'PARTIALLY_DELIVERED') && data.packageCount > 0 && (
        <RecipientMissingReport token={token} deliveredAt={data.deliveredAt} packageCount={data.packageCount} />
      )}

      <footer className="flex flex-col items-center gap-2 pb-6 text-center text-xs text-slate-muted">
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface-main px-3 py-1.5 font-medium text-slate-body disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> {tr('common.actions.refresh')}
        </button>
        <p>
          {lastUpdated ? tr('tracking.updatedAt', { time: TIME.format(lastUpdated) }) : null}
          {autoRefresh ? tr('tracking.autoRefresh') : null}
        </p>
        {refreshFailed && <p className="text-amber-600">{tr('tracking.refreshFailed')}</p>}
        <p>{tr('tracking.privacy')}</p>
      </footer>
    </>
  );
}

function ProgressSteps({ current }: { current: number }) {
  return (
    <ol className="mt-5 grid grid-cols-5 gap-1" aria-label={tr('tracking.progressAria')}>
      {TRACKING_STEPS.map((label, index) => {
        const done = index <= current;
        return (
          <li key={label} className="flex flex-col items-center gap-1.5 text-center" aria-current={index === current ? 'step' : undefined}>
            <span className={`h-1.5 w-full rounded-full ${done ? (current === 4 ? 'bg-primary-green' : 'bg-primary-blue') : 'bg-border-strong'}`} />
            <span className={`text-[11px] leading-tight ${index === current ? 'font-semibold text-slate-heading' : done ? 'text-slate-body' : 'text-slate-muted'}`}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-muted" />
      <dt className="w-24 shrink-0 text-slate-body">{label}</dt>
      <dd className="min-w-0 flex-1 text-right font-medium text-slate-heading break-words">{value}</dd>
    </div>
  );
}

function MessageCard({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: React.ElementType;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="flex flex-col items-center rounded-2xl border border-border-strong bg-surface-main px-6 py-10 text-center shadow-sm">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-paper text-slate-muted">
        <Icon className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-lg font-bold text-slate-heading">{title}</h1>
      <p className="mt-2 text-sm text-slate-body">{body}</p>
      {action}
    </section>
  );
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label={tr('tracking.loadingAria')}>
      {[0, 1, 2].map((key) => (
        <div key={key} className="animate-pulse rounded-2xl border border-border-strong bg-surface-main p-5">
          <div className="h-3 w-24 rounded bg-surface-paper" />
          <div className="mt-3 h-5 w-48 rounded bg-surface-paper" />
          <div className="mt-3 h-3 w-full rounded bg-surface-paper" />
        </div>
      ))}
    </div>
  );
}
