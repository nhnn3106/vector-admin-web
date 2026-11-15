/**
 * Báo cáo doanh thu nền tảng (payment-service `/api/v1/payments/admin/revenue`,
 * chỉ SUPER_ADMIN). Doanh thu = phần cước nền tảng giữ lại (cước thực thu − trả
 * tài xế) + phí rút tiền.
 */
import { authFetch } from './authFetch';
import { tr } from '@/i18n/runtime';

export type RevenueGroupBy = 'day' | 'month';

export interface RevenueSummary {
  grossFare: number;
  promotionSubsidy: number;
  paidFare: number;
  driverShare: number;
  tripRevenue: number;
  withdrawalFees: number;
  totalRevenue: number;
  marginRate: number;
  orderCount: number;
  deliveredOrderCount: number;
  returnedOrderCount: number;
  tripEntryCount: number;
  withdrawalCount: number;
  estimatedEntryCount: number;
}

export interface RevenueSeriesPoint {
  period: string;
  paidFare: number;
  driverShare: number;
  tripRevenue: number;
  withdrawalFees: number;
  totalRevenue: number;
  orderCount: number;
}

export interface RevenueBreakdownRow {
  key: string;
  orderCount: number;
  grossFare: number;
  promotionSubsidy: number;
  paidFare: number;
  driverShare: number;
  revenue: number;
  marginRate: number;
  businessUserId?: string;
}

export interface RevenueReconciliation {
  unmatchedTransferCount: number;
  unmatchedTransferAmount: number;
  negativeWalletCount: number;
  negativeWalletAmount: number;
  pendingWithdrawalCount: number;
  pendingWithdrawalAmount: number;
  driverEscrowHeld: number;
}

export interface PlatformRevenueReport {
  fromDate: string;
  toDate: string;
  groupBy: RevenueGroupBy;
  generatedAt: string;
  summary: RevenueSummary;
  series: RevenueSeriesPoint[];
  breakdowns: {
    byPaymentMethod: RevenueBreakdownRow[];
    byServiceType: RevenueBreakdownRow[];
    byFeeRate: RevenueBreakdownRow[];
    byOutcome: RevenueBreakdownRow[];
  };
  topBusinesses: RevenueBreakdownRow[];
  reconciliation: RevenueReconciliation;
}

export type RevenueEntryKind = 'TRIP_FEE' | 'RETURN_TRIP_FEE' | 'WITHDRAWAL_FEE';

export interface RevenueEntry {
  occurredAt: string;
  kind: RevenueEntryKind;
  orderId: string | null;
  orderCode: string | null;
  referenceCode: string | null;
  businessUserId: string | null;
  driverUserId: string | null;
  payerUserId: string | null;
  paymentMethod: string | null;
  serviceType: string | null;
  grossFare: number | null;
  promotionSubsidy: number | null;
  paidFare: number | null;
  feeRate: number | null;
  driverShare: number | null;
  platformAmount: number;
  estimated: boolean;
}

export interface RevenueBackfillResult {
  tripEntriesAdded: number;
  returnEntriesAdded: number;
  estimatedEntriesAdded: number;
  withdrawalFeesAdded: number;
  ordersNotFoundInOrderService: number;
  skippedGroups: number;
}

export class RevenueApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const BASE = '/api/v1/payments/admin/revenue';

async function readJson<T>(response: Response, fallbackMessage: string): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      response.status === 403
        ? tr('lib.revenue.superAdminOnly')
        : payload?.message || payload?.error || fallbackMessage;
    throw new RevenueApiError(message, response.status);
  }
  return payload as T;
}

const rangeParams = (fromDate: string, toDate: string) => new URLSearchParams({ fromDate, toDate });

export async function fetchPlatformRevenue(
  fromDate: string,
  toDate: string,
  groupBy: RevenueGroupBy,
): Promise<PlatformRevenueReport> {
  const params = rangeParams(fromDate, toDate);
  params.set('groupBy', groupBy);
  return readJson(await authFetch(`${BASE}?${params}`), tr('lib.revenue.loadFailed'));
}

export async function fetchPlatformRevenueEntries(fromDate: string, toDate: string): Promise<RevenueEntry[]> {
  return readJson(await authFetch(`${BASE}/entries?${rangeParams(fromDate, toDate)}`), tr('lib.revenue.entriesFailed'));
}

