import { tr } from '@/i18n/runtime';
/**
 * Bảng kê đối soát (phiếu đối soát) của doanh nghiệp — kiểu dữ liệu, nhãn và
 * các dòng xuất file. Số liệu do backend tính hết
 * (GET /api/v1/orders/statements/me, order-service ghép phần ví từ
 * payment-service); ở đây chỉ định dạng, KHÔNG tự cộng trừ lại tiền.
 *
 * Đây là chứng từ đối soát nội bộ, không phải hoá đơn GTGT.
 */

export const STATEMENT_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export type StatementBalances = { available: number; held: number; total: number };

export type WalletCategoryLine = {
  category: string;
  count: number;
  amount: number;
  availableDelta: number;
  heldDelta: number;
  totalDelta: number;
};

export type WalletMovement = {
  transactionId: number | null;
  category: string;
  at: string;
  amount: number;
  availableDelta: number;
  heldDelta: number;
  totalDelta: number;
  transactionType: string | null;
  status: string | null;
  orderId: string | null;
  orderCode: string | null;
  description: string | null;
  referenceCode: string | null;
};

export type WalletSection = {
  walletFound: boolean;
  currency: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  opening: StatementBalances;
  closing: StatementBalances;
  walletClosing: StatementBalances;
  currentWallet: StatementBalances;
  difference: StatementBalances;
  unrecordedAdjustments: number;
  balanced: boolean;
  categories: WalletCategoryLine[];
  movements: WalletMovement[];
};

export type StatementOrderLine = {
  orderId: string;
  orderCode: string;
  createdAt: string | null;
  finalizedAt: string | null;
  status: string;
  serviceType: string | null;
  paymentMethod: string | null;
  paymentStatus: string | null;
  pickupDistrict: string | null;
  dropoffDistrict: string | null;
  units: number;
  baseFare: number | null;
  peakSurcharge: number | null;
  rainSurcharge: number | null;
  demandSurcharge: number | null;
  listPrice: number;
  tierDiscount: number;
  voucherDiscount: number;
  voucherCode: string | null;
  shippingFee: number;
  cancelledBeforePickupShare: number;
  shippingFeePayer: 'BUSINESS_WALLET' | 'RECIPIENT' | 'NONE';
  recipientPaidShippingFee: number;
  prepaidHeld: number;
  prepaidSettled: number;
  prepaidRefunded: number;
  failedDeliveryFee: number;
  returnFee: number;
  walletCharged: number;
  stillHeld: number;
  codCollected: number;
  codCredited: number;
  flags: string[];
};

export type StatementOrderTotals = {
  orders: number;
  delivered: number;
  partiallyDelivered: number;
  returned: number;
  canceled: number;
  flaggedOrders: number;
  baseFare: number;
  peakSurcharge: number;
  rainSurcharge: number;
  demandSurcharge: number;
  listPrice: number;
  tierDiscount: number;
  voucherDiscount: number;
  shippingFee: number;
  recipientPaidShippingFee: number;
  prepaidSettled: number;
  prepaidRefunded: number;
  failedDeliveryFee: number;
  returnFee: number;
  walletCharged: number;
  stillHeld: number;
  codCollected: number;
  codCredited: number;
};

export type CrossCheckLine = { category: string; fromOrders: number; fromWallet: number; difference: number };

export type BusinessStatement = {
  statementNumber: string;
  customerId: string;
  fromDate: string;
  toDate: string;
  timeZone: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  periodClosed: boolean;
  dateBasis: string;
  currency: string;
  orders: StatementOrderLine[];
  orderTotals: StatementOrderTotals;
  inProgress: { orders: number; prepaidAmount: number };
  wallet: WalletSection;
  crossCheck: CrossCheckLine[];
  warnings: string[];
};

/** Thông tin doanh nghiệp in ở đầu bảng kê — lấy nguyên từ hồ sơ IAM. */
export type StatementParty = {
  companyLegalName?: string | null;
  taxCode?: string | null;
  streetAddress?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
};

export const NOT_VAT_INVOICE_NOTE =
  tr('statement.notVatNote');

export const DATE_BASIS_NOTE = tr('statement.dateBasisNote');

