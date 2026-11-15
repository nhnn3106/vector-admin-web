'use client';

import { PageLayout } from '../../../components/layout/PageLayout';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { Download, Package, CheckCircle, Wallet, HandCoins, Timer, BadgePercent, MapPin, RefreshCw, FileText } from 'lucide-react';
import { authFetch } from '../../../lib/authFetch';
import { tr } from '@/i18n/runtime';

type DailyPoint = {
  date: string;
  orders: number;
  delivered: number;
  canceled: number;
  shippingFee: number;
};

type AreaPoint = { area: string; orders: number; shippingFee: number };

type OrderStats = {
  fromDate: string;
  toDate: string;
  totalOrders: number;
  deliveredOrders: number;
  inProgressOrders: number;
  canceledOrders: number;
  returnedOrders: number;
  totalShippingFee: number;
  totalTierDiscount: number;
  codOrders: number;
  totalCodValue: number;
  collectedCodValue: number;
  averageDeliveryMinutes: number | null;
  daily: DailyPoint[];
  topDestinations: AreaPoint[];
};

type Metric = 'orders' | 'shippingFee';

const PRESETS = [
  { days: 7, label: tr('adminRevenue.preset.week') },
  { days: 30, label: tr('bizReports.preset.d30') },
  { days: 90, label: tr('bizReports.preset.d90') },
];

// Thứ tự cố định để cặp liền kề phân biệt được cả với người mù màu
// (đã chạy validate_palette: đỏ không đứng cạnh cam).
const STATUS_SEGMENTS = [
  { key: 'deliveredOrders', label: tr('bizReports.status.delivered'), color: '#16a34a' },
  { key: 'returnedOrders', label: tr('lib.revenue.group.RETURNED'), color: '#d97706' },
  { key: 'inProgressOrders', label: tr('bizReports.status.inProgress'), color: '#2563eb' },
  { key: 'canceledOrders', label: tr('adminFees.status.CANCELED'), color: '#dc2626' },
] as const;

const VND = new Intl.NumberFormat('vi-VN');
const COMPACT = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });

const toIsoDate = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return toIsoDate(date);
};

const formatDay = (iso: string) => {
  const [, month, day] = iso.split('-');
  return `${day}/${month}`;
};

const formatMoney = (value: number) => `${VND.format(Math.round(value || 0))}đ`;

const formatDuration = (minutes: number | null) => {
  if (minutes == null) return '—';
  if (minutes < 60) return tr('bizReports.minutes', { count: Math.round(minutes) });
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours < 24) return rest ? tr('bizReports.hoursMinutes', { hours, minutes: rest }) : tr('bizReports.hours', { hours });
  const days = Math.floor(hours / 24);
  return tr('bizReports.daysHours', { days, hours: hours % 24 });
};

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-border-strong/50 bg-surface-main p-5 shadow-sm">
      <div className="flex items-center gap-2 text-slate-muted">
        <Icon className="h-4 w-4" />
        <p className="text-xs font-semibold">{label}</p>
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-heading tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-muted">{hint}</p>}
    </div>
  );
}

