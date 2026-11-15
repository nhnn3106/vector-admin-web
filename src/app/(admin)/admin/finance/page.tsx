'use client';

import { PageHeader } from '../../../../components/layout/PageLayout';
import React, { useState, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Wallet,
  CurrencyDollar,
  MagnifyingGlass,
  X,
  Lightning,
  CheckCircle,
  ArrowDown,
  ArrowUp,
  CaretRight,
  Truck,
  Percent,
  Receipt,
} from '@phosphor-icons/react';
import { useGetDriversQuery } from '@/store/api/fleetApi';
import { useGetWalletByUserIdQuery, useGetTransactionsByUserIdQuery } from '@/store/api/paymentApi';
import { PaymentTransaction } from '@/types/payment';

// ── Helpers ───────────────────────────────────────────────────────────────

function fmtVnd(amount: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Đủ toàn bộ TransactionType phía payment-service (xem
 * fit.iuh.se.paymentservice.entity.TransactionType) — trước đây chỉ có 5/17
 * loại, các bút toán ký quỹ/waterfall (chiếm phần lớn lịch sử ví tài xế) rơi
 * về hiển thị tên kỹ thuật thô như "DRIVER_ESCROW_HOLD". `sign` khớp với
 * CREDIT_TYPES bên payment-service (PaymentTransactionNotifyListener) để
 * không hiển thị sai chiều tiền.
 */
const TX_CONFIG: Record<
  string,
  { label: string; icon: React.ReactNode; color: string; bg: string; sign: '+' | '-' }
> = {
  DEPOSIT: {
    label: tr('adminFinance.tx.topUp'),
    icon: <ArrowDown size={14} />,
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '+',
  },
  COLLATERAL_DEPOSIT: {
    label: tr('adminFinance.tx.collateralTopUp'),
    icon: <ArrowDown size={14} />,
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '+',
  },
  WITHDRAWAL: {
    label: tr('adminFinance.tx.withdraw'),
    icon: <ArrowUp size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '-',
  },
  PAYMENT: {
    label: tr('adminFinance.tx.holdShipping'),
    icon: <ArrowUp size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '-',
  },
  REFUND: {
    label: tr('adminFinance.tx.refundShipping'),
    icon: <ArrowDown size={14} />,
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '+',
  },
  // Ứng T0 đã tắt (2026-10-10); giữ nhãn để đọc được bút toán cũ nếu có.
  ADVANCE_T0_DISBURSEMENT: {
    label: tr('adminFinance.tx.advance'),
    icon: <Lightning size={14} />,
    color: 'text-violet-700 dark:text-violet-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '+',
  },
  GROSS_EARNING: {
    label: tr('adminFinance.tx.tripGross'),
    icon: <Truck size={14} />,
    color: 'text-slate-700 dark:text-slate-300',
    bg: 'bg-slate-100 dark:bg-slate-800/60',
    sign: '+',
  },
  PLATFORM_FEE_DEDUCTION: {
    label: tr('adminFinance.tx.platformFee'),
    icon: <Percent size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '-',
  },
  MARGIN_LOAN_DISBURSEMENT: {
    label: tr('adminFinance.tx.loanDisburse'),
    icon: <ArrowDown size={14} />,
    color: 'text-violet-700 dark:text-violet-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '+',
  },
  MARGIN_LOAN_REPAYMENT: {
    label: tr('adminFinance.tx.loanRepay'),
    icon: <Percent size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '-',
  },
  NET_PAYOUT: {
    label: tr('adminFinance.tx.tripNet'),
    icon: <CheckCircle size={14} />,
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '+',
  },
  DRIVER_ESCROW_HOLD: {
    label: tr('adminFinance.tx.holdGoods'),
    icon: <ArrowUp size={14} />,
    color: 'text-amber-700 dark:text-amber-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '-',
  },
  DRIVER_ESCROW_REFUND: {
    label: tr('adminFinance.tx.refundGoods'),
    icon: <ArrowDown size={14} />,
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '+',
  },
  DRIVER_ESCROW_REMITTED: {
    label: tr('adminFinance.tx.depositToBusiness'),
    icon: <ArrowUp size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '-',
  },
  COD_REMITTANCE_TO_BUSINESS: {
    label: tr('adminFinance.tx.goodsToBusiness'),
    icon: <ArrowUp size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '-',
  },
  SHIPPING_FEE_PAYOUT: {
    label: tr('adminFinance.tx.shippingIncome'),
    icon: <Truck size={14} />,
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700',
    sign: '+',
  },
};

// ── Sub-components ────────────────────────────────────────────────────────

function StatCard({
  title,
  value,
  sub,
  icon,
  accentClass,
}: {
  title: string;
  value: string;
  sub?: React.ReactNode;
  icon: React.ReactNode;
  accentClass: string;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm overflow-hidden relative group">
      <div
        className={`absolute -right-4 -bottom-4 w-20 h-20 rounded-full opacity-10 group-hover:scale-150 transition-transform duration-500 ${accentClass}`}
      />
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
        {title}
      </p>
      <div className="flex items-end justify-between mt-2">
        <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 leading-tight">
          {value}
        </h3>
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center bg-opacity-20 ${accentClass}`}
        >
          {icon}
        </div>
      </div>
      {sub && (
        typeof sub === 'string' ? <p className="text-xs text-slate-400 mt-1">{sub}</p> : sub
      )}
    </div>
  );
}

function TxRow({ tx }: { tx: PaymentTransaction }) {
  const cfg = TX_CONFIG[tx.transactionType] ?? {
    label: tx.transactionType,
    icon: <Receipt size={14} />,
    color: 'text-slate-500',
    bg: 'bg-slate-100',
    sign: '+' as const,
  };
  return (
    <div className="flex items-center gap-3 py-2.5 px-1 border-b border-slate-100 dark:border-slate-800/60 last:border-none hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors rounded-lg">
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${cfg.bg} ${cfg.color}`}>
        {cfg.icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{cfg.label}</p>
        <p className="text-xs text-slate-400 truncate">{tx.description || tx.referenceCode || '—'}</p>
      </div>
      <div className="text-right flex-shrink-0">
        <p
          className={`text-xs font-bold ${
            cfg.sign === '+' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'
          }`}
        >
          {cfg.sign}
          {fmtVnd(tx.amount)}
        </p>
        <p className="text-xs text-slate-400">{fmtDate(tx.createdAt)}</p>
      </div>
      <span
        className={`ml-1 px-1.5 py-0.5 rounded text-[11px] font-bold flex-shrink-0 ${
          tx.status === 'SUCCESS'
            ? 'bg-white text-emerald-700 dark:bg-slate-900 dark:text-emerald-400 border border-slate-200 dark:border-slate-700'
            : tx.status === 'FAILED'
            ? 'bg-white text-red-700 dark:bg-slate-900 dark:text-red-400 border border-slate-200 dark:border-slate-700'
            : 'bg-white text-amber-700 dark:bg-slate-900 dark:text-amber-400 border border-slate-200 dark:border-slate-700'
        }`}
      >
        {tx.status}
      </span>
    </div>
  );
}

import { Suspense } from 'react';
import { tr } from '@/i18n/runtime';

// ── Main Page ─────────────────────────────────────────────────────────────

function FinanceContent() {
  const searchParams = useSearchParams();
  const initialDriverId = searchParams.get('driverId');

  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(initialDriverId);
  const [searchQuery, setSearchQuery] = useState('');

  // ── Data fetching ─────────────────────────────────────────────────────
  const { data: drivers = [] } = useGetDriversQuery();

  // payment-service khai báo userId là String để dùng chung cho cả UUID của IAM
  // lẫn id số của dữ liệu seed, nên dùng thẳng id tài xế, không parse sang number.
  const walletUserId = selectedDriverId;

  const { data: wallet, isFetching: walletLoading } = useGetWalletByUserIdQuery(walletUserId!, {
    skip: !walletUserId,
  });
  const { data: transactions = [], isFetching: txLoading } = useGetTransactionsByUserIdQuery(walletUserId!, {
    skip: !walletUserId,
  });

  // ── Derived ───────────────────────────────────────────────────────────
  const filteredDrivers = useMemo(
    () =>
      drivers.filter(
        (d) =>
          d.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
          d.licenseNumber?.toLowerCase().includes(searchQuery.toLowerCase()),
      ),
    [drivers, searchQuery],
  );

  const selectedDriver = drivers.find((d) => d.id === selectedDriverId);

  // ─────────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5 h-[calc(100vh-6rem)]">

      <PageHeader
        variant="admin"
        title={tr('adminFinance.title')}
        description={tr('adminFinance.description')}
        className="mb-0 flex-shrink-0"
      />

      {/* ── Main Layout ───────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* ── Left: Driver List ──────────────────────────────────────── */}
        <div className="lg:col-span-4 flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800/80 flex-shrink-0 bg-slate-50/60 dark:bg-slate-900/60">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">{tr('adminFinance.chooseDriver')}</p>
            <div className="relative">
              <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder={tr('adminFinance.search')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-8 py-1.5 bg-white dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500/40 text-slate-700 dark:text-slate-200 placeholder:text-slate-400 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar p-2 space-y-1.5">
            {filteredDrivers.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                <Truck size={36} className="mx-auto mb-2 opacity-30" />
                <p>{tr('adminFinance.noDrivers')}</p>
              </div>
            ) : (
              filteredDrivers.map((driver) => {
                const isSelected = driver.id === selectedDriverId;
                const isAvail = driver.status === 'AVAILABLE';
                return (
                  <div
                    key={driver.id}
                    onClick={() => setSelectedDriverId(driver.id)}
                    className={`p-3 rounded-xl border transition cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-400/80 ring-1 ring-blue-400/30 shadow-sm'
                        : 'bg-white dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60 hover:border-blue-300 dark:hover:border-blue-700/60'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-black text-slate-500 dark:text-slate-300 flex-shrink-0">
                      <Truck size={18} weight="duotone" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {driver.fullName || tr('enums.role.DRIVER')} - {driver.phoneNumber || tr('adminFinance.noPhone')}
                      </p>
                      <p className="text-xs text-slate-400 truncate font-mono mt-0.5">
                        ID: {driver.id} · {driver.licenseNumber || tr('adminFinance.noLicense')}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                          isAvail
                            ? 'bg-white text-emerald-700 dark:bg-slate-900 dark:text-emerald-400 border border-slate-200 dark:border-slate-700'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {driver.status}
                      </span>
                      {isSelected && <CaretRight size={12} className="text-blue-500" />}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* ── Right: Wallet Details ──────────────────────────────────── */}
        <div className="lg:col-span-8 flex flex-col h-full gap-4 min-h-0">
          {!selectedDriverId ? (
            <div className="flex-1 flex flex-col items-center justify-center bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm text-slate-400 gap-3">
              <Wallet size={52} className="opacity-20" />
              <div className="text-center">
                <p className="text-sm font-semibold">{tr('adminFinance.pickOne')}</p>
                <p className="text-xs mt-1 text-slate-300 dark:text-slate-600">
                  {tr('adminFinance.pickOneHint')}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Wallet Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 flex-shrink-0">
                <StatCard
                  title={tr('adminFinance.balance')}
                  value={walletLoading ? '...' : fmtVnd((wallet?.balance ?? 0) + (wallet?.holdBalance ?? 0))}
                  sub={
                    <div className="flex flex-col gap-0.5 mt-1">
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">{tr('adminFinance.available', { amount: fmtVnd(wallet?.balance ?? 0) })}</span>
                      <span className="text-amber-600 dark:text-amber-400 font-medium" title={tr('adminFinance.frozenHint')}>{tr('adminFinance.frozen', { amount: fmtVnd(wallet?.holdBalance ?? 0) })}</span>
                    </div>
                  }
                  icon={<CurrencyDollar size={20} weight="duotone" className="text-emerald-600 dark:text-emerald-400" />}
                  accentClass="bg-emerald-500"
                />
              </div>

              {/* Driver info strip */}
              <div className="flex items-center gap-3 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl shadow-sm flex-shrink-0">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white flex-shrink-0">
                  <Truck size={16} weight="duotone" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {selectedDriver?.fullName || tr('enums.role.DRIVER')} - {selectedDriver?.phoneNumber || tr('adminFinance.noPhone')}
                  </p>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">
                    ID: {selectedDriverId} · GPLX: {selectedDriver?.licenseNumber || '—'} · {tr('adminFinance.status', { status: selectedDriver?.status ?? '' })}
                  </p>
                </div>
              </div>

              {/* Lịch sử giao dịch */}
              <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col overflow-hidden">
                <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800/80 px-4 py-2.5 flex-shrink-0 bg-slate-50/60 dark:bg-slate-900/60 text-xs font-semibold text-blue-600 dark:text-blue-400">
                  <Receipt size={13} weight="bold" />
                  {tr('adminFinance.history')}
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 border border-slate-200 dark:border-slate-700">
                    {transactions.length}
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto no-scrollbar p-3">
                  {txLoading ? (
                    <div className="py-10 text-center text-slate-400 text-xs">{tr('adminFinance.historyLoading')}</div>
                  ) : transactions.length === 0 ? (
                    <div className="py-14 text-center text-slate-400">
                      <Receipt size={36} className="mx-auto mb-2 opacity-30" />
                      <p className="text-xs">{tr('adminFinance.historyEmpty')}</p>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {transactions.map((tx) => (
                        <TxRow key={tx.id} tx={tx} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function FinancePage() {
  return (
    <Suspense fallback={<div className="flex h-[calc(100vh-6rem)] items-center justify-center text-slate-400">{tr('common.state.loading')}</div>}>
      <FinanceContent />
    </Suspense>
  );
}
