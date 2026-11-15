'use client';

import {
  ArrowClockwise,
  ClockCountdown,
  WarningCircle,
} from '@phosphor-icons/react';
import { useGetManifestEtasQuery } from '@/store/api/dispatchApi';
import type { ManifestStopEta } from '@/types/dispatch';
import { tr } from '@/i18n/runtime';

interface ManifestEtaTimelineProps {
  manifestId: string;
  title?: string;
  compact?: boolean;
}

const VIETNAM_TIME_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});

const VIETNAM_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});

const formatTime = (value: string) =>
  VIETNAM_TIME_FORMATTER.format(new Date(value));

const formatDateTime = (value: string) =>
  VIETNAM_DATE_TIME_FORMATTER.format(new Date(value));

const formatRemaining = (seconds: number) => {
  if (seconds < 60) return tr('ui.eta.arrivingSoon');
  return tr('ui.eta.minutesLeft', { minutes: Math.ceil(seconds / 60) });
};

const stopLabel = (stop: ManifestStopEta) => {
  if (stop.type === 'PICKUP') return tr('ui.eta.stop.PICKUP');
  if (stop.type === 'DELIVERY') return tr('ui.eta.stop.DELIVERY');
  return tr('ui.eta.stop.RETURN');
};

const EtaSkeleton = ({ compact }: { compact: boolean }) => (
  <div
    aria-label={tr('ui.eta.loading')}
    className={`space-y-3 ${compact ? 'py-2' : 'rounded-xl border border-slate-200 bg-white p-4'}`}
  >
    {[0, 1].map((item) => (
      <div key={item} className="flex items-center gap-3">
        <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-slate-200" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    ))}
  </div>
);

export function ManifestEtaTimeline({
  manifestId,
  title = tr('ui.eta.title'),
  compact = false,
}: ManifestEtaTimelineProps) {
  const { data, isLoading, isFetching, isError, refetch } =
    useGetManifestEtasQuery(manifestId, {
      skip: !manifestId,
      pollingInterval: 30_000,
      skipPollingIfUnfocused: true,
      refetchOnFocus: true,
      refetchOnReconnect: true,
      refetchOnMountOrArgChange: true,
    });

  if (isLoading && !data) {
    return <EtaSkeleton compact={compact} />;
  }

  if (isError && !data) {
    return (
      <div
        role="status"
        className={`flex items-start gap-3 border border-slate-200 bg-white text-amber-900 ${
          compact ? 'rounded-lg px-3 py-2.5' : 'rounded-xl p-4'
        }`}
      >
        <WarningCircle aria-hidden size={20} weight="fill" className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{tr('ui.eta.failed')}</p>
          <p className="mt-0.5 text-xs text-amber-800">
            {tr('ui.eta.failedNote')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-amber-100 active:scale-[0.98]"
        >
          <ArrowClockwise aria-hidden size={14} />
          {tr('common.actions.retry')}
        </button>
      </div>
    );
  }

  if (!data) return null;

  const hasStops = data.stops.length > 0;
  const hasEstimatedStops = data.stops.some((stop) => stop.estimatedArrivalAt);
  return (
    <section
      aria-label={title}
      className={
        compact
          ? 'space-y-3'
          : 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ClockCountdown
            aria-hidden
            size={19}
            weight="duotone"
            className="shrink-0 text-blue-600"
          />
          <div>
            <h3 className="text-sm font-bold text-slate-800">{title}</h3>
            <p className="text-xs text-slate-500">
              {tr('ui.eta.updated', { time: formatDateTime(data.etaCalculatedAt) })}
              {isFetching ? tr('ui.eta.refreshing') : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {hasEstimatedStops && (
            <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-blue-700">
              {tr('ui.eta.badge.estimated')}
            </span>
          )}
          {data.etaSource === 'CURRENT_GPS' && (
            <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-emerald-700">
              {tr('ui.eta.badge.gps')}
            </span>
          )}
          {data.etaSource === 'ROUTE_PLAN' && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-600">
              {tr('ui.eta.badge.route')}
            </span>
          )}
          {data.etaSource === 'FALLBACK' && (
            <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-amber-700">
              {tr('ui.eta.badge.fallbackSource')}
            </span>
          )}
          {data.etaStale && (
            <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-amber-700">
              {tr('ui.eta.badge.stale')}
            </span>
          )}
          {data.routingProvider === 'HAVERSINE' && (
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600">
              {tr('ui.eta.badge.fallbackRoute')}
            </span>
          )}
        </div>
      </div>

      {!hasStops ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          {tr('ui.eta.noStops')}
        </p>
      ) : (
        <ol className="divide-y divide-slate-100">
          {data.stops.map((stop) => {
            const isArrived = stop.status === 'ARRIVED';
            const isCompleted = ['SUCCESS', 'COMPLETED'].includes(stop.status);
            const hasEta = Boolean(stop.estimatedArrivalAt);

            return (
              <li
                key={stop.stopId}
                className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3 py-3 first:pt-1 last:pb-0"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 font-mono text-xs font-bold text-slate-700">
                  {stop.sequence}
                </span>
                <div className="min-w-0 sm:flex sm:items-center sm:justify-between sm:gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      {stopLabel(stop)}
                    </p>
                    {isArrived ? (
                      <p className="mt-0.5 text-sm font-bold text-emerald-700">
                        {tr('ui.eta.arrived')}
                        {stop.actualArrivalAt
                          ? tr('ui.eta.arrivedAt', { time: formatTime(stop.actualArrivalAt) })
                          : ''}
                      </p>
                    ) : isCompleted ? (
                      <p className="mt-0.5 text-sm font-semibold text-slate-500">
                        {tr('ui.eta.completed')}
                      </p>
                    ) : hasEta ? (
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
                        {formatTime(stop.estimatedArrivalAt!)}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-sm font-semibold text-slate-500">
                        {tr('ui.eta.insufficient')}
                      </p>
                    )}
                  </div>
                  {hasEta && stop.estimatedDurationRemainingSeconds !== null && (
                    <p className="mt-1 text-xs font-medium text-slate-600 sm:mt-0 sm:text-right">
                      {formatRemaining(stop.estimatedDurationRemainingSeconds)}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