function DailyChart({ data, metric }: { data: DailyPoint[]; metric: Metric }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const values = data.map((point) => (metric === 'orders' ? point.orders : point.shippingFee));
  const max = Math.max(...values, 0);
  // 4 khoảng lưới, mỗi khoảng là số tròn 1/2/5×10ⁿ — số đơn thì không bao giờ ra vạch lẻ như 6,25.
  const niceMax = (() => {
    if (max <= 0) return metric === 'orders' ? 4 : 100_000;
    const rawStep = max / 4;
    // Số đơn nhỏ: bước nguyên sát nhất (25 đơn → vạch 7/14/21/28) thay vì nhảy lên 10.
    if (metric === 'orders' && rawStep <= 10) return Math.ceil(rawStep) * 4;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const step = ([1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= rawStep) ?? 10) * magnitude;
    return step * 4;
  })();
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ratio * niceMax);
  const labelEvery = Math.max(1, Math.ceil(data.length / 10));
  const hovered = hoverIndex != null ? data[hoverIndex] : null;
  const formatValue = (value: number) => (metric === 'orders' ? VND.format(value) : formatMoney(value));

  return (
    <div className="relative">
      <div className="flex">
        <div className="relative w-14 shrink-0 h-56 text-[11px] text-slate-muted tabular-nums">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-2 -translate-y-1/2"
              style={{ bottom: `calc(${(tick / niceMax) * 100}% - 0px)`, transform: 'translateY(50%)' }}
            >
              {metric === 'orders' ? VND.format(tick) : COMPACT.format(tick)}
            </span>
          ))}
        </div>
        <div className="relative flex-1 h-56" onMouseLeave={() => setHoverIndex(null)}>
          {ticks.map((tick) => (
            <div
              key={tick}
              className={`absolute inset-x-0 ${tick === 0 ? 'border-t border-slate-300' : 'border-t border-slate-100'}`}
              style={{ bottom: `${(tick / niceMax) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((point, index) => {
              const value = values[index];
              const height = niceMax > 0 ? (value / niceMax) * 100 : 0;
              const isHovered = hoverIndex === index;
              return (
                <button
                  key={point.date}
                  type="button"
                  className="relative flex h-full flex-1 items-end justify-center focus:outline-none"
                  onMouseEnter={() => setHoverIndex(index)}
                  onFocus={() => setHoverIndex(index)}
                  onBlur={() => setHoverIndex(null)}
                  aria-label={`${formatDay(point.date)}: ${formatValue(value)}`}
                >
                  {isHovered && <span className="absolute inset-0 rounded-md bg-slate-100/70" />}
                  <span
                    className="relative w-full max-w-[28px] rounded-t-[4px] transition-colors"
                    style={{
                      height: value > 0 ? `max(${height}%, 2px)` : '0',
                      backgroundColor: isHovered ? '#1d4ed8' : '#3b82f6',
                    }}
                  />
                </button>
              );
            })}
          </div>
          {hovered && hoverIndex != null && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-xl border border-border-strong/60 bg-white px-3 py-2 text-xs shadow-lg"
              style={{
                left: `${((hoverIndex + 0.5) / data.length) * 100}%`,
                bottom: 'calc(100% + 8px)',
              }}
            >
              <p className="font-semibold text-slate-heading">{formatDay(hovered.date)}</p>
              <p className="mt-1 text-slate-body whitespace-nowrap">
                {tr('bizReports.hover.orders')} <span className="font-semibold tabular-nums">{hovered.orders}</span>
                {' · '}{tr('bizReports.hover.delivered')} <span className="font-semibold tabular-nums">{hovered.delivered}</span>
                {' · '}{tr('bizReports.hover.canceled')} <span className="font-semibold tabular-nums">{hovered.canceled}</span>
              </p>
              <p className="text-slate-body whitespace-nowrap">
                {tr('bizReports.hover.cost')} <span className="font-semibold tabular-nums">{formatMoney(hovered.shippingFee)}</span>
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="ml-14 mt-2 flex gap-[2px] text-[11px] text-slate-muted">
        {data.map((point, index) => (
          <span key={point.date} className="flex-1 text-center tabular-nums">
            {index % labelEvery === 0 ? formatDay(point.date) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const [fromDate, setFromDate] = useState(() => daysAgo(29));
  const [toDate, setToDate] = useState(() => toIsoDate(new Date()));
  const [metric, setMetric] = useState<Metric>('orders');
  const [stats, setStats] = useState<OrderStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showTable, setShowTable] = useState(false);

  const activePreset = PRESETS.find(
    (preset) => fromDate === daysAgo(preset.days - 1) && toDate === toIsoDate(new Date()),
  )?.days;

  useEffect(() => {
    if (!fromDate || !toDate || fromDate > toDate) return;
    let isCurrent = true;
    setIsLoading(true);
    setError(null);
    const params = new URLSearchParams({ fromDate, toDate });
    authFetch(`/api/v1/orders/stats/me?${params.toString()}`)
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.message || tr('bizReports.loadFailed'));
        if (isCurrent) setStats(result?.data ?? null);
      })
      .catch((fetchError: Error) => {
        if (isCurrent) setError(fetchError.message);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [fromDate, toDate, reloadKey]);

  const finishedOrders = stats
    ? stats.deliveredOrders + stats.canceledOrders + stats.returnedOrders
    : 0;
  const deliveryRate = stats && finishedOrders > 0
    ? Math.round((stats.deliveredOrders / finishedOrders) * 1000) / 10
    : null;
  const maxAreaOrders = useMemo(
    () => Math.max(...(stats?.topDestinations ?? []).map((area) => area.orders), 1),
    [stats],
  );

  const exportCsv = () => {
    if (!stats) return;
    const rows = [
      [tr('bizReports.col.day'), tr('bizReports.col.orders'), tr('bizReports.status.delivered'), tr('adminFees.status.CANCELED'), tr('bizReports.csvCost')],
      ...stats.daily.map((point) => [point.date, point.orders, point.delivered, point.canceled, Math.round(point.shippingFee)]),
      [],
      [tr('bizReports.total'), stats.totalOrders, stats.deliveredOrders, stats.canceledOrders, Math.round(stats.totalShippingFee)],
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\n');
    // BOM để Excel đọc đúng tiếng Việt.
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bao-cao-don-hang_${stats.fromDate}_${stats.toDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(tr('bizReports.exported'));
  };

  const invalidRange = fromDate > toDate;

  return (
    <PageLayout
      variant="business"
      title={tr('bizReports.title')}
      description={tr('bizReports.description')}
      contentClassName="space-y-6"
      actions={
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex rounded-xl border border-border-strong bg-white p-1">
            {PRESETS.map((preset) => (
              <button
                key={preset.days}
                type="button"
                onClick={() => {
                  setFromDate(daysAgo(preset.days - 1));
                  setToDate(toIsoDate(new Date()));
                }}
                aria-pressed={activePreset === preset.days}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  activePreset === preset.days ? 'bg-primary-600 text-white' : 'text-slate-body hover:bg-slate-50'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <input
            type="date"
            value={fromDate}
            max={toDate}
            onChange={(event) => setFromDate(event.target.value)}
            aria-label={tr('bizReports.fromDate')}
            className="rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-heading focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
          <span className="pb-2 text-slate-muted">–</span>
          <input
            type="date"
            value={toDate}
            min={fromDate}
            max={toIsoDate(new Date())}
            onChange={(event) => setToDate(event.target.value)}
            aria-label={tr('bizReports.toDate')}
            className="rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-heading focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
          <button
            type="button"
            onClick={exportCsv}
            disabled={!stats || isLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-white px-4 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {tr('bizReports.exportCsv')}
          </button>
          {/* Bảng kê đối soát cùng khoảng ngày: đơn theo ngày chốt + đối soát ví, xuất Excel/PDF. */}
          <Link
            href={`/dashboard/statements?${new URLSearchParams({ from: fromDate, to: toDate }).toString()}`}
            aria-disabled={invalidRange}
            className={`inline-flex items-center gap-2 rounded-xl border border-border-strong bg-white px-4 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50 ${
              invalidRange ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <FileText className="h-4 w-4" />
            {tr('bizReports.statement')}
          </Link>
        </div>
      }
    >

        {invalidRange && (
          <p className="rounded-xl bg-white px-4 py-3 text-sm text-amber-800 border border-slate-200">{tr('bizReports.rangeInvalid')}</p>
        )}

        {error && !isLoading && (
          <div className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm text-red-700 border border-slate-200" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="inline-flex items-center gap-1.5 font-semibold hover:underline"
            >
              <RefreshCw className="h-4 w-4" /> {tr('common.actions.retry')}
            </button>
          </div>
        )}

        {isLoading && !stats ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        ) : stats ? (
          <div className={`space-y-6 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-3">
              <StatTile
                icon={Package}
                label={tr('bizReports.stat.total')}
                value={VND.format(stats.totalOrders)}
                hint={tr('bizReports.inProgress', { count: stats.inProgressOrders })}
              />
              <StatTile
                icon={CheckCircle}
                label={tr('bizReports.stat.successRate')}
                value={deliveryRate == null ? '—' : `${deliveryRate.toLocaleString('vi-VN')}%`}
                hint={tr('bizReports.finished', { delivered: stats.deliveredOrders, finished: finishedOrders })}
              />
              <StatTile
                icon={Wallet}
                label={tr('bizReports.stat.cost')}
                value={formatMoney(stats.totalShippingFee)}
                hint={tr('bizReports.stat.costHint')}
              />
              <StatTile
                icon={HandCoins}
                label={tr('bizReports.stat.cod')}
                value={formatMoney(stats.collectedCodValue)}
                hint={tr('bizReports.codHint', { total: formatMoney(stats.totalCodValue), count: stats.codOrders })}
              />
              <StatTile
                icon={Timer}
                label={tr('bizReports.stat.avgTime')}
                value={formatDuration(stats.averageDeliveryMinutes)}
                hint={tr('bizReports.stat.avgTimeHint')}
              />
              <StatTile
                icon={BadgePercent}
                label={tr('bizReports.stat.saved')}
                value={formatMoney(stats.totalTierDiscount)}
                hint={tr('bizReports.stat.savedHint')}
              />
            </section>

            <section className="rounded-2xl border border-border-strong/50 bg-surface-main p-5 shadow-sm">
              <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold text-slate-heading">
                  {metric === 'orders' ? tr('bizReports.chartOrders') : tr('bizReports.chartCost')}
                </h2>
                <div className="flex rounded-xl bg-slate-100 p-1 text-sm">
                  {([['orders', tr('bizReports.col.orders')], ['shippingFee', tr('bizReports.col.cost')]] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMetric(key)}
                      aria-pressed={metric === key}
                      className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                        metric === key ? 'bg-white text-slate-heading shadow-sm' : 'text-slate-muted hover:text-slate-heading'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <DailyChart data={stats.daily} metric={metric} />
              <button
                type="button"
                onClick={() => setShowTable((value) => !value)}
                className="mt-4 text-sm font-medium text-primary-600 hover:underline"
              >
                {showTable ? tr('bizReports.hideTable') : tr('bizReports.showTable')}
              </button>
              {showTable && (
                <div className="mt-3 max-h-72 overflow-auto rounded-xl border border-border-strong/50">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-muted">
                      <tr>
                        <th className="px-4 py-2 font-semibold">{tr('bizReports.col.day')}</th>
                        <th className="px-4 py-2 text-right font-semibold">{tr('bizReports.col.orders')}</th>
                        <th className="px-4 py-2 text-right font-semibold">{tr('bizReports.status.delivered')}</th>
                        <th className="px-4 py-2 text-right font-semibold">{tr('adminFees.status.CANCELED')}</th>
                        <th className="px-4 py-2 text-right font-semibold">{tr('bizReports.col.cost')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-strong/40 tabular-nums">
                      {stats.daily.map((point) => (
                        <tr key={point.date}>
                          <td className="px-4 py-2 text-slate-heading">{formatDay(point.date)}</td>
                          <td className="px-4 py-2 text-right">{point.orders}</td>
                          <td className="px-4 py-2 text-right">{point.delivered}</td>
                          <td className="px-4 py-2 text-right">{point.canceled}</td>
                          <td className="px-4 py-2 text-right">{formatMoney(point.shippingFee)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-border-strong/50 bg-surface-main p-5 shadow-sm">
                <h2 className="mb-4 font-semibold text-slate-heading">{tr('bizReports.statusBreakdown')}</h2>
                {stats.totalOrders === 0 ? (
                  <p className="text-sm text-slate-muted">{tr('bizReports.noOrders')}</p>
                ) : (
                  <>
                    <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-full" role="img"
                      aria-label={STATUS_SEGMENTS.map((segment) => `${segment.label} ${stats[segment.key]}`).join(', ')}>
                      {STATUS_SEGMENTS.filter((segment) => stats[segment.key] > 0).map((segment) => (
                        <div
                          key={segment.key}
                          title={`${segment.label}: ${stats[segment.key]}`}
                          style={{ width: `${(stats[segment.key] / stats.totalOrders) * 100}%`, backgroundColor: segment.color }}
                        />
                      ))}
                    </div>
                    <ul className="mt-5 grid grid-cols-2 gap-3">
                      {STATUS_SEGMENTS.map((segment) => (
                        <li key={segment.key} className="flex items-center gap-2 text-sm">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
                          <span className="text-slate-body">{segment.label}</span>
                          <span className="ml-auto font-semibold text-slate-heading tabular-nums">
                            {stats[segment.key]}
                            <span className="ml-1 font-normal text-slate-muted">
                              ({Math.round((stats[segment.key] / stats.totalOrders) * 100)}%)
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>

              <section className="rounded-2xl border border-border-strong/50 bg-surface-main p-5 shadow-sm">
                <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-heading">
                  <MapPin className="h-4 w-4 text-slate-muted" /> {tr('bizReports.topAreas')}
                </h2>
                {stats.topDestinations.length === 0 ? (
                  <p className="text-sm text-slate-muted">{tr('bizReports.noAreas')}</p>
                ) : (
                  <ul className="space-y-3">
                    {stats.topDestinations.map((area) => (
                      <li key={area.area}>
                        <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate text-slate-heading" title={area.area}>{area.area}</span>
                          <span className="shrink-0 text-slate-muted tabular-nums">
                            <span className="font-semibold text-slate-heading">{area.orders}</span> {tr('bizReports.areaLine')} · {formatMoney(area.shippingFee)}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100">
                          <div
                            className="h-2 rounded-full bg-blue-500"
                            style={{ width: `${(area.orders / maxAreaOrders) * 100}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-4 text-xs leading-4 text-slate-muted">
                  {tr('bizReports.areaNote')}
                  {tr('bizReports.areaSource')}
                </p>
              </section>
            </div>
          </div>
        ) : null}
    </PageLayout>
  );
}
