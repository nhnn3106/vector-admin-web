'use client';

import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Printer, RefreshCw,
} from 'lucide-react';
import { authFetch } from '../../../lib/authFetch';
import { useGetMeQuery } from '../../../features/auth/api/authApi';
import {
  buildStatementCsv,
  buildStatementXlsx,
  CROSS_CHECK_LABELS,
  DATE_BASIS_NOTE,
  downloadStatementFile,
  FEE_PAYER_LABELS,
  formatInstantDate,
  formatInstantDateTime,
  formatIsoDay,
  formatMoney,
  formatSignedMoney,
  monthRange,
  NOT_VAT_INVOICE_NOTE,
  ORDER_FLAG_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  routeLabel,
  SERVICE_TYPE_LABELS,
  statementFileName,
  surchargeTotal,
  todayInVietnam,
  visibleWalletCategories,
  WALLET_CATEGORY_LABELS,
  type BusinessStatement,
  type StatementBalances,
  type StatementParty,
} from '../../../lib/business-statement';

type Mode = 'month' | 'range';

/**
 * In / "Lưu PDF": chỉ giữ lại #statement-doc. Layout dashboard bọc trang trong
 * các khung fixed + overflow-hidden (sẽ cắt bảng kê còn 1 trang khi in), nên
 * lúc in mọi tổ tiên của bảng kê được trả về dòng chảy bình thường, còn mọi
 * phần tử không chứa / không nằm trong bảng kê (sidebar, ví, chuông...) bị ẩn.
 */
const PRINT_CSS = `
@media print {
  @page { size: A4 landscape; margin: 10mm; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body *:not(:has(#statement-doc)):not(#statement-doc):not(#statement-doc *) { display: none !important; }
  body *:has(#statement-doc) {
    position: static !important; overflow: visible !important; height: auto !important; max-height: none !important;
    min-height: 0 !important; padding: 0 !important; margin: 0 !important; display: block !important;
    transform: none !important; background: #fff !important; box-shadow: none !important; border: 0 !important;
  }
  #statement-doc { -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 10px; }
  #statement-doc thead { display: table-header-group; }
  #statement-doc tr { break-inside: avoid; }
}
`;

const thClass = 'px-2 py-2 font-semibold text-left whitespace-nowrap';
const thNum = 'px-2 py-2 font-semibold text-right whitespace-nowrap';
const tdClass = 'px-2 py-1.5 align-top';
const tdNum = 'px-2 py-1.5 align-top text-right tabular-nums whitespace-nowrap';

function SummaryTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border-strong bg-white p-3 break-inside-avoid">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-muted">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums text-slate-heading">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-muted">{hint}</p>}
    </div>
  );
}

function BalanceRow({ label, balances, strong }: { label: string; balances: StatementBalances; strong?: boolean }) {
  return (
    <tr className={strong ? 'bg-slate-50 font-semibold text-slate-heading' : ''}>
      <td className={tdClass}>{label}</td>
      <td className={tdNum} />
      <td className={tdNum}>{formatMoney(balances.available)}</td>
      <td className={tdNum}>{formatMoney(balances.held)}</td>
      <td className={tdNum}>{formatMoney(balances.total)}</td>
    </tr>
  );
}