export const WALLET_CATEGORY_LABELS: Record<string, string> = {
  TOP_UP: tr('statement.walletCategory.TOP_UP'),
  PREPAID_HOLD: tr('statement.walletCategory.PREPAID_HOLD'),
  FEE_SETTLED: tr('statement.walletCategory.FEE_SETTLED'),
  FEE_REFUND: tr('statement.walletCategory.FEE_REFUND'),
  COD_CREDIT: tr('statement.walletCategory.COD_CREDIT'),
  FAILED_DELIVERY_FEE: tr('statement.walletCategory.FAILED_DELIVERY_FEE'),
  RETURN_FEE: tr('statement.walletCategory.RETURN_FEE'),
  WITHDRAWAL_REQUEST: tr('statement.walletCategory.WITHDRAWAL_REQUEST'),
  WITHDRAWAL_PAID: tr('statement.walletCategory.WITHDRAWAL_PAID'),
  WITHDRAWAL_RETURNED: tr('statement.walletCategory.WITHDRAWAL_RETURNED'),
  UNRECORDED_ADJUSTMENT: tr('statement.walletCategory.UNRECORDED_ADJUSTMENT'),
  OTHER: tr('statement.walletCategory.OTHER'),
};

/** Nhóm luôn hiện trên bảng ví (kể cả bằng 0) để người đọc thấy đủ các khoản chính. */
export const CORE_WALLET_CATEGORIES = [
  'TOP_UP', 'FEE_SETTLED', 'FEE_REFUND', 'COD_CREDIT', 'RETURN_FEE', 'WITHDRAWAL_PAID',
];

export const ORDER_STATUS_LABELS: Record<string, string> = {
  DELIVERED: tr('statement.orderStatus.DELIVERED'),
  PARTIALLY_DELIVERED: tr('statement.orderStatus.PARTIALLY_DELIVERED'),
  RETURNED: tr('statement.orderStatus.RETURNED'),
  CANCELED: tr('statement.orderStatus.CANCELED'),
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  PREPAID: tr('statement.paymentMethod.PREPAID'),
  COD: tr('statement.paymentMethod.COD'),
};

export const SERVICE_TYPE_LABELS: Record<string, string> = {
  STANDARD: tr('statement.serviceType.STANDARD'),
  EXPRESS: tr('statement.serviceType.EXPRESS'),
};

export const FEE_PAYER_LABELS: Record<string, string> = {
  BUSINESS_WALLET: tr('statement.feePayer.BUSINESS_WALLET'),
  RECIPIENT: tr('statement.feePayer.RECIPIENT'),
  NONE: tr('statement.feePayer.NONE'),
};

export const ORDER_FLAG_LABELS: Record<string, string> = {
  PREPAID_STILL_HELD: tr('statement.flag.PREPAID_STILL_HELD'),
  PREPAID_SETTLEMENT_MISMATCH: tr('statement.flag.PREPAID_SETTLEMENT_MISMATCH'),
  COD_CREDIT_MISMATCH: tr('statement.flag.COD_CREDIT_MISMATCH'),
  RETURN_FEE_MISSING: tr('statement.flag.RETURN_FEE_MISSING'),
};

export const CROSS_CHECK_LABELS: Record<string, string> = {
  FEE_SETTLED: tr('statement.crossCheck.FEE_SETTLED'),
  FEE_REFUND: tr('statement.crossCheck.FEE_REFUND'),
  FAILED_DELIVERY_FEE: tr('statement.crossCheck.FAILED_DELIVERY_FEE'),
  RETURN_FEE: tr('statement.crossCheck.RETURN_FEE'),
  COD_CREDIT: tr('statement.crossCheck.COD_CREDIT'),
};

const VND = new Intl.NumberFormat('vi-VN');

export const formatMoney = (value: number | null | undefined) =>
  value == null ? '—' : `${VND.format(Math.round(value))}đ`;

/** Có dấu + cho số dương — dùng cho cột biến động. */
export const formatSignedMoney = (value: number) => {
  const rounded = Math.round(value);
  if (rounded === 0) return '0đ';
  return `${rounded > 0 ? '+' : '−'}${VND.format(Math.abs(rounded))}đ`;
};

const DATE_FORMAT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: STATEMENT_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric',
});
const DATE_TIME_FORMAT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: STATEMENT_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

/** Ngày lịch dạng "2026-10-01" → "01/10/2026" (không qua Date để khỏi lệch múi giờ). */
export const formatIsoDay = (isoDay: string) => {
  const [year, month, day] = isoDay.split('-');
  return `${day}/${month}/${year}`;
};

