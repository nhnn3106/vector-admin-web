'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle,
  Coins,
  Lock,
  LockOpen,
  MagnifyingGlass,
  Warning,
} from '@phosphor-icons/react';

import { useGetCodOutstandingQuery } from '@/store/api/paymentApi';
import { useGetDriversQuery } from '@/store/api/fleetApi';
import { CodOutstanding } from '@/types/payment';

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
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Tiền thu hộ treo càng lâu càng khó đòi, nên tuổi nợ là cột quyết định thứ
 * tự xử lý — giống cột "chờ bao lâu rồi" ở trang duyệt lệnh rút.
 */
function agingOf(iso: string | null) {
  if (!iso) return { label: '—', days: 0, tone: 'text-slate-400' };

  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return { label: 'Hôm nay', days, tone: 'text-slate-500' };
  if (days < 3) return { label: `${days} ngày`, days, tone: 'text-slate-600 dark:text-slate-300' };
  if (days < 7) return { label: `${days} ngày`, days, tone: 'text-amber-600 dark:text-amber-400' };
  return { label: `${days} ngày`, days, tone: 'text-red-600 dark:text-red-400' };
}

export default function CodOutstandingPage() {
  const { data: rows = [], isFetching } = useGetCodOutstandingQuery();
  const { data: drivers = [] } = useGetDriversQuery();
  const [search, setSearch] = useState('');

  /** Ví khoá theo id người dùng IAM, khớp `Driver.userId` chứ không phải `Driver.id`. */
  const driverByUserId = useMemo(
    () => new Map(drivers.map((driver) => [driver.userId, driver])),
    [drivers],
  );

  const enriched = useMemo(
    () =>
      rows.map((row) => {
        const driver = driverByUserId.get(row.userId);
        return {
          row,
          driver,
          name: driver?.fullName || null,
          phone: driver?.phoneNumber || null,
          aging: agingOf(row.oldestUnsettledAt),
        };
      }),
    [rows, driverByUserId],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return enriched;
    return enriched.filter(
      (item) =>
        item.row.userId.toLowerCase().includes(needle)
        || (item.name || '').toLowerCase().includes(needle)
        || (item.phone || '').includes(needle),
    );
  }, [enriched, search]);

  const totalOutstanding = rows.reduce((sum, row) => sum + row.codHoldingBalance, 0);
  const lockedCount = rows.filter((row) => row.isCodLocked).length;
  const overdueCount = enriched.filter((item) => item.aging.days >= 7).length;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-800 dark:text-slate-100">COD Chưa Nộp</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Tiền mặt tài xế đã thu hộ người nhận nhưng chưa nộp lại công ty. Chạm trần thu hộ là bị
            khoá, không nhận thêm đơn COD cho tới khi nộp bớt.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <SummaryCard
            tone="amber"
            icon={<Coins size={18} weight="bold" />}
            label="Tổng đang giữ"
            value={fmtVnd(totalOutstanding)}
            note={`${rows.length} tài xế`}
          />
          <SummaryCard
            tone="red"
            icon={<Lock size={18} weight="bold" />}
            label="Đang bị khoá COD"
            value={String(lockedCount)}
            note={overdueCount > 0 ? `${overdueCount} khoản treo quá 7 ngày` : 'Không có khoản quá hạn'}
          />
        </div>
      </div>

      {/* Tìm kiếm */}
      <div className="relative max-w-sm">
        <MagnifyingGlass
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
        />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm theo tên, số điện thoại hoặc id ví…"
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-blue-400"
        />
      </div>

      {/* Danh sách */}
      {isFetching && rows.length === 0 ? (
        <div className="py-24 text-center text-sm text-slate-400">Đang tải số liệu đối soát…</div>
      ) : rows.length === 0 ? (
        <div className="py-24 flex flex-col items-center gap-3 text-center">
          <span className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 flex items-center justify-center">
            <CheckCircle size={26} weight="duotone" />
          </span>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Không còn khoản thu hộ nào treo
          </p>
          <p className="text-xs text-slate-400">Toàn đội xe đã nộp đủ tiền COD.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-400">
          Không có tài xế nào khớp &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map(({ row, driver, name, phone, aging }) => (
            <CodRow
              key={row.userId}
              row={row}
              driverProfileId={driver?.id}
              name={name}
              phone={phone}
              aging={aging}
            />
          ))}
        </div>
      )}

      <p className="flex items-start gap-2 text-[11px] text-slate-400 max-w-2xl">
        <Warning size={14} className="flex-shrink-0 mt-0.5" />
        Trang này chỉ đọc. Số dư giảm khi tài xế chuyển khoản về tài khoản công ty (webhook Sepay ghi
        nhận) hoặc khi hệ thống cấn trừ từ cước chuyến, không sửa tay ở đây được.
      </p>
    </div>
  );
}