export default function StatementsPage() {
  const today = todayInVietnam();
  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [rangeFrom, setRangeFrom] = useState(`${today.slice(0, 7)}-01`);
  const [rangeTo, setRangeTo] = useState(today);
  const [statement, setStatement] = useState<BusinessStatement | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isExporting, setIsExporting] = useState(false);

  const { data: profile } = useGetMeQuery();
  const party: StatementParty | null = useMemo(() => {
    const me = profile?.data;
    if (!me) return null;
    return {
      companyLegalName: me.enterpriseProfile?.companyLegalName ?? me.displayName,
      taxCode: me.enterpriseProfile?.taxCode,
      streetAddress: me.enterpriseProfile?.streetAddress,
      email: me.email,
      phoneNumber: me.phoneNumber,
    };
  }, [profile]);

  // Mở từ trang Báo cáo: /dashboard/statements?from=yyyy-MM-dd&to=yyyy-MM-dd.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const from = params.get('from');
    const to = params.get('to');
    const isDay = (value: string | null): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (isDay(from) && isDay(to) && from <= to) {
      setMode('range');
      setRangeFrom(from);
      setRangeTo(to);
    }
  }, []);

  const { fromDate, toDate } = mode === 'month' ? monthRange(month) : { fromDate: rangeFrom, toDate: rangeTo };
  const invalidRange = !fromDate || !toDate || fromDate > toDate;

  useEffect(() => {
    if (invalidRange) return;
    let isCurrent = true;
    setIsLoading(true);
    setError(null);
    const params = new URLSearchParams({ fromDate, toDate });
    authFetch(`/api/v1/orders/statements/me?${params.toString()}`)
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.message || 'Không lập được bảng kê đối soát.');
        if (isCurrent) setStatement(result?.data ?? null);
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
  }, [fromDate, toDate, invalidRange, reloadKey]);

  const exportCsv = () => {
    if (!statement) return;
    const blob = new Blob([buildStatementCsv(statement, party)], { type: 'text/csv;charset=utf-8' });
    downloadStatementFile(blob, statementFileName(statement, 'csv'));
    toast.success('Đã xuất file CSV.');
  };

  const exportXlsx = async () => {
    if (!statement) return;
    setIsExporting(true);
    try {
      const blob = await buildStatementXlsx(statement, party);
      downloadStatementFile(blob, statementFileName(statement, 'xlsx'));
      toast.success('Đã xuất file Excel.');
    } catch {
      toast.error('Không tạo được file Excel, hãy thử xuất CSV.');
    } finally {
      setIsExporting(false);
    }
  };

  const wallet = statement?.wallet;
  const totals = statement?.orderTotals;

  return (
    // pt-20: chừa chỗ cho ví + chuông cố định ở góc phải trên (DashboardLayout).
    <div className="h-full overflow-y-auto no-scrollbar bg-surface-paper p-6 pt-20">
      <style>{PRINT_CSS}</style>
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between print:hidden">
          <div>
            <h1 className="text-2xl font-bold text-slate-heading">Bảng kê đối soát</h1>
            <p className="mt-1 text-sm text-slate-muted">
              Đơn đã chốt, cước phí và biến động ví trong kỳ. Không phải hoá đơn GTGT.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex rounded-xl border border-border-strong bg-white p-1 text-sm">
              {([['month', 'Theo tháng'], ['range', 'Khoảng ngày']] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  aria-pressed={mode === key}
                  className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    mode === key ? 'bg-blue-600 text-white' : 'text-slate-body hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode === 'month' ? (
              <input
                type="month"
                value={month}
                max={today.slice(0, 7)}
                onChange={(event) => event.target.value && setMonth(event.target.value)}
                aria-label="Tháng đối soát"
                className="rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-heading focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            ) : (
              <>
                <input
                  type="date"
                  value={rangeFrom}
                  max={rangeTo}
                  onChange={(event) => setRangeFrom(event.target.value)}
                  aria-label="Từ ngày"
                  className="rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-heading focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <span className="pb-2 text-slate-muted">–</span>
                <input
                  type="date"
                  value={rangeTo}
                  min={rangeFrom}
                  onChange={(event) => setRangeTo(event.target.value)}
                  aria-label="Đến ngày"
                  className="rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-heading focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </>
            )}
            <button
              type="button"
              onClick={exportXlsx}
              disabled={!statement || isLoading || isExporting}
              className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-white px-3 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" /> Xuất Excel
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={!statement || isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-white px-3 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" /> Xuất CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!statement || isLoading}
              title='Chọn "Lưu dưới dạng PDF" trong hộp thoại in'
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Printer className="h-4 w-4" /> In / Lưu PDF
            </button>
          </div>
        </header>

        {invalidRange && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 print:hidden">
            Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.
          </p>
        )}

        {error && !isLoading && (
          <div className="flex items-center justify-between rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 print:hidden" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="inline-flex items-center gap-1.5 font-semibold hover:underline"
            >
              <RefreshCw className="h-4 w-4" /> Thử lại
            </button>
          </div>
        )}

        {isLoading && !statement ? (
          <div className="space-y-3 print:hidden">
            <div className="h-32 animate-pulse rounded-2xl bg-slate-200/70" />
            <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
          </div>
        ) : statement && wallet && totals ? (
          <article
            id="statement-doc"
            className={`space-y-6 rounded-2xl border border-border-strong bg-white p-6 text-sm text-slate-body shadow-sm transition-opacity ${
              isLoading ? 'opacity-60' : ''
            }`}
          >
            {/* ── Đầu bảng kê ── */}
            <section className="flex flex-col gap-4 border-b border-border-strong pb-4 md:flex-row md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Vector Logistics</p>
                <h2 className="mt-1 text-xl font-bold text-slate-heading">BẢNG KÊ ĐỐI SOÁT</h2>
                <p className="text-slate-muted">Số: <span className="font-mono font-semibold text-slate-heading">{statement.statementNumber}</span></p>
                <p className="mt-2 max-w-xl rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{NOT_VAT_INVOICE_NOTE}</p>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm md:min-w-[360px]">
                <dt className="text-slate-muted">Doanh nghiệp</dt>
                <dd className="font-semibold text-slate-heading">{party?.companyLegalName || '—'}</dd>
                <dt className="text-slate-muted">Mã số thuế</dt>
                <dd className="text-slate-heading">{party?.taxCode || '—'}</dd>
                <dt className="text-slate-muted">Địa chỉ</dt>
                <dd className="text-slate-heading">{party?.streetAddress || '—'}</dd>
                <dt className="text-slate-muted">Liên hệ</dt>
                <dd className="text-slate-heading">{[party?.email, party?.phoneNumber].filter(Boolean).join(' · ') || '—'}</dd>
                <dt className="text-slate-muted">Kỳ đối soát</dt>
                <dd className="font-semibold text-slate-heading">
                  {formatIsoDay(statement.fromDate)} – {formatIsoDay(statement.toDate)}
                </dd>
                <dt className="text-slate-muted">Lập lúc</dt>
                <dd className="text-slate-heading">{formatInstantDateTime(statement.generatedAt)}</dd>
              </dl>
            </section>

            {!statement.periodClosed && (
              <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
                Kỳ chưa kết thúc: số liệu tính đến thời điểm lập bảng kê và có thể thay đổi khi có thêm đơn được chốt.
              </p>
            )}

            {/* ── Tổng hợp ── */}
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
              <SummaryTile
                label="Đơn đã chốt"
                value={String(totals.orders)}
                hint={`${totals.delivered + totals.partiallyDelivered} giao · ${totals.returned} hoàn · ${totals.canceled} huỷ`}
              />
              <SummaryTile
                label="Cước sau ưu đãi"
                value={formatMoney(totals.shippingFee)}
                hint={`Ưu đãi ${formatMoney(totals.tierDiscount + totals.voucherDiscount)}`}
              />
              <SummaryTile
                label="Đã trừ ví cho đơn"
                value={formatMoney(totals.walletCharged)}
                hint={`Gồm phí hoàn ${formatMoney(totals.returnFee)}`}
              />
              <SummaryTile
                label="Người nhận trả cước"
                value={formatMoney(totals.recipientPaidShippingFee)}
                hint="Đơn COD, trả trực tiếp tài xế"
              />
              <SummaryTile
                label="COD ghi có ví"
                value={formatMoney(totals.codCredited)}
                hint={`Thu hộ ${formatMoney(totals.codCollected)}`}
              />
              <SummaryTile
                label="Số dư ví cuối kỳ"
                value={formatMoney(wallet.walletClosing.total)}
                hint={`Đầu kỳ ${formatMoney(wallet.opening.total)}`}
              />
            </section>

            {/* ── I. Đơn hàng ── */}
            <section className="space-y-2">
              <h3 className="text-base font-bold text-slate-heading">I. Bảng kê đơn hàng</h3>
              {statement.orders.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-slate-muted">
                  Không có đơn nào được chốt trong kỳ này.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border-strong print:overflow-visible">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-muted">
                      <tr>
                        <th className={thClass}>#</th>
                        <th className={thClass}>Mã đơn</th>
                        <th className={thClass}>Ngày chốt</th>
                        <th className={thClass}>Tuyến (quận)</th>
                        <th className={thClass}>Dịch vụ / Trạng thái</th>
                        <th className={thClass}>Thanh toán</th>
                        <th className={thNum}>Cước bảng giá</th>
                        <th className={thNum}>Ưu đãi</th>
                        <th className={thNum}>Cước tính</th>
                        <th className={thNum}>Phí hoàn</th>
                        <th className={thNum}>Trừ ví</th>
                        <th className={thNum}>COD thu hộ</th>
                        <th className={thNum}>COD ghi có</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-strong/70">
                      {statement.orders.map((line, index) => {
                        const surcharges = surchargeTotal(line);
                        const canceled = line.status === 'CANCELED';
                        const discount = line.tierDiscount + line.voucherDiscount;
                        return (
                          <tr key={line.orderId} className={line.flags.length > 0 ? 'bg-amber-50/60' : ''}>
                            <td className={`${tdClass} text-slate-muted`}>{index + 1}</td>
                            <td className={tdClass}>
                              <p className="font-mono font-semibold text-slate-heading">{line.orderCode}</p>
                              {line.flags.length > 0 && (
                                <p className="mt-0.5 flex items-start gap-1 text-[11px] text-amber-700">
                                  <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                                  {line.flags.map((flag) => ORDER_FLAG_LABELS[flag] ?? flag).join('; ')}
                                </p>
                              )}
                            </td>
                            <td className={`${tdClass} whitespace-nowrap`}>{formatInstantDate(line.finalizedAt)}</td>
                            <td className={tdClass}>{routeLabel(line)}</td>
                            <td className={tdClass}>
                              <p>{SERVICE_TYPE_LABELS[line.serviceType ?? ''] ?? line.serviceType ?? '—'}</p>
                              <p className="text-[11px] text-slate-muted">{ORDER_STATUS_LABELS[line.status] ?? line.status}</p>
                            </td>
                            <td className={tdClass}>
                              <p>{PAYMENT_METHOD_LABELS[line.paymentMethod ?? ''] ?? line.paymentMethod ?? '—'}</p>
                              <p className="text-[11px] text-slate-muted">Cước: {FEE_PAYER_LABELS[line.shippingFeePayer]}</p>
                            </td>
                            <td className={tdNum}>
                              <p>{formatMoney(line.listPrice)}</p>
                              {line.baseFare != null && (
                                <p className="text-[11px] text-slate-muted">
                                  {formatMoney(line.baseFare)}{surcharges ? ` + phụ phí ${formatMoney(surcharges)}` : ''}
                                </p>
                              )}
                            </td>
                            <td className={tdNum}>{discount ? `−${formatMoney(discount)}` : '—'}</td>
                            <td className={`${tdNum} font-semibold text-slate-heading`}>
                              {canceled ? <span className="text-slate-muted line-through">{formatMoney(line.shippingFee)}</span> : formatMoney(line.shippingFee)}
                            </td>
                            <td className={tdNum}>{line.returnFee ? formatMoney(line.returnFee) : '—'}</td>
                            <td className={tdNum}>
                              <p>{line.walletCharged ? formatMoney(line.walletCharged) : '—'}</p>
                              {line.prepaidRefunded > 0 && (
                                <p className="text-[11px] text-emerald-700">hoàn {formatMoney(line.prepaidRefunded)}</p>
                              )}
                            </td>
                            <td className={tdNum}>{line.paymentMethod === 'COD' ? formatMoney(line.codCollected) : '—'}</td>
                            <td className={tdNum}>{line.paymentMethod === 'COD' ? formatMoney(line.codCredited) : '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-slate-50 font-semibold text-slate-heading">
                      <tr>
                        <td className={tdClass} colSpan={6}>Tổng ({totals.orders} đơn, không tính cước đơn huỷ)</td>
                        <td className={tdNum}>{formatMoney(totals.listPrice)}</td>
                        <td className={tdNum}>−{formatMoney(totals.tierDiscount + totals.voucherDiscount)}</td>
                        <td className={tdNum}>{formatMoney(totals.shippingFee)}</td>
                        <td className={tdNum}>{formatMoney(totals.returnFee)}</td>
                        <td className={tdNum}>{formatMoney(totals.walletCharged)}</td>
                        <td className={tdNum}>{formatMoney(totals.codCollected)}</td>
                        <td className={tdNum}>{formatMoney(totals.codCredited)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
              <p className="text-[11px] text-slate-muted">
                Cước bảng giá = cước cơ bản (mở cửa + theo km, đã nhân hệ số dịch vụ) + phụ phí cao điểm/mưa/cung – cầu
                ({formatMoney(totals.peakSurcharge)} / {formatMoney(totals.rainSurcharge)} / {formatMoney(totals.demandSurcharge)} trong kỳ).
                Ưu đãi gồm ưu đãi hạng thành viên và voucher. &quot;Trừ ví&quot; là số đã thực trừ theo sổ ví: tất toán phí ship,
                cước đơn COD giao không thành công và phí hoàn hàng. File Excel có đủ từng cột chi tiết.
              </p>
              {statement.inProgress.orders > 0 && (
                <p className="text-[11px] text-slate-muted">
                  Còn {statement.inProgress.orders} đơn tạo trước cuối kỳ đang xử lý (đang giữ {formatMoney(statement.inProgress.prepaidAmount)} phí ship trả trước) —
                  chưa có trong bảng kê này.
                </p>
              )}
            </section>

            {/* ── II. Đối soát ví ── */}
            <section className="space-y-2 break-inside-avoid">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-heading">II. Đối soát ví doanh nghiệp</h3>
                {wallet.balanced ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Khớp: đầu kỳ + phát sinh = cuối kỳ
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5" /> Không khớp
                  </span>
                )}
              </div>
              {!wallet.balanced && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800" role="alert">
                  <p className="font-semibold">Số dư ví không khớp với sổ giao dịch.</p>
                  {wallet.difference.total !== 0 && (
                    <p>
                      Số dư cuối kỳ theo ví thực tế lệch {formatSignedMoney(wallet.difference.total)} so với đầu kỳ + phát sinh
                      (khả dụng {formatSignedMoney(wallet.difference.available)}, đang giữ {formatSignedMoney(wallet.difference.held)}).
                    </p>
                  )}
                  {wallet.unrecordedAdjustments !== 0 && (
                    <p>
                      Trong kỳ có {formatSignedMoney(wallet.unrecordedAdjustments)} biến động số dư không có bút toán đi kèm
                      (phát hiện qua số dư ghi trước giao dịch).
                    </p>
                  )}
                  <p>Vui lòng liên hệ Vector để được kiểm tra trước khi dùng bảng kê này.</p>
                </div>
              )}
              {!wallet.walletFound && (
                <p className="text-xs text-slate-muted">Doanh nghiệp chưa có ví — mọi số dư bằng 0.</p>
              )}
              <div className="overflow-x-auto rounded-xl border border-border-strong">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-muted">
                    <tr>
                      <th className={thClass}>Khoản mục</th>
                      <th className={thNum}>Số giao dịch</th>
                      <th className={thNum}>Khả dụng</th>
                      <th className={thNum}>Đang giữ</th>
                      <th className={thNum}>Tổng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-strong/70">
                    <BalanceRow label={`Số dư đầu kỳ (${formatIsoDay(statement.fromDate)})`} balances={wallet.opening} strong />
                    {visibleWalletCategories(wallet.categories).map((line) => (
                      <tr key={line.category} className={line.category === 'UNRECORDED_ADJUSTMENT' ? 'bg-red-50' : ''}>
                        <td className={tdClass}>{WALLET_CATEGORY_LABELS[line.category] ?? line.category}</td>
                        <td className={tdNum}>{line.count}</td>
                        <td className={tdNum}>{formatSignedMoney(line.availableDelta)}</td>
                        <td className={tdNum}>{formatSignedMoney(line.heldDelta)}</td>
                        <td className={tdNum}>{formatSignedMoney(line.totalDelta)}</td>
                      </tr>
                    ))}
                    <BalanceRow label="Số dư cuối kỳ (đầu kỳ + phát sinh)" balances={wallet.closing} strong />
                    <BalanceRow
                      label={statement.periodClosed ? `Số dư cuối kỳ theo ví thực tế (${formatIsoDay(statement.toDate)})` : 'Số dư ví thực tế lúc lập'}
                      balances={wallet.walletClosing}
                      strong
                    />
                    {!wallet.balanced && <BalanceRow label="Chênh lệch" balances={wallet.difference} />}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-muted">
                &quot;Đang giữ&quot; là phí ship trả trước của đơn chưa chốt và lệnh rút chờ duyệt. Tạm giữ, hoàn phí và tạo lệnh rút chỉ
                chuyển tiền giữa hai cột nên không đổi tổng số dư.
              </p>

              {statement.crossCheck.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-border-strong">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-muted">
                      <tr>
                        <th className={thClass}>Đối chiếu đơn ↔ ví</th>
                        <th className={thNum}>Theo đơn trong bảng kê</th>
                        <th className={thNum}>Phát sinh ví trong kỳ</th>
                        <th className={thNum}>Chênh lệch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-strong/70">
                      {statement.crossCheck.map((line) => (
                        <tr key={line.category}>
                          <td className={tdClass}>{CROSS_CHECK_LABELS[line.category] ?? line.category}</td>
                          <td className={tdNum}>{formatMoney(line.fromOrders)}</td>
                          <td className={tdNum}>{formatMoney(line.fromWallet)}</td>
                          <td className={tdNum}>{line.difference ? formatSignedMoney(line.difference) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="border-t border-border-strong px-3 py-2 text-[11px] text-slate-muted">
                    Chỉ để tham khảo: chênh lệch là bình thường khi tiền của một đơn được ghi sổ khác kỳ với ngày chốt đơn
                    (vd. khách chuyển khoản COD trước khi đơn chốt) hoặc thuộc đơn chưa chốt.
                  </p>
                </div>
              )}
            </section>

            {/* ── III. Giao dịch ví ── */}
            <section className="space-y-2">
              <h3 className="text-base font-bold text-slate-heading">III. Chi tiết biến động ví trong kỳ</h3>
              {wallet.movements.length === 0 ? (
                <p className="text-xs text-slate-muted">Không có biến động nào trong kỳ.</p>
              ) : (
                <div className="max-h-[480px] overflow-auto rounded-xl border border-border-strong print:max-h-none print:overflow-visible">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-muted">
                      <tr>
                        <th className={thClass}>Thời gian</th>
                        <th className={thClass}>Khoản mục</th>
                        <th className={thClass}>Đơn</th>
                        <th className={thClass}>Diễn giải</th>
                        <th className={thNum}>Khả dụng</th>
                        <th className={thNum}>Đang giữ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-strong/70">
                      {wallet.movements.map((movement, index) => (
                        <tr
                          key={`${movement.transactionId ?? 'x'}-${movement.category}-${index}`}
                          className={movement.category === 'UNRECORDED_ADJUSTMENT' ? 'bg-red-50' : ''}
                        >
                          <td className={`${tdClass} whitespace-nowrap`}>{formatInstantDateTime(movement.at)}</td>
                          <td className={tdClass}>{WALLET_CATEGORY_LABELS[movement.category] ?? movement.category}</td>
                          <td className={`${tdClass} font-mono`}>{movement.orderCode ?? '—'}</td>
                          <td className={`${tdClass} max-w-[360px] break-words text-slate-muted`}>{movement.description ?? '—'}</td>
                          <td className={tdNum}>{movement.availableDelta ? formatSignedMoney(movement.availableDelta) : '—'}</td>
                          <td className={tdNum}>{movement.heldDelta ? formatSignedMoney(movement.heldDelta) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* ── Ghi chú ── */}
            <section className="space-y-1 border-t border-border-strong pt-3 text-[11px] text-slate-muted">
              <p>{DATE_BASIS_NOTE}</p>
              <p>{NOT_VAT_INVOICE_NOTE}</p>
              <p>Bảng kê do hệ thống Vector lập tự động từ sổ đơn hàng và sổ ví; số tiền tính bằng đồng Việt Nam (VND).</p>
            </section>
          </article>
        ) : null}
      </div>
    </div>
  );
}
