'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, ExternalLink, FileSpreadsheet, Loader2, ReceiptText } from 'lucide-react';
import { authFetch } from '../../lib/authFetch';
import { useGetMeQuery } from '../../features/auth/api/authApi';
import {
  BusinessStatement,
  buildStatementCsv,
  buildStatementXlsx,
  downloadStatementFile,
  formatIsoDay,
  formatMoney,
  StatementParty,
  statementFileName,
} from '../../lib/business-statement';
import { tr } from '@/i18n/runtime';

export interface AssistantReportRef {
  kind: 'STATEMENT';
  fromDate: string;
  toDate: string;
}

/**
 * Thẻ báo cáo tài chính trong khung trợ lý. Tự tải bảng kê đối soát cùng kỳ
 * qua đúng API của trang /dashboard/statements và xuất file bằng cùng hàm, nên
 * số trên thẻ và trong file khớp 100% với trang bảng kê.
 */
export function AssistantReportCard({ report }: { report: AssistantReportRef }) {
  const [statement, setStatement] = React.useState<BusinessStatement | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [exporting, setExporting] = React.useState(false);
  const { data: profile } = useGetMeQuery();

  const party: StatementParty | null = React.useMemo(() => {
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

  React.useEffect(() => {
    let current = true;
    const params = new URLSearchParams({ fromDate: report.fromDate, toDate: report.toDate });
    authFetch(`/api/v1/orders/statements/me?${params.toString()}`)
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.message || tr('assistant.report.failed'));
        if (current) setStatement(payload?.data ?? null);
      })
      .catch((failure: Error) => {
        if (current) setError(failure.message);
      });
    return () => {
      current = false;
    };
  }, [report.fromDate, report.toDate]);

  const exportXlsx = async () => {
    if (!statement) return;
    setExporting(true);
    try {
      downloadStatementFile(await buildStatementXlsx(statement, party), statementFileName(statement, 'xlsx'));
    } catch {
      setError(tr('assistant.report.excelFailed'));
    } finally {
      setExporting(false);
    }
  };

  const exportCsv = () => {
    if (!statement) return;
    const blob = new Blob([buildStatementCsv(statement, party)], { type: 'text/csv;charset=utf-8' });
    downloadStatementFile(blob, statementFileName(statement, 'csv'));
  };

  const totals = statement?.orderTotals;
  const wallet = statement?.wallet;
  const codPending = totals ? Math.max(0, totals.codCollected - totals.codCredited) : 0;

  return (
    <div className="mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
        <ReceiptText size={16} className="text-indigo-600" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {tr('assistant.report.title', { from: formatIsoDay(report.fromDate), to: formatIsoDay(report.toDate) })}
        </p>
        {statement && !statement.periodClosed && (
          <span className="whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-slate-200 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400">
            {tr('assistant.report.open')}
          </span>
        )}
      </div>

      <div className="space-y-3 px-3.5 py-3 text-sm">
        {error ? (
          <p className="rounded-xl bg-white px-3 py-2 text-xs text-red-700 dark:bg-slate-900 dark:text-red-300 border border-slate-200 dark:border-slate-700">{error}</p>
        ) : !statement || !totals ? (
          <p className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 size={13} className="animate-spin" /> {tr('assistant.report.building')}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4">
              <Stat label={tr('assistant.report.closedOrders')} value={String(totals.orders)} hint={tr('assistant.report.ordersHint', { delivered: totals.delivered, returned: totals.returned, canceled: totals.canceled })} />
              <Stat label={tr('assistant.report.netFreight')} value={formatMoney(totals.shippingFee)} hint={tr('assistant.report.discountHint', { amount: formatMoney(totals.tierDiscount + totals.voucherDiscount) })} />
              <Stat label={tr('assistant.report.walletCharged')} value={formatMoney(totals.walletCharged)} hint={tr('assistant.report.refundHint', { amount: formatMoney(totals.prepaidRefunded) })} />
              <Stat
                label={tr('assistant.report.codToWallet')}
                value={formatMoney(totals.codCredited)}
                hint={codPending > 0 ? tr('assistant.report.codPending', { amount: formatMoney(codPending) }) : tr('assistant.report.codCollected', { amount: formatMoney(totals.codCollected) })}
              />
            </div>
            {wallet?.walletFound && (
              <p className="text-xs text-slate-500">
                {tr('assistant.report.balance', { opening: formatMoney(wallet.opening.total), closing: formatMoney(wallet.closing.total) })}
                {statement.inProgress.orders > 0 &&
                  tr('assistant.report.inProgress', { orders: statement.inProgress.orders, held: formatMoney(statement.inProgress.prepaidAmount) })}
              </p>
            )}
            {(totals.flaggedOrders > 0 || (wallet?.walletFound && !wallet.balanced)) && (
              <p className="flex items-start gap-1.5 rounded-xl bg-white px-3 py-2 text-xs text-amber-800 dark:bg-slate-900 dark:text-amber-200 border border-slate-200 dark:border-slate-700">
                <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" />
                {totals.flaggedOrders > 0
                  ? tr('assistant.report.flagged', { count: totals.flaggedOrders })
                  : tr('assistant.report.mismatch')}
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/30">
        <button
          type="button"
          onClick={() => void exportXlsx()}
          disabled={!statement || exporting}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
        >
          {exporting ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />} {tr('assistant.report.downloadExcel')}
        </button>
        <button
          type="button"
          onClick={exportCsv}
          disabled={!statement}
          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          CSV
        </button>
        <div className="flex-1" />
        <Link
          href={`/dashboard/statements?from=${report.fromDate}&to=${report.toDate}`}
          className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
        >
          {tr('assistant.report.openPage')} <ExternalLink size={12} />
        </Link>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}
