'use client';

import { PageLayout } from '../../../../components/layout/PageLayout';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  ArrowClockwise,
  ChartBar,
  CurrencyCircleDollar,
  DownloadSimple,
  HandCoins,
  Info,
  Percent,
  SpinnerGap,
  Truck,
  Tag,
  Wallet,
  WarningCircle,
} from '@phosphor-icons/react';
import { AuthGuard } from '../../../../components/auth/AuthGuard';
import { fetchAdminUser } from '../../../../lib/adminUsers';
import {
  backfillPlatformRevenue,
  buildRevenueXlsx,
  downloadBlob,
  feeRateLabel,
  fetchPlatformRevenue,
  fetchPlatformRevenueEntries,
  revenueLabel,
  revenueWaterfall,
  type PlatformRevenueReport,
  type RevenueBreakdownRow,
  type RevenueGroupBy,
  type RevenueSeriesPoint,
} from '../../../../lib/platformRevenue';
import { tr } from '@/i18n/runtime';

const VND = new Intl.NumberFormat('vi-VN');
const COMPACT = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const formatMoney = (value: number) => `${VND.format(Math.round(value || 0))} ₫`;
const formatPercent = (ratio: number) => `${(ratio * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

const toIsoDate = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

const PRESETS: { id: string; label: string; range: () => [string, string] }[] = [
  { id: 'today', label: tr('adminRevenue.preset.today'), range: () => [toIsoDate(new Date()), toIsoDate(new Date())] },
  {
    id: '7d',
    label: tr('adminRevenue.preset.week'),
    range: () => {
      const from = new Date();
      from.setDate(from.getDate() - 6);
      return [toIsoDate(from), toIsoDate(new Date())];
    },
  },
  {
    id: 'month',
    label: tr('adminRevenue.preset.thisMonth'),
    range: () => {
      const now = new Date();
      return [toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)), toIsoDate(now)];
    },
  },
  {
    id: 'last-month',
    label: tr('adminRevenue.preset.lastMonth'),
    range: () => {
      const now = new Date();
      return [
        toIsoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        toIsoDate(new Date(now.getFullYear(), now.getMonth(), 0)),
      ];
    },
  },
];

// Hai phần của cột chồng — thứ tự cố định, cặp liền kề phân biệt được cả với người mù màu.
const SERIES_SEGMENTS = [
  { key: 'tripRevenue', label: tr('lib.revenue.waterfall.tripRevenue'), color: '#2563eb' },
  { key: 'withdrawalFees', label: tr('lib.revenue.group.WITHDRAWAL_FEE'), color: '#16a34a' },
] as const;

const formatPeriod = (period: string, groupBy: RevenueGroupBy) => {
  const [year, month, day] = period.split('-');
  return groupBy === 'month' ? `${month}/${year}` : `${day}/${month}`;
};

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  emphasis,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  hint?: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 shadow-sm ${
        emphasis
          ? 'border-blue-500/30 bg-blue-600 text-white'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      <div className={`flex items-center gap-2 ${emphasis ? 'text-blue-100' : 'text-slate-500'}`}>
        <Icon size={16} />
        <p className="text-xs font-semibold">{label}</p>
      </div>
      <p className={`mt-3 text-2xl font-black tabular-nums ${emphasis ? '' : 'text-slate-900 dark:text-white'}`}>{value}</p>
      {hint && <p className={`mt-1 text-xs ${emphasis ? 'text-blue-100' : 'text-slate-500'}`}>{hint}</p>}
    </div>
  );
}

function RevenueChart({ data, groupBy }: { data: RevenueSeriesPoint[]; groupBy: RevenueGroupBy }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const max = Math.max(...data.map((point) => point.totalRevenue), 0);
  const niceMax = (() => {
    if (max <= 0) return 10_000;
    const rawStep = max / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const step = ([1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= rawStep) ?? 10) * magnitude;
    return step * 4;
  })();
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ratio * niceMax);
  const labelEvery = Math.max(1, Math.ceil(data.length / 12));
  const hovered = hoverIndex != null ? data[hoverIndex] : null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-500">
        {SERIES_SEGMENTS.map((segment) => (
          <span key={segment.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: segment.color }} />
            {segment.label}
          </span>
        ))}
      </div>
      <div className="relative">
        <div className="flex">
          <div className="relative h-60 w-16 shrink-0 text-[11px] tabular-nums text-slate-400">
            {ticks.map((tick) => (
              <span
                key={tick}
                className="absolute right-2"
                style={{ bottom: `${(tick / niceMax) * 100}%`, transform: 'translateY(50%)' }}
              >
                {COMPACT.format(tick)}
              </span>
            ))}
          </div>
          <div className="relative h-60 flex-1" onMouseLeave={() => setHoverIndex(null)}>
            {ticks.map((tick) => (
              <div
                key={tick}
                className={`absolute inset-x-0 border-t ${
                  tick === 0 ? 'border-slate-300 dark:border-slate-600' : 'border-slate-100 dark:border-slate-800'
                }`}
                style={{ bottom: `${(tick / niceMax) * 100}%` }}
              />
            ))}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {data.map((point, index) => (
                <button
                  key={point.period}
                  type="button"
                  className="relative flex h-full flex-1 items-end justify-center focus:outline-none"
                  onMouseEnter={() => setHoverIndex(index)}
                  onFocus={() => setHoverIndex(index)}
                  onBlur={() => setHoverIndex(null)}
                  aria-label={`${formatPeriod(point.period, groupBy)}: ${formatMoney(point.totalRevenue)}`}
                >
                  {hoverIndex === index && <span className="absolute inset-0 rounded-md bg-slate-100/70 dark:bg-slate-800/60" />}
                  <span className="relative flex w-full max-w-[32px] flex-col-reverse overflow-hidden rounded-t-[4px]"
                    style={{ height: point.totalRevenue > 0 ? `max(${(point.totalRevenue / niceMax) * 100}%, 2px)` : '0' }}
                  >
                    {SERIES_SEGMENTS.map((segment) => {
                      const value = point[segment.key];
                      return value > 0 ? (
                        <span
                          key={segment.key}
                          style={{
                            height: `${(value / point.totalRevenue) * 100}%`,
                            backgroundColor: segment.color,
                            opacity: hoverIndex == null || hoverIndex === index ? 1 : 0.55,
                          }}
                        />
                      ) : null;
                    })}
                  </span>
                </button>
              ))}
            </div>
            {hovered && hoverIndex != null && (
              <div
                className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900"
                style={{ left: `${((hoverIndex + 0.5) / data.length) * 100}%`, bottom: 'calc(100% + 8px)' }}
              >
                <p className="font-bold text-slate-900 dark:text-white">{formatPeriod(hovered.period, groupBy)}</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {tr('adminRevenue.hoverTotal')} <span className="font-semibold tabular-nums">{formatMoney(hovered.totalRevenue)}</span>
                </p>
                <p className="text-slate-500">
                  {tr('adminRevenue.hoverSplit', { trip: formatMoney(hovered.tripRevenue), fees: formatMoney(hovered.withdrawalFees) })}
                </p>
                <p className="text-slate-500">
                  {tr('adminRevenue.hoverOrders', { count: hovered.orderCount, paid: formatMoney(hovered.paidFare) })}
                </p>
              </div>
            )}
          </div>
        </div>
        <div className="ml-16 mt-2 flex gap-[2px] text-[11px] text-slate-400">
          {data.map((point, index) => (
            <span key={point.period} className="flex-1 text-center tabular-nums">
              {index % labelEvery === 0 ? formatPeriod(point.period, groupBy) : ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function BreakdownTable({
  title,
  rows,
  labelOf,
}: {
  title: string;
  rows: RevenueBreakdownRow[];
  labelOf: (key: string) => string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <p className="border-b border-slate-100 px-4 py-3 text-sm font-bold dark:border-slate-800">{title}</p>
      {rows.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-slate-500">{tr('adminRevenue.noData')}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th className="px-4 py-2 font-semibold">{tr('adminRevenue.col.group')}</th>
              <th className="px-2 py-2 text-right font-semibold">{tr('adminRevenue.col.orders')}</th>
              <th className="px-2 py-2 text-right font-semibold">{tr('adminRevenue.col.paid')}</th>
              <th className="px-2 py-2 text-right font-semibold">Doanh thu</th>
              <th className="px-4 py-2 text-right font-semibold">{tr('lib.revenue.xlsx.col.margin')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => (
              <tr key={row.key}>
                <td className="px-4 py-2 font-medium">{labelOf(row.key)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{VND.format(row.orderCount)}</td>
                <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{formatMoney(row.paidFare)}</td>
                <td className="whitespace-nowrap px-2 py-2 text-right font-semibold tabular-nums">{formatMoney(row.revenue)}</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-500">{formatPercent(row.marginRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function RevenueReport() {
  const [[fromDate, toDate], setRange] = useState<[string, string]>(() => PRESETS[2].range());
  const [preset, setPreset] = useState<string | null>('month');
  const [groupBy, setGroupBy] = useState<RevenueGroupBy>('day');
  const [report, setReport] = useState<PlatformRevenueReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [backfillOpen, setBackfillOpen] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [businessNames, setBusinessNames] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReport(await fetchPlatformRevenue(fromDate, toDate, groupBy));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : tr('lib.revenue.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, groupBy]);

  useEffect(() => {
    load();
  }, [load]);

  // Tên doanh nghiệp cho bảng top: sổ doanh thu chỉ lưu id người dùng IAM.
  useEffect(() => {
    const missing = (report?.topBusinesses ?? []).map((row) => row.key).filter((id) => !(id in businessNames));
    if (missing.length === 0) return;
    let cancelled = false;
    Promise.all(
      missing.map(async (id) => {
        try {
          const detail = await fetchAdminUser(id);
          const account = detail.account;
          return [id, account.companyLegalName || account.displayName || account.email || id] as const;
        } catch {
          return [id, id] as const;
        }
      }),
    ).then((pairs) => {
      if (!cancelled) setBusinessNames((current) => ({ ...current, ...Object.fromEntries(pairs) }));
    });
    return () => {
      cancelled = true;
    };
  }, [report, businessNames]);

  const applyPreset = (id: string) => {
    const found = PRESETS.find((item) => item.id === id);
    if (!found) return;
    setPreset(id);
    setRange(found.range());
  };

  const exportExcel = async () => {
    if (!report) return;
    setExporting(true);
    try {
      const entries = await fetchPlatformRevenueEntries(report.fromDate, report.toDate);
      const blob = await buildRevenueXlsx(report, entries, businessNames);
      downloadBlob(blob, `doanh-thu-nen-tang_${report.fromDate}_${report.toDate}.xlsx`);
    } catch (exportError) {
      toast.error(exportError instanceof Error ? exportError.message : tr('adminRevenue.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const runBackfill = async () => {
    setBackfilling(true);
    try {
      const result = await backfillPlatformRevenue();
      const added =
        result.tripEntriesAdded + result.returnEntriesAdded + result.withdrawalFeesAdded;
      toast.success(
        added > 0
          ? tr('adminRevenue.backfilled', { added, trips: result.tripEntriesAdded, returns: result.returnEntriesAdded, fees: result.withdrawalFeesAdded, estimated: result.estimatedEntriesAdded ? tr('adminRevenue.estimatedSuffix', { count: result.estimatedEntriesAdded }) : '' })
          : tr('adminRevenue.nothingToBackfill'),
      );
      setBackfillOpen(false);
      await load();
    } catch (backfillError) {
      toast.error(backfillError instanceof Error ? backfillError.message : tr('lib.revenue.backfillFailed'));
    } finally {
      setBackfilling(false);
    }
  };

  const summary = report?.summary;
  const waterfall = useMemo(() => (summary ? revenueWaterfall(summary) : []), [summary]);
  const hasData = !!summary && (summary.tripEntryCount > 0 || summary.withdrawalCount > 0);

  return (
    <PageLayout
      variant="admin"
      title={tr('adminRevenue.title')}
      description={tr('adminRevenue.description')}
      contentClassName="space-y-6"
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setBackfillOpen(true)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {tr('adminRevenue.backfillOld')}
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <ArrowClockwise size={16} className={loading ? 'animate-spin' : ''} /> {tr('common.actions.refresh')}
          </button>
          <button
            type="button"
            onClick={exportExcel}
            disabled={!report || exporting}
            className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900"
          >
            {exporting ? <SpinnerGap size={16} className="animate-spin" /> : <DownloadSimple size={16} />} {tr('adminRevenue.exportExcel')}
          </button>
        </div>
      }
    >

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyPreset(item.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                preset === item.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-500">
          {tr('adminRevenue.from')}
          <input
            type="date"
            value={fromDate}
            max={toDate}
            onChange={(event) => {
              setPreset(null);
              setRange([event.target.value, toDate]);
            }}
            className="rounded-lg border border-slate-300 bg-transparent px-2 py-1.5 text-slate-900 dark:border-slate-700 dark:text-white"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-500">
          {tr('adminRevenue.to')}
          <input
            type="date"
            value={toDate}
            min={fromDate}
            onChange={(event) => {
              setPreset(null);
              setRange([fromDate, event.target.value]);
            }}
            className="rounded-lg border border-slate-300 bg-transparent px-2 py-1.5 text-slate-900 dark:border-slate-700 dark:text-white"
          />
        </label>
        <div className="ml-auto flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(['day', 'month'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setGroupBy(value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                groupBy === value
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {value === 'day' ? tr('adminRevenue.byDay') : tr('adminRevenue.byMonth')}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-red-300">
          <WarningCircle size={20} /> {error}
        </div>
      )}

      {loading && !report ? (
        <div className="flex items-center justify-center gap-2 p-16 text-slate-500">
          <SpinnerGap className="animate-spin" /> {tr('adminRevenue.loading')}
        </div>
      ) : report && summary ? (
        <>
          {summary.estimatedEntryCount > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-amber-900 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-200">
              <Info size={20} className="mt-0.5 shrink-0" />
              {tr('adminRevenue.estimatedNote', { count: summary.estimatedEntryCount })}
              
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              icon={CurrencyCircleDollar}
              label={tr('lib.revenue.xlsx.col.totalRevenue')}
              value={formatMoney(summary.totalRevenue)}
              hint={tr('adminRevenue.totalHint', { orders: VND.format(summary.orderCount), withdrawals: VND.format(summary.withdrawalCount) })}
              emphasis
            />
            <StatTile
              icon={Truck}
              label={tr('lib.revenue.waterfall.tripRevenue')}
              value={formatMoney(summary.tripRevenue)}
              hint={tr('adminRevenue.tripHint', { delivered: VND.format(summary.deliveredOrderCount), returned: VND.format(summary.returnedOrderCount) })}
            />
            <StatTile
              icon={HandCoins}
              label={tr('lib.revenue.group.WITHDRAWAL_FEE')}
              value={formatMoney(summary.withdrawalFees)}
              hint={tr('adminRevenue.feeHint', { count: VND.format(summary.withdrawalCount) })}
            />
            <StatTile
              icon={Percent}
              label={tr('adminRevenue.marginLabel')}
              value={formatPercent(summary.marginRate)}
              hint={tr('adminRevenue.marginHint')}
            />
            <StatTile icon={Wallet} label={tr('lib.revenue.waterfall.paidFare')} value={formatMoney(summary.paidFare)} hint={tr('adminRevenue.paidHint')} />
            <StatTile icon={Truck} label={tr('adminRevenue.paidDrivers')} value={formatMoney(summary.driverShare)} />
            <StatTile
              icon={Tag}
              label={tr('adminRevenue.subsidy')}
              value={formatMoney(summary.promotionSubsidy)}
              hint={tr('adminRevenue.subsidyHint')}
            />
            <StatTile icon={ChartBar} label={tr('lib.revenue.xlsx.col.grossFare')} value={formatMoney(summary.grossFare)} hint={tr('adminRevenue.beforeDiscount')} />
          </div>

          <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="mb-4 font-bold">{groupBy === 'day' ? tr('adminRevenue.chartByDay') : tr('adminRevenue.chartByMonth')}</p>
              {hasData ? (
                <RevenueChart data={report.series} groupBy={report.groupBy} />
              ) : (
                <p className="py-16 text-center text-sm text-slate-500">
                  {tr('adminRevenue.emptyHint')}
                  
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="mb-3 font-bold">{tr('adminRevenue.waterfall')}</p>
              <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {waterfall.map((step) => (
                  <div
                    key={step.label}
                    className={`flex items-center justify-between gap-3 py-2 ${step.total ? 'font-bold' : 'text-slate-600 dark:text-slate-300'}`}
                  >
                    <span>{step.label}</span>
                    <span className={`tabular-nums ${step.amount < 0 ? 'text-red-600 dark:text-red-400' : ''}`}>
                      {step.amount < 0 ? `−${formatMoney(-step.amount)}` : formatMoney(step.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-6 2xl:grid-cols-2">
            <BreakdownTable title={tr('adminRevenue.byPayment')} rows={report.breakdowns.byPaymentMethod} labelOf={revenueLabel} />
            <BreakdownTable title={tr('adminRevenue.byService')} rows={report.breakdowns.byServiceType} labelOf={revenueLabel} />
            <BreakdownTable title={tr('adminRevenue.byFeeRate')} rows={report.breakdowns.byFeeRate} labelOf={feeRateLabel} />
            <BreakdownTable title={tr('adminRevenue.byOutcome')} rows={report.breakdowns.byOutcome} labelOf={revenueLabel} />
          </div>

          <BreakdownTable
            title={tr('adminRevenue.topBusinesses')}
            rows={report.topBusinesses}
            labelOf={(key) => businessNames[key] ?? tr('adminRevenue.loadingName')}
          />

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="font-bold">{tr('adminRevenue.reconcile')}</p>
            <p className="mt-1 text-xs text-slate-500">{tr('adminRevenue.reconcileNote')}</p>
            <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <p className="text-slate-500">{tr('adminRevenue.unmatched')}</p>
                <p className="mt-1 font-bold tabular-nums">{formatMoney(report.reconciliation.unmatchedTransferAmount)}</p>
                <p className="text-xs text-slate-500">{tr('adminRevenue.toReview', { count: report.reconciliation.unmatchedTransferCount })}</p>
              </div>
              <div>
                <p className="text-slate-500">{tr('adminRevenue.negative')}</p>
                <p className="mt-1 font-bold tabular-nums">{formatMoney(report.reconciliation.negativeWalletAmount)}</p>
                <p className="text-xs text-slate-500">{tr('adminRevenue.wallets', { count: report.reconciliation.negativeWalletCount })}</p>
              </div>
              <div>
                <p className="text-slate-500">{tr('adminRevenue.pendingWithdrawals')}</p>
                <p className="mt-1 font-bold tabular-nums">{formatMoney(report.reconciliation.pendingWithdrawalAmount)}</p>
                <p className="text-xs text-slate-500">{tr('adminRevenue.requests', { count: report.reconciliation.pendingWithdrawalCount })}</p>
              </div>
              <div>
                <p className="text-slate-500">{tr('adminRevenue.heldDeposits')}</p>
                <p className="mt-1 font-bold tabular-nums">{formatMoney(report.reconciliation.driverEscrowHeld)}</p>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {backfillOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <h2 className="text-lg font-black">{tr('adminRevenue.backfillOld')}</h2>
            <p className="mt-2 text-sm text-slate-500">
              {tr('adminRevenue.backfillBody')}
              
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBackfillOpen(false)}
                className="rounded-xl border px-4 py-2 text-sm font-semibold"
              >
                {tr('common.actions.cancel')}
              </button>
              <button
                type="button"
                onClick={runBackfill}
                disabled={backfilling}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {backfilling ? tr('adminRevenue.backfilling') : tr('adminRevenue.backfill')}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageLayout>
  );
}

export default function RevenuePage() {
  return (
    <AuthGuard roles={['SUPER_ADMIN']}>
      <RevenueReport />
    </AuthGuard>
  );
}
