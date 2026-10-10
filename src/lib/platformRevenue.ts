/**
 * Báo cáo doanh thu nền tảng (payment-service `/api/v1/payments/admin/revenue`,
 * chỉ SUPER_ADMIN). Doanh thu = phần cước nền tảng giữ lại (cước thực thu − trả
 * tài xế) + phí rút tiền.
 */
import { authFetch } from './authFetch';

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
        ? 'Chỉ tài khoản SUPER_ADMIN mới xem được báo cáo doanh thu.'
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
  return readJson(await authFetch(`${BASE}?${params}`), 'Không tải được báo cáo doanh thu.');
}

export async function fetchPlatformRevenueEntries(fromDate: string, toDate: string): Promise<RevenueEntry[]> {
  return readJson(await authFetch(`${BASE}/entries?${rangeParams(fromDate, toDate)}`), 'Không tải được chi tiết doanh thu.');
}

export async function backfillPlatformRevenue(): Promise<RevenueBackfillResult> {
  return readJson(await authFetch(`${BASE}/backfill`, { method: 'POST' }), 'Không ghi bù được dữ liệu cũ.');
}

// ── Nhãn hiển thị ───────────────────────────────────────────────────────────

const LABELS: Record<string, string> = {
  PREPAID: 'Trả trước (ví)',
  COD: 'Thu hộ (COD)',
  STANDARD: 'Tiêu chuẩn',
  EXPRESS: 'Hoả tốc',
  DELIVERED: 'Giao thành công',
  RETURNED: 'Hoàn hàng',
  UNKNOWN: 'Không rõ',
  TRIP_FEE: 'Phí cước — giao thành công',
  RETURN_TRIP_FEE: 'Phí cước — hoàn hàng',
  WITHDRAWAL_FEE: 'Phí rút tiền',
};

export const revenueLabel = (key: string | null | undefined) => (key ? LABELS[key] ?? key : '—');

/** "0.1" → "10%" (nhóm theo tỉ lệ phí nền tảng của hạng tài xế). */
export const feeRateLabel = (key: string) => (key === 'UNKNOWN' ? 'Không rõ' : `Phí ${+(Number(key) * 100).toFixed(2)}%`);

/** Thác tiền của kỳ: từ cước niêm yết tới tổng doanh thu. */
export function revenueWaterfall(summary: RevenueSummary): { label: string; amount: number; total?: boolean }[] {
  return [
    { label: 'Cước niêm yết (trước ưu đãi)', amount: summary.grossFare },
    { label: '− Ưu đãi hạng + voucher (nền tảng chịu)', amount: -summary.promotionSubsidy },
    { label: 'Cước thực thu', amount: summary.paidFare, total: true },
    { label: '− Trả tài xế', amount: -summary.driverShare },
    { label: 'Doanh thu cước', amount: summary.tripRevenue, total: true },
    { label: '+ Phí rút tiền', amount: summary.withdrawalFees },
    { label: 'Tổng doanh thu nền tảng', amount: summary.totalRevenue, total: true },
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
    ['BÁO CÁO DOANH THU NỀN TẢNG', ''],
    ['Kỳ báo cáo', `${report.fromDate} → ${report.toDate}`],
    ['Lập lúc', vnDateTime(report.generatedAt)],
    [],
    ['Khoản mục', 'VND'],
    ...revenueWaterfall(summary).map((step) => [step.label, step.amount] as Cell[]),
    [],
    ['Biên doanh thu cước / cước thực thu', summary.marginRate],
    ['Số đơn', summary.orderCount],
    ['— giao thành công', summary.deliveredOrderCount],
    ['— hoàn hàng', summary.returnedOrderCount],
    ['Số lệnh rút đã duyệt', summary.withdrawalCount],
    ['Dòng ghi bù ước tính', summary.estimatedEntryCount],
  ];
  const summaryData = toSheetData(summaryRows, [0, 4]);
  // Biên là tỉ lệ, không phải tiền.
  const marginRow = summaryData[5 + revenueWaterfall(summary).length + 1];
  if (marginRow?.[1]) marginRow[1] = { value: summary.marginRate, type: Number, format: PERCENT_FORMAT };
  // Các dòng đếm hiện số nguyên, không định dạng tiền vẫn đúng (#,##0).

  const seriesRows: Cell[][] = [
    ['Kỳ', 'Số đơn', 'Cước thực thu', 'Trả tài xế', 'Doanh thu cước', 'Phí rút tiền', 'Tổng doanh thu'],
    ...report.series.map((point) => [
      point.period, point.orderCount, point.paidFare, point.driverShare, point.tripRevenue,
      point.withdrawalFees, point.totalRevenue,
    ]),
  ];

  const businessRows: Cell[][] = [
    ['Doanh nghiệp', 'Số đơn', 'Cước thực thu', 'Trả tài xế', 'Doanh thu cước', 'Biên'],
    ...report.topBusinesses.map((row) => [
      businessNames[row.key] ?? row.key, row.orderCount, row.paidFare, row.driverShare, row.revenue, row.marginRate,
    ]),
  ];

  const entryRows: Cell[][] = [
    ['Thời điểm', 'Loại', 'Mã đơn / mã lệnh', 'Doanh nghiệp', 'Thanh toán', 'Dịch vụ', 'Cước niêm yết',
      'Ưu đãi nền tảng chịu', 'Cước thực thu', 'Tỉ lệ phí', 'Trả tài xế', 'Doanh thu nền tảng', 'Ước tính'],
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
      entry.estimated ? 'Có' : '',
    ]),
  ];

  const sheets = [
    { sheet: 'Tổng hợp', data: summaryData, columns: [{ width: 44 }, { width: 24 }] },
    { sheet: 'Theo kỳ', data: toSheetData(seriesRows), columns: seriesRows[0].map(() => ({ width: 16 })), stickyRowsCount: 1 },
    { sheet: 'Doanh nghiệp', data: toSheetData(businessRows, [0], [5]), columns: [{ width: 36 }, ...businessRows[0].slice(1).map(() => ({ width: 16 }))] },
    {
      sheet: 'Chi tiết',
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
