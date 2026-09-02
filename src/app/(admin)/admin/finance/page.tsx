'use client';

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { useSearchParams } from 'next/navigation';
import {
  Wallet,
  CurrencyDollar,
  MagnifyingGlass,
  X,
  Lightning,
  CheckCircle,
  WarningCircle,
  ArrowDown,
  ArrowUp,
  Package,
  QrCode,
  CaretRight,
  Truck,
  Percent,
  CalendarBlank,
  Info,
  Receipt,
} from '@phosphor-icons/react';
import { useGetDriversQuery } from '@/store/api/fleetApi';
import {
  useGetWalletByUserIdQuery,
  useGetAdvanceHistoryByDriverIdQuery,
  useGetTransactionsByUserIdQuery,
  useGetCodSettlementQrQuery,
  useRequestAdvanceT0Mutation,
} from '@/store/api/paymentApi';
import { useGetManifestsQuery } from '@/store/api/dispatchApi';
import { DriverAdvanceT0, PaymentTransaction } from '@/types/payment';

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
    label: 'Nạp tiền',
    icon: <ArrowDown size={14} />,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-100 dark:bg-emerald-900/30',
    sign: '+',
  },
  COLLATERAL_DEPOSIT: {
    label: 'Nạp ký quỹ',
    icon: <ArrowDown size={14} />,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-100 dark:bg-emerald-900/30',
    sign: '+',
  },
  WITHDRAWAL: {
    label: 'Rút tiền',
    icon: <ArrowUp size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-red-100 dark:bg-red-900/30',
    sign: '-',
  },
  PAYMENT: {
    label: 'Giữ tiền phí ship',
    icon: <ArrowUp size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-red-100 dark:bg-red-900/30',
    sign: '-',
  },
  REFUND: {
    label: 'Hoàn tiền phí ship',
    icon: <ArrowDown size={14} />,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-100 dark:bg-emerald-900/30',
    sign: '+',
  },
  COD_COLLECTED: {
    label: 'Thu COD',
    icon: <Package size={14} />,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-100 dark:bg-amber-900/30',
    sign: '+',
  },
  COD_SETTLEMENT: {
    label: 'Quyết toán COD',
    icon: <CheckCircle size={14} />,
    color: 'text-blue-600 dark:text-blue-400',
    bg: 'bg-blue-100 dark:bg-blue-900/30',
    sign: '-',
  },
  ADVANCE_T0_DISBURSEMENT: {
    label: 'Ứng tiền cước T+0',
    icon: <Lightning size={14} />,
    color: 'text-violet-600 dark:text-violet-400',
    bg: 'bg-violet-100 dark:bg-violet-900/30',
    sign: '+',
  },
  GROSS_EARNING: {
    label: 'Cước gộp chuyến',
    icon: <Truck size={14} />,
    color: 'text-slate-600 dark:text-slate-300',
    bg: 'bg-slate-100 dark:bg-slate-800/60',
    sign: '+',
  },
  PLATFORM_FEE_DEDUCTION: {
    label: 'Phí nền tảng',
    icon: <Percent size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-red-100 dark:bg-red-900/30',
    sign: '-',
  },
  OVERDUE_COD_DEDUCTION: {
    label: 'Trừ nợ COD',
    icon: <Percent size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-red-100 dark:bg-red-900/30',
    sign: '-',
  },
  MARGIN_LOAN_DISBURSEMENT: {
    label: 'Giải ngân vay ký quỹ',
    icon: <ArrowDown size={14} />,
    color: 'text-violet-600 dark:text-violet-400',
    bg: 'bg-violet-100 dark:bg-violet-900/30',
    sign: '+',
  },
  MARGIN_LOAN_REPAYMENT: {
    label: 'Trừ nợ vay ký quỹ',
    icon: <Percent size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-red-100 dark:bg-red-900/30',
    sign: '-',
  },
  NET_PAYOUT: {
    label: 'Thực nhận chuyến',
    icon: <CheckCircle size={14} />,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-100 dark:bg-emerald-900/30',
    sign: '+',
  },
  DRIVER_ESCROW_HOLD: {
    label: 'Giữ ký quỹ tiền hàng',
    icon: <ArrowUp size={14} />,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-100 dark:bg-amber-900/30',
    sign: '-',
  },
  DRIVER_ESCROW_REFUND: {
    label: 'Hoàn ký quỹ tiền hàng',
    icon: <ArrowDown size={14} />,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-100 dark:bg-emerald-900/30',
    sign: '+',
  },
  COD_REMITTANCE_TO_BUSINESS: {
    label: 'Chuyển tiền hàng cho doanh nghiệp',
    icon: <ArrowUp size={14} />,
    color: 'text-red-500 dark:text-red-400',
    bg: 'bg-red-100 dark:bg-red-900/30',
    sign: '-',
  },
  SHIPPING_FEE_PAYOUT: {
    label: 'Nhận phí vận chuyển',
    icon: <Truck size={14} />,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-100 dark:bg-emerald-900/30',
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
      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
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
        typeof sub === 'string' ? <p className="text-[10px] text-slate-400 mt-1">{sub}</p> : sub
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
        <p className="text-[10px] text-slate-400 truncate">{tx.description || tx.referenceCode || '—'}</p>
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
        <p className="text-[10px] text-slate-400">{fmtDate(tx.createdAt)}</p>
      </div>
      <span
        className={`ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold flex-shrink-0 ${
          tx.status === 'SUCCESS'
            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
            : tx.status === 'FAILED'
            ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400'
            : 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400'
        }`}
      >
        {tx.status}
      </span>
    </div>
  );
}

