'use client';

import { PageLayout } from '../../../components/layout/PageLayout';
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
import { tr } from '@/i18n/runtime';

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
      <p className="text-xs font-semibold text-slate-muted">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums text-slate-heading">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-muted">{hint}</p>}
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
        if (!response.ok) throw new Error(result?.message || tr('statement.loadFailed'));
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
    toast.success(tr('statement.csvExported'));
  };

  const exportXlsx = async () => {
    if (!statement) return;
    setIsExporting(true);
    try {
      const blob = await buildStatementXlsx(statement, party);
      downloadStatementFile(blob, statementFileName(statement, 'xlsx'));
      toast.success(tr('statement.xlsxExported'));
    } catch {
      toast.error(tr('statement.xlsxFailed'));
    } finally {
      setIsExporting(false);
    }
  };

  const wallet = statement?.wallet;
  const totals = statement?.orderTotals;

  return (
    <PageLayout
      variant="business"
      title={tr('statement.title')}
      description={tr('statement.description')}
      headerClassName="print:hidden"
      contentClassName="space-y-6"
      actions={
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex rounded-xl border border-border-strong bg-white p-1 text-sm">
            {([['month', tr('statement.byMonth')], ['range', tr('statement.byRange')]] as const).map(([key, label]) => (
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
              aria-label={tr('statement.monthAria')}
              className="rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-heading focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          ) : (
            <>
              <input
                type="date"
                value={rangeFrom}
                max={rangeTo}
                onChange={(event) => setRangeFrom(event.target.value)}
                aria-label={tr('statement.fromDate')}
                className="rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-heading focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <span className="pb-2 text-slate-muted">–</span>
              <input
                type="date"
                value={rangeTo}
                min={rangeFrom}
                onChange={(event) => setRangeTo(event.target.value)}
                aria-label={tr('statement.toDate')}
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
            <FileSpreadsheet className="h-4 w-4" /> {tr('statement.exportXlsx')}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!statement || isLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-white px-3 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> {tr('statement.exportCsv')}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!statement || isLoading}
            title={tr('statement.printHint')}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" /> {tr('statement.print')}
          </button>
        </div>
      }
    >
      <style>{PRINT_CSS}</style>

        {invalidRange && (
          <p className="rounded-xl bg-white px-4 py-3 text-sm text-amber-800 print:hidden border border-slate-200">
            {tr('statement.invalidRange')}
          </p>
        )}

        {error && !isLoading && (
          <div className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm text-red-700 print:hidden border border-slate-200" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="inline-flex items-center gap-1.5 font-semibold hover:underline"
            >
              <RefreshCw className="h-4 w-4" /> {tr('statement.retry')}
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
                <p className="text-xs font-semibold text-blue-700">Vector Logistics</p>
                <h2 className="mt-1 text-xl font-bold text-slate-heading">{tr('statement.heading')}</h2>
                <p className="text-slate-muted">{tr('statement.numberLabel')} <span className="font-mono font-semibold text-slate-heading">{statement.statementNumber}</span></p>
                <p className="mt-2 max-w-xl rounded-lg bg-white px-3 py-2 text-xs text-amber-800 border border-slate-200">{NOT_VAT_INVOICE_NOTE}</p>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm md:min-w-[360px]">
                <dt className="text-slate-muted">{tr('statement.business')}</dt>
                <dd className="font-semibold text-slate-heading">{party?.companyLegalName || '—'}</dd>
                <dt className="text-slate-muted">{tr('statement.taxCode')}</dt>
                <dd className="text-slate-heading">{party?.taxCode || '—'}</dd>
                <dt className="text-slate-muted">{tr('statement.address')}</dt>
                <dd className="text-slate-heading">{party?.streetAddress || '—'}</dd>
                <dt className="text-slate-muted">{tr('statement.contact')}</dt>
                <dd className="text-slate-heading">{[party?.email, party?.phoneNumber].filter(Boolean).join(' · ') || '—'}</dd>
                <dt className="text-slate-muted">{tr('statement.period')}</dt>
                <dd className="font-semibold text-slate-heading">
                  {formatIsoDay(statement.fromDate)} – {formatIsoDay(statement.toDate)}
                </dd>
                <dt className="text-slate-muted">{tr('statement.generatedAt')}</dt>
                <dd className="text-slate-heading">{formatInstantDateTime(statement.generatedAt)}</dd>
              </dl>
            </section>

            {!statement.periodClosed && (
              <p className="rounded-lg bg-white px-3 py-2 text-xs text-blue-800 border border-slate-200">
                {tr('statement.periodOpen')}
              </p>
            )}

            {/* ── Tổng hợp ── */}
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
              <SummaryTile
                label={tr('statement.tile.finalized')}
                value={String(totals.orders)}
                hint={tr('statement.tile.finalizedHint', { delivered: totals.delivered + totals.partiallyDelivered, returned: totals.returned, canceled: totals.canceled })}
              />
              <SummaryTile
                label={tr('statement.h.feeAfterDiscount')}
                value={formatMoney(totals.shippingFee)}
                hint={tr('statement.tile.discountHint', { amount: formatMoney(totals.tierDiscount + totals.voucherDiscount) })}
              />
              <SummaryTile
                label={tr('statement.tile.walletCharged')}
                value={formatMoney(totals.walletCharged)}
                hint={tr('statement.tile.walletChargedHint', { amount: formatMoney(totals.returnFee) })}
              />
              <SummaryTile
                label={tr('statement.tile.recipientPaid')}
                value={formatMoney(totals.recipientPaidShippingFee)}
                hint={tr('statement.tile.recipientPaidHint')}
              />
              <SummaryTile
                label={tr('statement.h.codCredited')}
                value={formatMoney(totals.codCredited)}
                hint={tr('statement.tile.codHint', { amount: formatMoney(totals.codCollected) })}
              />
              <SummaryTile
                label={tr('statement.summary.closing')}
                value={formatMoney(wallet.walletClosing.total)}
                hint={tr('statement.tile.openingHint', { amount: formatMoney(wallet.opening.total) })}
              />
            </section>

            {/* ── I. Đơn hàng ── */}
            <section className="space-y-2">
              <h3 className="text-base font-bold text-slate-heading">{tr('statement.sectionOrders')}</h3>
              {statement.orders.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-slate-muted">
                  {tr('statement.noOrders')}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border-strong print:overflow-visible">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-muted">
                      <tr>
                        <th className={thClass}>#</th>
                        <th className={thClass}>{tr('statement.col.orderCode')}</th>
                        <th className={thClass}>{tr('statement.col.finalizedAt')}</th>
                        <th className={thClass}>{tr('statement.col.route')}</th>
                        <th className={thClass}>{tr('statement.col.serviceStatus')}</th>
                        <th className={thClass}>{tr('statement.col.payment')}</th>
                        <th className={thNum}>{tr('statement.col.listPrice')}</th>
                        <th className={thNum}>{tr('statement.col.discount')}</th>
                        <th className={thNum}>{tr('statement.col.fee')}</th>
                        <th className={thNum}>{tr('statement.col.returnFee')}</th>
                        <th className={thNum}>{tr('statement.col.walletCharged')}</th>
                        <th className={thNum}>{tr('statement.col.codCollected')}</th>
                        <th className={thNum}>{tr('statement.col.codCredited')}</th>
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
                                <p className="mt-0.5 flex items-start gap-1 text-xs text-amber-700">
                                  <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                                  {line.flags.map((flag) => ORDER_FLAG_LABELS[flag] ?? flag).join('; ')}
                                </p>
                              )}
                            </td>
                            <td className={`${tdClass} whitespace-nowrap`}>{formatInstantDate(line.finalizedAt)}</td>
                            <td className={tdClass}>{routeLabel(line)}</td>
                            <td className={tdClass}>
                              <p>{SERVICE_TYPE_LABELS[line.serviceType ?? ''] ?? line.serviceType ?? '—'}</p>
                              <p className="text-xs text-slate-muted">{ORDER_STATUS_LABELS[line.status] ?? line.status}</p>
                            </td>
                            <td className={tdClass}>
                              <p>{PAYMENT_METHOD_LABELS[line.paymentMethod ?? ''] ?? line.paymentMethod ?? '—'}</p>
                              <p className="text-xs text-slate-muted">{tr('statement.feeLabel')} {FEE_PAYER_LABELS[line.shippingFeePayer]}</p>
                            </td>
                            <td className={tdNum}>
                              <p>{formatMoney(line.listPrice)}</p>
                              {line.baseFare != null && (
                                <p className="text-xs text-slate-muted">
                                  {formatMoney(line.baseFare)}{surcharges ? ` + ${tr('statement.surcharge', { amount: formatMoney(surcharges) })}` : ''}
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
                                <p className="text-xs text-emerald-700">{tr('statement.refunded', { amount: formatMoney(line.prepaidRefunded) })}</p>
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
                        <td className={tdClass} colSpan={6}>{tr('statement.totalRow', { count: totals.orders })}</td>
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
              <p className="text-xs text-slate-muted">
                {tr('statement.priceNote', {
                  peak: formatMoney(totals.peakSurcharge),
                  rain: formatMoney(totals.rainSurcharge),
                  demand: formatMoney(totals.demandSurcharge),
                })}
              </p>
              {statement.inProgress.orders > 0 && (
                <p className="text-xs text-slate-muted">
                  {tr('statement.inProgressNote', {
                    count: statement.inProgress.orders,
                    amount: formatMoney(statement.inProgress.prepaidAmount),
                  })}
                </p>
              )}
            </section>

            {/* ── II. Đối soát ví ── */}
            <section className="space-y-2 break-inside-avoid">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-heading">{tr('statement.sectionWallet')}</h3>
                {wallet.balanced ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-700 border border-slate-200">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {tr('statement.balancedBadge')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-red-700 border border-slate-200">
                    <AlertTriangle className="h-3.5 w-3.5" /> {tr('statement.mismatch')}
                  </span>
                )}
              </div>
              {!wallet.balanced && (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-red-800" role="alert">
                  <p className="font-semibold">{tr('statement.mismatchTitle')}</p>
                  {wallet.difference.total !== 0 && (
                    <p>
                      {tr('statement.differenceNote', {
                        total: formatSignedMoney(wallet.difference.total),
                        available: formatSignedMoney(wallet.difference.available),
                        held: formatSignedMoney(wallet.difference.held),
                      })}
                    </p>
                  )}
                  {wallet.unrecordedAdjustments !== 0 && (
                    <p>
                      {tr('statement.unrecordedNote', { amount: formatSignedMoney(wallet.unrecordedAdjustments) })}
                    </p>
                  )}
                  <p>{tr('statement.contactVector')}</p>
                </div>
              )}
              {!wallet.walletFound && (
                <p className="text-xs text-slate-muted">{tr('statement.noWallet')}</p>
              )}
              <div className="overflow-x-auto rounded-xl border border-border-strong">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-[11px] text-slate-muted">
                    <tr>
                      <th className={thClass}>{tr('statement.col.item')}</th>
                      <th className={thNum}>{tr('statement.col.txCount')}</th>
                      <th className={thNum}>{tr('statement.col.available')}</th>
                      <th className={thNum}>{tr('statement.col.held')}</th>
                      <th className={thNum}>{tr('statement.col.total')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-strong/70">
                    <BalanceRow label={tr('statement.openingOn', { date: formatIsoDay(statement.fromDate) })} balances={wallet.opening} strong />
                    {visibleWalletCategories(wallet.categories).map((line) => (
                      <tr key={line.category} className={line.category === 'UNRECORDED_ADJUSTMENT' ? 'bg-red-50' : ''}>
                        <td className={tdClass}>{WALLET_CATEGORY_LABELS[line.category] ?? line.category}</td>
                        <td className={tdNum}>{line.count}</td>
                        <td className={tdNum}>{formatSignedMoney(line.availableDelta)}</td>
                        <td className={tdNum}>{formatSignedMoney(line.heldDelta)}</td>
                        <td className={tdNum}>{formatSignedMoney(line.totalDelta)}</td>
                      </tr>
                    ))}
                    <BalanceRow label={tr('statement.closingComputed')} balances={wallet.closing} strong />
                    <BalanceRow
                      label={statement.periodClosed ? tr('statement.walletClosingOn', { date: formatIsoDay(statement.toDate) }) : tr('statement.walletNow')}
                      balances={wallet.walletClosing}
                      strong
                    />
                    {!wallet.balanced && <BalanceRow label={tr('statement.difference')} balances={wallet.difference} />}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-muted">
                {tr('statement.heldNote')}
              </p>

              {statement.crossCheck.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-border-strong">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-muted">
                      <tr>
                        <th className={thClass}>{tr('statement.col.crossCheck')}</th>
                        <th className={thNum}>{tr('statement.col.fromOrders')}</th>
                        <th className={thNum}>{tr('statement.col.fromWallet')}</th>
                        <th className={thNum}>{tr('statement.difference')}</th>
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
                  <p className="border-t border-border-strong px-3 py-2 text-xs text-slate-muted">
                    {tr('statement.crossCheckNote')}
                  </p>
                </div>
              )}
            </section>

            {/* ── III. Giao dịch ví ── */}
            <section className="space-y-2">
              <h3 className="text-base font-bold text-slate-heading">{tr('statement.sectionMovements')}</h3>
              {wallet.movements.length === 0 ? (
                <p className="text-xs text-slate-muted">{tr('statement.noMovements')}</p>
              ) : (
                <div className="max-h-[480px] overflow-auto rounded-xl border border-border-strong print:max-h-none print:overflow-visible">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-muted">
                      <tr>
                        <th className={thClass}>{tr('statement.col.time')}</th>
                        <th className={thClass}>{tr('statement.col.item')}</th>
                        <th className={thClass}>{tr('statement.col.order')}</th>
                        <th className={thClass}>{tr('statement.col.description')}</th>
                        <th className={thNum}>{tr('statement.col.available')}</th>
                        <th className={thNum}>{tr('statement.col.held')}</th>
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
              <p>{tr('statement.footer')}</p>
            </section>
          </article>
        ) : null}
    </PageLayout>
  );
}