export async function backfillPlatformRevenue(): Promise<RevenueBackfillResult> {
  return readJson(await authFetch(`${BASE}/backfill`, { method: 'POST' }), tr('lib.revenue.backfillFailed'));
}

// ── Nhãn hiển thị ───────────────────────────────────────────────────────────

const LABELS: Record<string, string> = {
  PREPAID: tr('lib.revenue.group.PREPAID'),
  COD: tr('lib.revenue.group.COD'),
  STANDARD: tr('enums.serviceType.STANDARD'),
  EXPRESS: tr('enums.serviceType.EXPRESS'),
  DELIVERED: tr('lib.revenue.group.DELIVERED'),
  RETURNED: tr('lib.revenue.group.RETURNED'),
  UNKNOWN: tr('lib.revenue.group.UNKNOWN'),
  TRIP_FEE: tr('lib.revenue.group.TRIP_FEE'),
  RETURN_TRIP_FEE: tr('lib.revenue.group.RETURN_TRIP_FEE'),
  WITHDRAWAL_FEE: tr('lib.revenue.group.WITHDRAWAL_FEE'),
};

export const revenueLabel = (key: string | null | undefined) => (key ? LABELS[key] ?? key : '—');

/** "0.1" → "10%" (nhóm theo tỉ lệ phí nền tảng của hạng tài xế). */
export const feeRateLabel = (key: string) => (key === 'UNKNOWN' ? tr('lib.revenue.group.UNKNOWN') : tr('lib.revenue.feeRate', { rate: +(Number(key) * 100).toFixed(2) }));

/** Thác tiền của kỳ: từ cước niêm yết tới tổng doanh thu. */
export function revenueWaterfall(summary: RevenueSummary): { label: string; amount: number; total?: boolean }[] {
  return [
    { label: tr('lib.revenue.waterfall.grossFare'), amount: summary.grossFare },
    { label: tr('lib.revenue.waterfall.subsidy'), amount: -summary.promotionSubsidy },
    { label: tr('lib.revenue.waterfall.paidFare'), amount: summary.paidFare, total: true },
    { label: tr('lib.revenue.waterfall.driverShare'), amount: -summary.driverShare },
    { label: tr('lib.revenue.waterfall.tripRevenue'), amount: summary.tripRevenue, total: true },
    { label: tr('lib.revenue.waterfall.withdrawalFees'), amount: summary.withdrawalFees },
    { label: tr('lib.revenue.waterfall.totalRevenue'), amount: summary.totalRevenue, total: true },
  ];
}

// ── Excel ───────────────────────────────────────────────────────────────────

type Cell = string | number | null;

const HEADER_CELL = { fontWeight: 'bold' as const, backgroundColor: '#E2E8F0' };
const MONEY_FORMAT = '#,##0';
const PERCENT_FORMAT = '0.00%';

function toSheetData(rows: Cell[][], headerRows: number[] = [0], percentColumns: number[] = []) {
  return rows.map((row, rowIndex) =>
    row.map((value, columnIndex) => {
      if (headerRows.includes(rowIndex)) return { value: value == null ? '' : String(value), ...HEADER_CELL };
      if (typeof value === 'number') {
        return { value, type: Number, format: percentColumns.includes(columnIndex) ? PERCENT_FORMAT : MONEY_FORMAT };
      }
      return value == null ? null : { value: String(value), type: String };
    }),
  );
}

const vnDateTime = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