function AdvanceRow({ adv }: { adv: DriverAdvanceT0 }) {
  return (
    <div className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60 bg-white dark:bg-slate-800/40 text-xs space-y-2 hover:border-violet-300 dark:hover:border-violet-700 transition-all">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <Lightning size={14} weight="fill" />
          </span>
          <div>
            <p className="font-bold text-slate-800 dark:text-slate-200 font-mono text-[11px]">{adv.advanceCode}</p>
            <p className="text-[10px] text-slate-400">{adv.manifestCode}</p>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
          {adv.status}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/40 text-[11px]">
        <div>
          <p className="text-slate-400">Cước gộp</p>
          <p className="font-bold text-slate-700 dark:text-slate-300">{fmtVnd(adv.tripEarnings)}</p>
        </div>
        <div>
          <p className="text-slate-400">Phí ({(adv.feeRate * 100).toFixed(1)}%)</p>
          <p className="font-bold text-red-500">-{fmtVnd(adv.feeAmount)}</p>
        </div>
        <div>
          <p className="text-slate-400">Thực nhận</p>
          <p className="font-bold text-emerald-600 dark:text-emerald-400">{fmtVnd(adv.netDisbursed)}</p>
        </div>
      </div>
      <p className="text-[10px] text-slate-400 flex items-center gap-1">
        <CalendarBlank size={10} />
        {fmtDate(adv.disbursedAt)}
      </p>
    </div>
  );
}

import { Suspense } from 'react';

// ── Main Page ─────────────────────────────────────────────────────────────