export const formatInstantDate = (iso: string | null | undefined) =>
  iso ? DATE_FORMAT.format(new Date(iso)) : '—';

export const formatInstantDateTime = (iso: string | null | undefined) =>
  iso ? DATE_TIME_FORMAT.format(new Date(iso)) : '—';

/** Ngày hôm nay theo giờ Việt Nam, dạng yyyy-MM-dd. */
export const todayInVietnam = (now: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: STATEMENT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(now);

/** Ngày đầu và cuối của tháng "yyyy-MM". */
export const monthRange = (month: string) => {
  const [year, monthIndex] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  return { fromDate: `${month}-01`, toDate: `${month}-${String(lastDay).padStart(2, '0')}` };
};

export const routeLabel = (line: Pick<StatementOrderLine, 'pickupDistrict' | 'dropoffDistrict'>) =>
  `${line.pickupDistrict || '—'} → ${line.dropoffDistrict || '—'}`;

export const surchargeTotal = (line: Pick<StatementOrderLine, 'peakSurcharge' | 'rainSurcharge' | 'demandSurcharge'>) =>
  line.peakSurcharge == null && line.rainSurcharge == null && line.demandSurcharge == null
    ? null
    : (line.peakSurcharge ?? 0) + (line.rainSurcharge ?? 0) + (line.demandSurcharge ?? 0);

/** Các nhóm ví hiện trên bảng: nhóm chính + nhóm có phát sinh, theo thứ tự backend trả. */
export const visibleWalletCategories = (categories: WalletCategoryLine[]) =>
  categories.filter((line) => line.count > 0 || CORE_WALLET_CATEGORIES.includes(line.category));

// ── Dòng xuất file (dùng chung cho CSV và Excel) ─────────────────────────────

export type ExportCell = string | number | null;
export type ExportRow = ExportCell[];

const label = (labels: Record<string, string>, key: string | null | undefined) =>
  key ? labels[key] ?? key : '';

const round = (value: number | null | undefined): number | null => (value == null ? null : Math.round(value));

export function buildHeaderRows(statement: BusinessStatement, party: StatementParty | null): ExportRow[] {
  return [
    [tr('statement.heading')],
    [tr('statement.export.statementNumber'), statement.statementNumber],
    [tr('statement.business'), party?.companyLegalName ?? ''],
    [tr('statement.taxCode'), party?.taxCode ?? ''],
    [tr('statement.address'), party?.streetAddress ?? ''],
    [tr('statement.period'), `${formatIsoDay(statement.fromDate)} – ${formatIsoDay(statement.toDate)}`],
    [tr('statement.generatedAt'), formatInstantDateTime(statement.generatedAt)],
    [tr('statement.export.note'), NOT_VAT_INVOICE_NOTE],
    [tr('statement.export.dateBasis'), DATE_BASIS_NOTE],
  ];
}

export const ORDER_EXPORT_HEADER: string[] = [
  tr('statement.h.no'), tr('statement.col.orderCode'), tr('statement.h.createdAt'), tr('statement.col.finalizedAt'), tr('statement.h.fromDistrict'), tr('statement.h.toDistrict'), tr('statement.h.service'), tr('statement.h.status'), tr('statement.col.payment'),
  tr('statement.h.baseFare'), tr('statement.h.peak'), tr('statement.h.rain'), tr('statement.h.demand'), tr('statement.h.listPrice'),
  tr('statement.h.tierDiscount'), 'Voucher', tr('statement.h.voucherCode'), tr('statement.h.feeAfterDiscount'), tr('statement.h.canceledShare'),
  tr('statement.h.feePayer'), tr('statement.h.recipientPaid'), tr('statement.h.settled'), tr('statement.h.refunded'), tr('statement.h.failedFee'),
  tr('statement.h.returnFee'), tr('statement.h.walletCharged'), tr('statement.h.stillHeld'), tr('statement.h.codCollected'), tr('statement.h.codCredited'), tr('statement.h.flags'),
];

export function buildOrderRows(statement: BusinessStatement): ExportRow[] {
  const rows: ExportRow[] = statement.orders.map((line, index) => [
    index + 1,
    line.orderCode,
    formatInstantDateTime(line.createdAt),
    formatInstantDateTime(line.finalizedAt),
    line.pickupDistrict ?? '',
    line.dropoffDistrict ?? '',
    label(SERVICE_TYPE_LABELS, line.serviceType),
    label(ORDER_STATUS_LABELS, line.status),
    label(PAYMENT_METHOD_LABELS, line.paymentMethod),
    round(line.baseFare),
    round(line.peakSurcharge),
    round(line.rainSurcharge),
    round(line.demandSurcharge),
    round(line.listPrice),
    round(line.tierDiscount),
    round(line.voucherDiscount),
    line.voucherCode ?? '',
    round(line.shippingFee),
    round(line.cancelledBeforePickupShare),
    label(FEE_PAYER_LABELS, line.shippingFeePayer),
    round(line.recipientPaidShippingFee),
    round(line.prepaidSettled),
    round(line.prepaidRefunded),
    round(line.failedDeliveryFee),
    round(line.returnFee),
    round(line.walletCharged),
    round(line.stillHeld),
    round(line.codCollected),
    round(line.codCredited),
    line.flags.map((flag) => label(ORDER_FLAG_LABELS, flag)).join('; '),
  ]);
  const totals = statement.orderTotals;
  rows.push([
    null, tr('statement.export.totalRow'), null, null, null, null, null, tr('statement.export.ordersCount', { count: totals.orders }), null,
    round(totals.baseFare), round(totals.peakSurcharge), round(totals.rainSurcharge), round(totals.demandSurcharge),
    round(totals.listPrice), round(totals.tierDiscount), round(totals.voucherDiscount), null, round(totals.shippingFee),
    null, null, round(totals.recipientPaidShippingFee), round(totals.prepaidSettled), round(totals.prepaidRefunded),
    round(totals.failedDeliveryFee), round(totals.returnFee), round(totals.walletCharged), round(totals.stillHeld),
    round(totals.codCollected), round(totals.codCredited),
    totals.flaggedOrders > 0 ? tr('statement.export.flagged', { count: totals.flaggedOrders }) : '',
  ]);
  return [ORDER_EXPORT_HEADER, ...rows];
}

export function buildWalletRows(statement: BusinessStatement): ExportRow[] {
  const wallet = statement.wallet;
  const balanceRow = (title: string, balances: StatementBalances): ExportRow =>
    [title, null, round(balances.available), round(balances.held), round(balances.total)];
  const rows: ExportRow[] = [
    [tr('statement.col.item'), tr('statement.col.txCount'), tr('statement.col.available'), tr('statement.col.held'), tr('statement.col.total')],
    balanceRow(tr('statement.opening'), wallet.opening),
    ...visibleWalletCategories(wallet.categories).map((line): ExportRow => [
      label(WALLET_CATEGORY_LABELS, line.category), line.count,
      round(line.availableDelta), round(line.heldDelta), round(line.totalDelta),
    ]),
    balanceRow(tr('statement.closingComputed'), wallet.closing),
    balanceRow(tr('statement.walletClosing'), wallet.walletClosing),
    balanceRow(tr('statement.difference'), wallet.difference),
    [tr('statement.export.result'), wallet.balanced ? tr('statement.export.matched') : tr('statement.export.mismatchUpper')],
  ];
  return rows;
}

export function buildMovementRows(statement: BusinessStatement): ExportRow[] {
  return [
    [tr('statement.col.time'), tr('statement.col.item'), tr('statement.col.orderCode'), tr('statement.col.description'), tr('statement.col.reference'), tr('statement.col.amount'), tr('statement.col.available'), tr('statement.col.held'), tr('statement.col.total')],
    ...statement.wallet.movements.map((movement): ExportRow => [
      formatInstantDateTime(movement.at),
      label(WALLET_CATEGORY_LABELS, movement.category),
      movement.orderCode ?? '',
      movement.description ?? '',
      movement.referenceCode ?? '',
      round(movement.amount),
      round(movement.availableDelta),
      round(movement.heldDelta),
      round(movement.totalDelta),
    ]),
  ];
}

export function buildSummaryRows(statement: BusinessStatement): ExportRow[] {
  const totals = statement.orderTotals;
  const wallet = statement.wallet;
  return [
    [tr('statement.summary.finalized'), totals.orders],
    [tr('statement.summary.breakdown'),
      `${totals.delivered} / ${totals.partiallyDelivered} / ${totals.returned} / ${totals.canceled}`],
    [tr('statement.h.listPrice'), round(totals.listPrice)],
    [tr('statement.summary.discount'), round(totals.tierDiscount + totals.voucherDiscount)],
    [tr('statement.h.feeAfterDiscount'), round(totals.shippingFee)],
    [tr('statement.summary.recipientPaid'), round(totals.recipientPaidShippingFee)],
    [tr('statement.summary.walletCharged'), round(totals.walletCharged)],
    [tr('statement.summary.ofWhichReturnFee'), round(totals.returnFee)],
    [tr('statement.h.codCollected'), round(totals.codCollected)],
    [tr('statement.summary.codCredited'), round(totals.codCredited)],
    [tr('statement.summary.opening'), round(wallet.opening.total)],
    [tr('statement.summary.closing'), round(wallet.walletClosing.total)],
    [tr('statement.summary.walletCheck'), wallet.balanced ? tr('statement.export.matched') : tr('statement.mismatch')],
    [tr('statement.summary.inProgress'), statement.inProgress.orders],
  ];
}

// ── CSV ─────────────────────────────────────────────────────────────────────

const csvCell = (value: ExportCell) => {
  if (value == null) return '';
  const text = String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Một file CSV gồm các phần nối nhau, cách bằng dòng trống. Có BOM để Excel đọc đúng tiếng Việt. */
export function buildStatementCsv(statement: BusinessStatement, party: StatementParty | null): string {
  const sections: ExportRow[][] = [
    buildHeaderRows(statement, party),
    [[tr('statement.export.summary')], ...buildSummaryRows(statement)],
    [[tr('statement.export.sectionOrders')], ...buildOrderRows(statement)],
    [[tr('statement.export.sectionWallet')], ...buildWalletRows(statement)],
    [[tr('statement.export.sectionMovements')], ...buildMovementRows(statement)],
  ];
  const lines = sections.map((rows) => rows.map((row) => row.map(csvCell).join(',')).join('\n'));
  return '﻿' + lines.join('\n\n') + '\n';
}

// ── Excel (.xlsx) ───────────────────────────────────────────────────────────

const HEADER_CELL = { fontWeight: 'bold' as const, backgroundColor: '#E2E8F0' };
const MONEY_FORMAT = '#,##0';

function toSheetData(rows: ExportRow[], headerRowIndexes: number[] = [0]) {
  return rows.map((row, rowIndex) =>
    row.map((value) => {
      if (headerRowIndexes.includes(rowIndex)) return { value: value == null ? '' : String(value), ...HEADER_CELL };
      if (typeof value === 'number') return { value, type: Number, format: MONEY_FORMAT };
      return value == null ? null : { value: String(value), type: String };
    }),
  );
}

/** File .xlsx 4 trang: Tổng hợp, Đơn hàng, Đối soát ví, Giao dịch ví. Nạp thư viện khi bấm xuất. */
export async function buildStatementXlsx(statement: BusinessStatement, party: StatementParty | null): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const headerRows = buildHeaderRows(statement, party);
  const summary: ExportRow[] = [...headerRows, [], [tr('statement.export.summary'), 'VND'], ...buildSummaryRows(statement)];
  const sheets = [
    {
      sheet: tr('statement.sheet.summary'),
      data: toSheetData(summary, [0, headerRows.length + 1]),
      columns: [{ width: 42 }, { width: 70 }],
    },
    {
      sheet: tr('statement.sheet.orders'),
      data: toSheetData(buildOrderRows(statement)),
      columns: ORDER_EXPORT_HEADER.map((title) => ({ width: Math.max(12, Math.min(28, title.length + 2)) })),
      stickyRowsCount: 1,
    },
    {
      sheet: tr('statement.sheet.wallet'),
      data: toSheetData(buildWalletRows(statement)),
      columns: [{ width: 42 }, { width: 14 }, { width: 16 }, { width: 16 }, { width: 16 }],
    },
    {
      sheet: tr('statement.sheet.movements'),
      data: toSheetData(buildMovementRows(statement)),
      columns: [{ width: 18 }, { width: 34 }, { width: 22 }, { width: 60 }, { width: 22 },
        { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }],
      stickyRowsCount: 1,
    },
  ];
  // Kiểu overload nhiều trang của thư viện quá chặt với ô trộn kiểu; dữ liệu đã đúng định dạng ở trên.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (writeXlsxFile as any)(sheets).toBlob();
}

export function downloadStatementFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const statementFileName =(statement: BusinessStatement, extension: 'csv' | 'xlsx') =>
  `bang-ke-doi-soat_${statement.statementNumber}.${extension}`;