function CodRow({
  row,
  driverProfileId,
  name,
  phone,
  aging,
}: {
  row: CodOutstanding;
  driverProfileId?: string;
  name: string | null;
  phone: string | null;
  aging: ReturnType<typeof agingOf>;
}) {
  // Tỉ lệ dùng hết trần thu hộ: đây là thứ quyết định tài xế có bị khoá hay không.
  const usage = row.codLimit > 0 ? Math.min(row.codHoldingBalance / row.codLimit, 1) : 0;
  const usagePercent = Math.round(usage * 100);

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-4">
      <span
        className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
          row.isCodLocked
            ? 'bg-red-50 dark:bg-red-950/40 text-red-500'
            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-500'
        }`}
      >
        {row.isCodLocked ? <Lock size={18} weight="bold" /> : <LockOpen size={18} weight="bold" />}
      </span>

      <div className="min-w-[200px] flex-1">
        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
          {name || <span className="text-slate-400 font-semibold">Chưa đồng bộ tên</span>}
        </p>
        <p className="text-[11px] text-slate-400 font-mono truncate">
          {phone ? `${phone} · ` : ''}
          {row.userId}
        </p>
      </div>

      <div className="min-w-[190px]">
        <p className="text-sm font-black text-slate-800 dark:text-slate-100 tabular-nums">
          {fmtVnd(row.codHoldingBalance)}
        </p>
        <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full ${
              usage >= 1 ? 'bg-red-500' : usage >= 0.7 ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.max(usagePercent, 2)}%` }}
          />
        </div>
        <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
          {usagePercent}% của trần {fmtVnd(row.codLimit)}
        </p>
      </div>

      <div className="min-w-[130px]">
        <p className={`text-xs font-bold ${aging.tone}`}>{aging.label}</p>
        <p className="text-[11px] text-slate-400">
          {row.oldestUnsettledAt ? fmtDate(row.oldestUnsettledAt) : 'Không rõ nguồn gốc'}
        </p>
      </div>

      <div className="min-w-[150px]">
        <p className="text-[11px] text-slate-400">Số dư khả dụng</p>
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
          {fmtVnd(row.balance)}
        </p>
        {row.marginLoanBalance > 0 && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
            Nợ vay {fmtVnd(row.marginLoanBalance)}
          </p>
        )}
      </div>

      <div className="ml-auto">
        {driverProfileId ? (
          <Link
            href={`/admin/finance?driverId=${driverProfileId}`}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Xem sổ ví
          </Link>
        ) : (
          <span className="text-[11px] text-slate-400">Không tìm thấy hồ sơ tài xế</span>
        )}
      </div>
    </div>
  );
}

function SummaryCard({
  tone,
  icon,
  label,
  value,
  note,
}: {
  tone: 'amber' | 'red';
  icon: React.ReactNode;
  label: string;
  value: string;
  note: string;
}) {
  const toneClass =
    tone === 'red'
      ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'
      : 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400';

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 px-5 py-3">
      <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${toneClass}`}>{icon}</span>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="text-lg font-black text-slate-800 dark:text-slate-100 tabular-nums">{value}</p>
        <p className="text-[11px] text-slate-400">{note}</p>
      </div>
    </div>
  );
}