export async function buildRevenueXlsx(
  report: PlatformRevenueReport,
  entries: RevenueEntry[],
  businessNames: Record<string, string>,
): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const { summary } = report;
  const summaryRows: Cell[][] = [
    [tr('lib.revenue.xlsx.title'), ''],
    [tr('lib.revenue.xlsx.period'), `${report.fromDate} → ${report.toDate}`],
    [tr('lib.revenue.xlsx.generatedAt'), vnDateTime(report.generatedAt)],
    [],
    [tr('lib.revenue.xlsx.item'), 'VND'],
    ...revenueWaterfall(summary).map((step) => [step.label, step.amount] as Cell[]),
    [],
    [tr('lib.revenue.xlsx.margin'), summary.marginRate],
    [tr('lib.revenue.xlsx.orders'), summary.orderCount],
    [tr('lib.revenue.xlsx.delivered'), summary.deliveredOrderCount],
    [tr('lib.revenue.xlsx.returned'), summary.returnedOrderCount],
    [tr('lib.revenue.xlsx.withdrawals'), summary.withdrawalCount],
    [tr('lib.revenue.xlsx.estimatedRows'), summary.estimatedEntryCount],
  ];
  const summaryData = toSheetData(summaryRows, [0, 4]);
  // Biên là tỉ lệ, không phải tiền.
  const marginRow = summaryData[5 + revenueWaterfall(summary).length + 1];
  if (marginRow?.[1]) marginRow[1] = { value: summary.marginRate, type: Number, format: PERCENT_FORMAT };
  // Các dòng đếm hiện số nguyên, không định dạng tiền vẫn đúng (#,##0).

  const seriesRows: Cell[][] = [
    [tr('lib.revenue.xlsx.col.period'), tr('lib.revenue.xlsx.orders'), tr('lib.revenue.waterfall.paidFare'), tr('lib.revenue.xlsx.col.driverShare'), tr('lib.revenue.waterfall.tripRevenue'), tr('lib.revenue.group.WITHDRAWAL_FEE'), tr('lib.revenue.xlsx.col.totalRevenue')],
    ...report.series.map((point) => [
      point.period, point.orderCount, point.paidFare, point.driverShare, point.tripRevenue,
      point.withdrawalFees, point.totalRevenue,
    ]),
  ];

  const businessRows: Cell[][] = [
    [tr('lib.revenue.xlsx.col.business'), tr('lib.revenue.xlsx.orders'), tr('lib.revenue.waterfall.paidFare'), tr('lib.revenue.xlsx.col.driverShare'), tr('lib.revenue.waterfall.tripRevenue'), tr('lib.revenue.xlsx.col.margin')],
    ...report.topBusinesses.map((row) => [
      businessNames[row.key] ?? row.key, row.orderCount, row.paidFare, row.driverShare, row.revenue, row.marginRate,
    ]),
  ];

  const entryRows: Cell[][] = [
    [tr('lib.revenue.xlsx.col.time'), tr('lib.revenue.xlsx.col.type'), tr('lib.revenue.xlsx.col.reference'), tr('lib.revenue.xlsx.col.business'), tr('lib.revenue.xlsx.col.payment'), tr('lib.revenue.xlsx.col.service'), tr('lib.revenue.xlsx.col.grossFare'),
      tr('lib.revenue.xlsx.col.subsidy'), tr('lib.revenue.waterfall.paidFare'), tr('lib.revenue.xlsx.col.feeRate'), tr('lib.revenue.xlsx.col.driverShare'), tr('lib.revenue.xlsx.col.platformRevenue'), tr('lib.revenue.xlsx.col.estimated')],
    ...entries.map((entry) => [
      vnDateTime(entry.occurredAt),
      revenueLabel(entry.kind),
      entry.orderCode ?? entry.referenceCode ?? '',
      entry.businessUserId ? businessNames[entry.businessUserId] ?? entry.businessUserId : '',
      entry.paymentMethod ?? '',
      entry.serviceType ?? '',
      entry.grossFare,
      entry.promotionSubsidy,
      entry.paidFare,
      entry.feeRate,
      entry.driverShare,
      entry.platformAmount,
      entry.estimated ? tr('lib.revenue.xlsx.yes') : '',
    ]),
  ];

  const sheets = [
    { sheet: tr('lib.revenue.xlsx.sheet.summary'), data: summaryData, columns: [{ width: 44 }, { width: 24 }] },
    { sheet: tr('lib.revenue.xlsx.sheet.series'), data: toSheetData(seriesRows), columns: seriesRows[0].map(() => ({ width: 16 })), stickyRowsCount: 1 },
    { sheet: tr('lib.revenue.xlsx.col.business'), data: toSheetData(businessRows, [0], [5]), columns: [{ width: 36 }, ...businessRows[0].slice(1).map(() => ({ width: 16 }))] },
    {
      sheet: tr('lib.revenue.xlsx.sheet.entries'),
      data: toSheetData(entryRows, [0], [9]),
      columns: [{ width: 20 }, { width: 26 }, { width: 22 }, { width: 30 }, { width: 12 }, { width: 12 },
        { width: 14 }, { width: 14 }, { width: 14 }, { width: 10 }, { width: 14 }, { width: 16 }, { width: 10 }],
      stickyRowsCount: 1,
    },
  ];
  // Kiểu overload nhiều trang của thư viện quá chặt với ô trộn kiểu; dữ liệu đã đúng định dạng ở trên.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (writeXlsxFile as any)(sheets).toBlob();
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