function FinanceContent() {
  const searchParams = useSearchParams();
  const initialDriverId = searchParams.get('driverId');

  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(initialDriverId);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'transactions' | 'advances' | 'cod'>('transactions');
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [selectedManifestId, setSelectedManifestId] = useState('');
  const [tripEarnings, setTripEarnings] = useState('');

  // ── Data fetching ─────────────────────────────────────────────────────
  const { data: drivers = [] } = useGetDriversQuery();
  const { data: manifests = [] } = useGetManifestsQuery();
  const [requestAdvance, { isLoading: isAdvancing }] = useRequestAdvanceT0Mutation();

  // payment-service khai báo userId là String để dùng chung cho cả UUID của IAM
  // lẫn id số của dữ liệu seed, nên dùng thẳng id tài xế, không parse sang number.
  const walletUserId = selectedDriverId;

  const { data: wallet, isFetching: walletLoading } = useGetWalletByUserIdQuery(walletUserId!, {
    skip: !walletUserId,
  });
  const { data: transactions = [], isFetching: txLoading } = useGetTransactionsByUserIdQuery(walletUserId!, {
    skip: !walletUserId,
  });
  const { data: advances = [], isFetching: advLoading } = useGetAdvanceHistoryByDriverIdQuery(walletUserId!, {
    skip: !walletUserId,
  });
  const { data: codQr } = useGetCodSettlementQrQuery(walletUserId!, {
    skip: !walletUserId || activeTab !== 'cod',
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

  const totalAdvanced = useMemo(
    () => advances.reduce((sum, a) => sum + a.netDisbursed, 0),
    [advances],
  );
  const totalFeesPaid = useMemo(
    () => advances.reduce((sum, a) => sum + a.feeAmount, 0),
    [advances],
  );

  // Manifests not yet advanced
  const availableManifests = useMemo(
    () => manifests.filter((m) => !advances.some((a) => a.manifestId === m.id)),
    [manifests, advances],
  );

  // ── Handlers ──────────────────────────────────────────────────────────
  const handleAdvanceSubmit = async () => {
    if (!walletUserId || !selectedManifestId || !tripEarnings) {
      toast.error('Vui lòng điền đầy đủ thông tin ứng tiền.');
      return;
    }
    try {
      const manifest = manifests.find((m) => m.id === selectedManifestId);
      const res = await requestAdvance({
        driverId: walletUserId,
        manifestId: selectedManifestId,
        manifestCode: manifest?.manifestCode,
        tripEarnings: parseFloat(tripEarnings),
      }).unwrap();
      toast.success(`Ứng tiền thành công! Tài xế nhận ${fmtVnd(res.netDisbursed)}`);
      setIsAdvanceModalOpen(false);
      setSelectedManifestId('');
      setTripEarnings('');
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || 'Lỗi khi ứng tiền.');
    }
  };

  // ─────────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5 h-[calc(100vh-6rem)]">

      {/* ── Header ────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-md shadow-violet-500/30">
            <Wallet size={20} weight="bold" className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-800 dark:text-slate-100 leading-tight">
              Ví &amp; Thanh Toán Tài Xế
            </h1>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Quản lý số dư ví, ứng tiền cước T+0 và quyết toán COD
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/60">
            <Lightning size={12} weight="fill" className="text-amber-500" />
            Instant T+0
          </span>
        </div>
      </div>

      {/* ── Main Layout ───────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* ── Left: Driver List ──────────────────────────────────────── */}
        <div className="lg:col-span-4 flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800/80 flex-shrink-0 bg-slate-50/60 dark:bg-slate-900/60">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Chọn Tài Xế</p>
            <div className="relative">
              <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Tìm ID, số bằng lái..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-8 py-1.5 bg-white dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 rounded-lg text-xs outline-none focus:ring-2 focus:ring-violet-500/40 text-slate-700 dark:text-slate-200 placeholder:text-slate-400 transition-all"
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
                <p>Không tìm thấy tài xế nào.</p>
              </div>
            ) : (
              filteredDrivers.map((driver) => {
                const isSelected = driver.id === selectedDriverId;
                const isAvail = driver.status === 'AVAILABLE';
                return (
                  <div
                    key={driver.id}
                    onClick={() => {
                      setSelectedDriverId(driver.id);
                      setActiveTab('transactions');
                    }}
                    className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'bg-violet-50/70 dark:bg-violet-950/30 border-violet-400/80 ring-1 ring-violet-400/30 shadow-sm'
                        : 'bg-white dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60 hover:border-violet-300 dark:hover:border-violet-700/60'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-700 dark:to-slate-800 flex items-center justify-center font-black text-slate-500 dark:text-slate-300 flex-shrink-0">
                      <Truck size={18} weight="duotone" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {driver.fullName || 'Tài xế'} - {driver.phoneNumber || 'Không có SĐT'}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate font-mono mt-0.5">
                        ID: {driver.id} · {driver.licenseNumber || 'Chưa có GPLX'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          isAvail
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {driver.status}
                      </span>
                      {isSelected && <CaretRight size={12} className="text-violet-500" />}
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
                <p className="text-sm font-semibold">Chọn một tài xế</p>
                <p className="text-xs mt-1 text-slate-300 dark:text-slate-600">
                  để xem thông tin ví và lịch sử giao dịch
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Wallet Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 flex-shrink-0">
                <StatCard
                  title="Số Dư Ví"
                  value={walletLoading ? '...' : fmtVnd((wallet?.balance ?? 0) + (wallet?.holdBalance ?? 0))}
                  sub={
                    <div className="flex flex-col gap-0.5 mt-1">
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">Khả dụng: {fmtVnd(wallet?.balance ?? 0)}</span>
                      <span className="text-amber-600 dark:text-amber-400 font-medium" title="Tiền đang giữ cho các đơn hàng chưa hoàn thành">Đang đóng băng: {fmtVnd(wallet?.holdBalance ?? 0)}</span>
                    </div>
                  }
                  icon={<CurrencyDollar size={20} weight="duotone" className="text-emerald-600 dark:text-emerald-400" />}
                  accentClass="bg-emerald-500"
                />
                <StatCard
                  title="NỢ COD CẦN THU"
                  value={walletLoading ? '...' : fmtVnd(wallet?.codHoldingBalance ?? 0)}
                  sub={wallet?.isCodLocked ? '🔒 Đã khóa COD' : 'Chưa quyết toán'}
                  icon={<WarningCircle size={20} weight="duotone" className="text-red-600 dark:text-red-400" />}
                  accentClass="bg-red-500"
                />
                <StatCard
                  title="Đã Ứng T+0"
                  value={fmtVnd(totalAdvanced)}
                  sub={`${advances.length} lần ứng tiền`}
                  icon={<Lightning size={20} weight="duotone" className="text-violet-600 dark:text-violet-400" />}
                  accentClass="bg-violet-500"
                />
                <StatCard
                  title="Tổng Phí DV"
                  value={fmtVnd(totalFeesPaid)}
                  sub="Phí ứng tiền T+0 (1.5%)"
                  icon={<Percent size={20} weight="duotone" className="text-rose-600 dark:text-rose-400" />}
                  accentClass="bg-rose-500"
                />
              </div>

              {/* Driver info strip */}
              <div className="flex items-center gap-3 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl shadow-sm flex-shrink-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white flex-shrink-0">
                  <Truck size={16} weight="duotone" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {selectedDriver?.fullName || 'Tài xế'} - {selectedDriver?.phoneNumber || 'Không có SĐT'}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                    ID: {selectedDriverId} · GPLX: {selectedDriver?.licenseNumber || '—'} · Trạng thái: {selectedDriver?.status}
                  </p>
                </div>
                {wallet?.isCodLocked && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50 text-[10px] font-bold text-red-600 dark:text-red-400">
                    <WarningCircle size={12} />
                    COD Bị Khoá
                  </div>
                )}
                <div className="flex items-center gap-1 text-[10px] text-slate-400 flex-shrink-0">
                  <span>Hạn mức COD:</span>
                  <span className="font-bold text-slate-600 dark:text-slate-300">{fmtVnd(wallet?.codLimit ?? 5000000)}</span>
                </div>
                {/* COD utilization bar */}
                <div className="w-24 flex flex-col gap-0.5 flex-shrink-0">
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700/80 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        ((wallet?.codHoldingBalance ?? 0) / (wallet?.codLimit ?? 5000000)) * 100 >= 95
                          ? 'bg-red-500'
                          : ((wallet?.codHoldingBalance ?? 0) / (wallet?.codLimit ?? 5000000)) * 100 >= 80
                          ? 'bg-orange-500'
                          : 'bg-green-500'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          (((wallet?.codHoldingBalance ?? 0) / (wallet?.codLimit ?? 5000000)) * 100),
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-[9px] text-slate-400 text-right">
                    {Math.round(
                      ((wallet?.codHoldingBalance ?? 0) / (wallet?.codLimit ?? 5000000)) * 100,
                    )}% hạn mức
                  </p>
                </div>
              </div>

              {/* Tabs + Content */}
              <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col overflow-hidden">
                {/* Tab bar */}
                <div className="flex items-stretch border-b border-slate-100 dark:border-slate-800/80 px-2 pt-2 gap-1 flex-shrink-0 bg-slate-50/60 dark:bg-slate-900/60">
                  {(
                    [
                      { key: 'transactions', label: 'Lịch Sử GD', count: transactions.length, icon: Receipt },
                      { key: 'advances', label: 'Ứng Tiền T+0', count: advances.length, icon: Lightning },
                      { key: 'cod', label: 'QR Quyết Toán COD', count: null, icon: QrCode },
                    ] as const
                  ).map(({ key, label, count, icon: Icon }) => (
                    <button
                      key={key}
                      onClick={() => setActiveTab(key)}
                      className={`relative flex items-center gap-1.5 pb-2.5 px-3 text-xs font-semibold transition-all rounded-t-lg ${
                        activeTab === key
                          ? 'text-violet-600 dark:text-violet-400 bg-white dark:bg-slate-900'
                          : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                      }`}
                    >
                      <Icon size={13} weight={activeTab === key ? 'bold' : 'regular'} />
                      {label}
                      {count !== null && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                            activeTab === key
                              ? 'bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                      {activeTab === key && (
                        <motion.div
                          layoutId="financeTabUnderline"
                          className="absolute bottom-0 left-0 right-0 h-0.5 bg-violet-600 dark:bg-violet-400 rounded-t-full"
                        />
                      )}
                    </button>
                  ))}
                </div>

                {/* Tab content */}
                <div className="flex-1 overflow-y-auto no-scrollbar p-3">
                  <AnimatePresence mode="wait">

                    {/* ── Transactions ── */}
                    {activeTab === 'transactions' && (
                      <motion.div
                        key="transactions"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                      >
                        {txLoading ? (
                          <div className="py-10 text-center text-slate-400 text-xs">Đang tải lịch sử giao dịch...</div>
                        ) : transactions.length === 0 ? (
                          <div className="py-14 text-center text-slate-400">
                            <Receipt size={36} className="mx-auto mb-2 opacity-30" />
                            <p className="text-xs">Chưa có giao dịch nào.</p>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            {transactions.map((tx) => (
                              <TxRow key={tx.id} tx={tx} />
                            ))}
                          </div>
                        )}
                      </motion.div>
                    )}

                    {/* ── Advances ── */}
                    {activeTab === 'advances' && (
                      <motion.div
                        key="advances"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                      >
                        {advLoading ? (
                          <div className="py-10 text-center text-slate-400 text-xs">Đang tải lịch sử ứng tiền...</div>
                        ) : advances.length === 0 ? (
                          <div className="py-14 text-center text-slate-400">
                            <Lightning size={36} className="mx-auto mb-2 opacity-30" />
                            <p className="text-xs font-medium">Chưa có yêu cầu ứng tiền T+0 nào.</p>
                            <button
                              onClick={() => setIsAdvanceModalOpen(true)}
                              className="mt-4 flex items-center gap-2 mx-auto px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-xs font-bold shadow-md shadow-violet-500/25 transition-all active:scale-95"
                            >
                              <Lightning size={14} weight="fill" />
                              Tạo Yêu Cầu Ứng (Demo)
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="mb-3 p-3 rounded-xl bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800/60 text-xs text-violet-800 dark:text-violet-200 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Info size={14} className="text-violet-500" />
                                <span>
                                  Phí ứng tiền T+0: <strong>1.5%/lần</strong>
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-bold hidden sm:inline">
                                  {advances.length} lần / Tổng phí: {fmtVnd(totalFeesPaid)}
                                </span>
                                <button
                                  onClick={() => setIsAdvanceModalOpen(true)}
                                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold shadow-sm transition-all active:scale-95"
                                >
                                  <Lightning size={12} weight="fill" />
                                  Duyệt / Tạo Yêu Cầu
                                </button>
                              </div>
                            </div>
                            <div className="space-y-2">
                              {advances.map((adv) => (
                                <AdvanceRow key={adv.id} adv={adv} />
                              ))}
                            </div>
                          </>
                        )}
                      </motion.div>
                    )}

                    {/* ── COD QR ── */}
                    {activeTab === 'cod' && (
                      <motion.div
                        key="cod"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                      >
                        {(wallet?.codHoldingBalance ?? 0) === 0 ? (
                          <div className="py-14 text-center text-slate-400">
                            <CheckCircle size={40} className="mx-auto mb-2 opacity-30 text-emerald-400" />
                            <p className="text-xs font-medium">Tài xế đã quyết toán xong COD.</p>
                            <p className="text-[11px] mt-1 text-slate-300 dark:text-slate-600">
                              Không có số dư COD nào cần chuyển về.
                            </p>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-5 py-4">
                            <div className="text-center">
                              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                                Số tiền COD cần nộp về công ty
                              </p>
                              <p className="text-3xl font-black text-amber-600 dark:text-amber-400 mt-1">
                                {fmtVnd(wallet?.codHoldingBalance ?? 0)}
                              </p>
                            </div>

                            {codQr ? (
                              <>
                                <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border-2 border-amber-200 dark:border-amber-800/60 shadow-lg">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={codQr.qrImageUrl}
                                    alt="VietQR COD Settlement"
                                    className="w-52 h-52 object-contain rounded-xl"
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).style.display = 'none';
                                    }}
                                  />
                                </div>
                                <div className="w-full max-w-sm p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-2.5 text-xs">
                                  {[
                                    { label: 'Ngân hàng', val: codQr.bankName },
                                    { label: 'Số tài khoản', val: codQr.accountNumber },
                                    { label: 'Tên TK', val: codQr.accountHolder },
                                    { label: 'Nội dung CK', val: codQr.transferContent },
                                  ].map(({ label, val }) => (
                                    <div key={label} className="flex justify-between">
                                      <span className="text-slate-500">{label}</span>
                                      <strong className="text-slate-700 dark:text-slate-300 font-mono">{val}</strong>
                                    </div>
                                  ))}
                                  <div className="flex justify-between border-t pt-2 border-slate-200 dark:border-slate-700/60">
                                    <span className="text-slate-500">Số tiền</span>
                                    <strong className="text-amber-600 dark:text-amber-400 text-sm">
                                      {fmtVnd(codQr.amountToSettle)}
                                    </strong>
                                  </div>
                                </div>
                                <p className="text-[10px] text-slate-400 text-center max-w-xs">
                                  Quét mã QR bằng ứng dụng ngân hàng. Hệ thống tự động đối soát và mở khoá COD qua
                                  Sepay Webhook.
                                </p>
                              </>
                            ) : (
                              <div className="py-6 text-center text-slate-400 text-xs">Đang tải mã QR...</div>
                            )}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Modal: Ứng Tiền T+0 ───────────────────────────────────────── */}
      <AnimatePresence>
        {isAdvanceModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 10 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-0 max-w-md w-full shadow-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="bg-gradient-to-r from-violet-600 to-purple-600 p-5 text-white relative overflow-hidden">
                <div className="absolute inset-0 opacity-10">
                  {[...Array(5)].map((_, i) => (
                    <div
                      key={i}
                      className="absolute w-16 h-16 rounded-full border border-white/40"
                      style={{ top: `${(i * 20) % 100}%`, left: `${(i * 22) % 100}%` }}
                    />
                  ))}
                </div>
                <div className="relative flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Lightning size={16} weight="fill" className="text-amber-300" />
                      <span className="text-xs font-bold text-violet-200 uppercase tracking-wider">
                        Instant T+0
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold">Ứng Tiền Cước Ngay</h3>
                    <p className="text-xs text-violet-200 mt-0.5">
                      Tài xế: <strong>Driver #{selectedDriverId}</strong>
                    </p>
                  </div>
                  <button
                    onClick={() => setIsAdvanceModalOpen(false)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-4">
                {/* Info banner */}
                <div className="flex items-start gap-2 p-3 rounded-xl bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800/60 text-xs text-violet-700 dark:text-violet-300">
                  <Info size={15} className="flex-shrink-0 mt-0.5" />
                  <span>
                    Tài xế sẽ nhận <strong>98.5%</strong> cước gộp ngay vào ví. Phí dịch vụ{' '}
                    <strong>1.5%</strong> được trừ trực tiếp tại thời điểm ứng.
                  </span>
                </div>

                {/* Select Manifest */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                    Chọn Chuyến Hàng (Manifest) <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={selectedManifestId}
                    onChange={(e) => setSelectedManifestId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-violet-500/40 text-slate-700 dark:text-slate-200"
                  >
                    <option value="">— Chọn chuyến hàng —</option>
                    {availableManifests.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.manifestCode} ({m.totalOrders} đơn · {m.totalDistanceKm?.toFixed(1)} km)
                      </option>
                    ))}
                  </select>
                  {availableManifests.length === 0 && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                      <WarningCircle size={11} /> Tất cả chuyến hàng đã được ứng tiền.
                    </p>
                  )}
                </div>

                {/* Trip earnings input */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                    Cước Gộp (VND) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <CurrencyDollar size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="number"
                      placeholder="Ví dụ: 500000"
                      value={tripEarnings}
                      onChange={(e) => setTripEarnings(e.target.value)}
                      className="w-full pl-8 pr-4 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-violet-500/40 text-slate-700 dark:text-slate-200"
                    />
                  </div>
                </div>

                {/* Calculation preview */}
                {tripEarnings && parseFloat(tripEarnings) > 0 && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-2 text-xs">
                    <p className="font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wide">
                      Xem trước tính toán
                    </p>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Cước gộp</span>
                      <span className="font-semibold">{fmtVnd(parseFloat(tripEarnings))}</span>
                    </div>
                    <div className="flex justify-between text-red-500">
                      <span>Phí T+0 (1.5%)</span>
                      <span className="font-semibold">- {fmtVnd(parseFloat(tripEarnings) * 0.015)}</span>
                    </div>
                    <div className="flex justify-between border-t pt-2 border-slate-200 dark:border-slate-700/60 text-sm font-black text-emerald-600 dark:text-emerald-400">
                      <span>Tài xế thực nhận</span>
                      <span>{fmtVnd(parseFloat(tripEarnings) * 0.985)}</span>
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    onClick={() => setIsAdvanceModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    onClick={handleAdvanceSubmit}
                    disabled={isAdvancing || !selectedManifestId || !tripEarnings}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-xs font-bold shadow-md shadow-violet-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                  >
                    {isAdvancing ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Đang xử lý...
                      </>
                    ) : (
                      <>
                        <Lightning size={14} weight="fill" />
                        Ứng Tiền Ngay (T+0)
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FinancePage() {
  return (
    <Suspense fallback={<div className="flex h-[calc(100vh-6rem)] items-center justify-center text-slate-400">Đang tải...</div>}>
      <FinanceContent />
    </Suspense>
  );
}
