'use client';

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

const VND = new Intl.NumberFormat('vi-VN');
const COMPACT = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const formatMoney = (value: number) => `${VND.format(Math.round(value || 0))} ₫`;
const formatPercent = (ratio: number) => `${(ratio * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

const toIsoDate = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

const PRESETS: { id: string; label: string; range: () => [string, string] }[] = [
  { id: 'today', label: 'Hôm nay', range: () => [toIsoDate(new Date()), toIsoDate(new Date())] },
  {
    id: '7d',
    label: '7 ngày',
    range: () => {
      const from = new Date();
      from.setDate(from.getDate() - 6);
      return [toIsoDate(from), toIsoDate(new Date())];
    },
  },
  {
    id: 'month',
    label: 'Tháng này',
    range: () => {
      const now = new Date();
      return [toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)), toIsoDate(now)];
    },
  },
  {
    id: 'last-month',
    label: 'Tháng trước',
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
  { key: 'tripRevenue', label: 'Doanh thu cước', color: '#2563eb' },
  { key: 'withdrawalFees', label: 'Phí rút tiền', color: '#16a34a' },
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
        <p className="text-xs font-semibold uppercase tracking-wider">{label}</p>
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
                  Tổng doanh thu: <span className="font-semibold tabular-nums">{formatMoney(hovered.totalRevenue)}</span>
                </p>
                <p className="text-slate-500">
                  Cước {formatMoney(hovered.tripRevenue)} · Phí rút {formatMoney(hovered.withdrawalFees)}
                </p>
                <p className="text-slate-500">
                  {hovered.orderCount} đơn · cước thực thu {formatMoney(hovered.paidFare)}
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
        <p className="px-4 py-6 text-center text-sm text-slate-500">Chưa có dữ liệu trong kỳ.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-2 font-semibold">Nhóm</th>
              <th className="px-2 py-2 text-right font-semibold">Đơn</th>
              <th className="px-2 py-2 text-right font-semibold">Cước thu</th>
              <th className="px-2 py-2 text-right font-semibold">Doanh thu</th>
              <th className="px-4 py-2 text-right font-semibold">Biên</th>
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
      setError(loadError instanceof Error ? loadError.message : 'Không tải được báo cáo doanh thu.');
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
      toast.error(exportError instanceof Error ? exportError.message : 'Không xuất được file Excel.');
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
          ? `Đã ghi bù ${added} khoản (${result.tripEntriesAdded} đơn giao, ${result.returnEntriesAdded} đơn hoàn, ${result.withdrawalFeesAdded} phí rút${result.estimatedEntriesAdded ? `, ${result.estimatedEntriesAdded} ước tính` : ''}).`
          : 'Không có khoản cũ nào cần ghi bù.',
      );
      setBackfillOpen(false);
      await load();
    } catch (backfillError) {
      toast.error(backfillError instanceof Error ? backfillError.message : 'Không ghi bù được dữ liệu cũ.');
    } finally {
      setBackfilling(false);
    }
  };

  const summary = report?.summary;
  const waterfall = useMemo(() => (summary ? revenueWaterfall(summary) : []), [summary]);
  const hasData = !!summary && (summary.tripEntryCount > 0 || summary.withdrawalCount > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Doanh thu nền tảng</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Phần cước nền tảng giữ lại sau khi trả tài xế, cộng phí rút tiền. Tính theo ngày đơn giao hoặc
            hoàn xong (giờ Việt Nam); đơn đang giao chưa tính, đơn huỷ không tính.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setBackfillOpen(true)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Ghi bù dữ liệu cũ
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <ArrowClockwise size={16} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
          <button
            type="button"
            onClick={exportExcel}
            disabled={!report || exporting}
            className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900"
          >
            {exporting ? <SpinnerGap size={16} className="animate-spin" /> : <DownloadSimple size={16} />} Xuất Excel
          </button>
        </div>
      </div>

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
          Từ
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
          đến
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
              Theo {value === 'day' ? 'ngày' : 'tháng'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          <WarningCircle size={20} /> {error}
        </div>
      )}

      {loading && !report ? (
        <div className="flex items-center justify-center gap-2 p-16 text-slate-500">
          <SpinnerGap className="animate-spin" /> Đang tải báo cáo…
        </div>
      ) : report && summary ? (
        <>
          {summary.estimatedEntryCount > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <Info size={20} className="mt-0.5 shrink-0" />
              {summary.estimatedEntryCount} khoản trong kỳ được ghi bù từ dữ liệu cũ không đủ thông tin, số liệu của các
              khoản đó là ước tính (phí nền tảng mặc định 10%).
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              icon={CurrencyCircleDollar}
              label="Tổng doanh thu"
              value={formatMoney(summary.totalRevenue)}
              hint={`${VND.format(summary.orderCount)} đơn · ${VND.format(summary.withdrawalCount)} lệnh rút`}
              emphasis
            />
            <StatTile
              icon={Truck}
              label="Doanh thu cước"
              value={formatMoney(summary.tripRevenue)}
              hint={`${VND.format(summary.deliveredOrderCount)} đơn giao · ${VND.format(summary.returnedOrderCount)} đơn hoàn`}
            />
            <StatTile
              icon={HandCoins}
              label="Phí rút tiền"
              value={formatMoney(summary.withdrawalFees)}
              hint={`5.500 ₫ / lệnh rút đã duyệt · ${VND.format(summary.withdrawalCount)} lệnh`}
            />
            <StatTile
              icon={Percent}
              label="Biên trên cước thu"
              value={formatPercent(summary.marginRate)}
              hint="Doanh thu cước ÷ cước thực thu"
            />
            <StatTile icon={Wallet} label="Cước thực thu" value={formatMoney(summary.paidFare)} hint="Doanh nghiệp / người nhận đã trả" />
            <StatTile icon={Truck} label="Đã trả tài xế" value={formatMoney(summary.driverShare)} />
            <StatTile
              icon={Tag}
              label="Nền tảng bù ưu đãi"
              value={formatMoney(summary.promotionSubsidy)}
              hint="Giảm theo hạng + voucher doanh nghiệp"
            />
            <StatTile icon={ChartBar} label="Cước niêm yết" value={formatMoney(summary.grossFare)} hint="Trước ưu đãi" />
          </div>

          <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="mb-4 font-bold">Doanh thu theo {groupBy === 'day' ? 'ngày' : 'tháng'}</p>
              {hasData ? (
                <RevenueChart data={report.series} groupBy={report.groupBy} />
              ) : (
                <p className="py-16 text-center text-sm text-slate-500">
                  Chưa có khoản doanh thu nào trong kỳ. Nếu hệ thống đã có đơn giao xong trước khi có sổ doanh thu, bấm
                  “Ghi bù dữ liệu cũ”.
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="mb-3 font-bold">Thác tiền của kỳ</p>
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
            <BreakdownTable title="Theo phương thức thanh toán" rows={report.breakdowns.byPaymentMethod} labelOf={revenueLabel} />
            <BreakdownTable title="Theo loại dịch vụ" rows={report.breakdowns.byServiceType} labelOf={revenueLabel} />
            <BreakdownTable title="Theo phí hạng tài xế" rows={report.breakdowns.byFeeRate} labelOf={feeRateLabel} />
            <BreakdownTable title="Giao thành công / hoàn hàng" rows={report.breakdowns.byOutcome} labelOf={revenueLabel} />
          </div>

          <BreakdownTable
            title="Top doanh nghiệp theo doanh thu"
            rows={report.topBusinesses}
            labelOf={(key) => businessNames[key] ?? 'Đang tải tên…'}
          />

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="font-bold">Đối chiếu (không tính vào doanh thu)</p>
            <p className="mt-1 text-xs text-slate-500">Số liệu hiện tại, không theo kỳ đã chọn.</p>
            <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <p className="text-slate-500">Chuyển khoản chưa khớp mã (giữ hộ)</p>
                <p className="mt-1 font-bold tabular-nums">{formatMoney(report.reconciliation.unmatchedTransferAmount)}</p>
                <p className="text-xs text-slate-500">{report.reconciliation.unmatchedTransferCount} giao dịch cần soát</p>
              </div>
              <div>
                <p className="text-slate-500">Ví đang âm (công nợ phải thu)</p>
                <p className="mt-1 font-bold tabular-nums">{formatMoney(report.reconciliation.negativeWalletAmount)}</p>
                <p className="text-xs text-slate-500">{report.reconciliation.negativeWalletCount} ví</p>
              </div>
              <div>
                <p className="text-slate-500">Lệnh rút chờ duyệt</p>
                <p className="mt-1 font-bold tabular-nums">{formatMoney(report.reconciliation.pendingWithdrawalAmount)}</p>
                <p className="text-xs text-slate-500">{report.reconciliation.pendingWithdrawalCount} lệnh</p>
              </div>
              <div>
                <p className="text-slate-500">Ký quỹ tiền hàng tài xế đang giữ</p>
                <p className="mt-1 font-bold tabular-nums">{formatMoney(report.reconciliation.driverEscrowHeld)}</p>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {backfillOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <h2 className="text-lg font-black">Ghi bù dữ liệu cũ</h2>
            <p className="mt-2 text-sm text-slate-500">
              Đọc lại các bút toán chia cước và các lệnh rút đã duyệt phát sinh trước khi có sổ doanh thu, rồi
              ghi vào sổ. Không thay đổi số dư ví nào. Chạy lại nhiều lần cũng không cộng trùng.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBackfillOpen(false)}
                className="rounded-xl border px-4 py-2 text-sm font-semibold"
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={runBackfill}
                disabled={backfilling}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {backfilling ? 'Đang ghi bù…' : 'Ghi bù'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RevenuePage() {
  return (
    <AuthGuard roles={['SUPER_ADMIN']}>
      <RevenueReport />
    </AuthGuard>
  );
}
