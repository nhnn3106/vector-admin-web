'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ArrowSquareOut,
  Buildings,
  CaretLeft,
  CaretRight,
  ClockCounterClockwise,
  Eye,
  IdentificationCard,
  LockSimple,
  LockSimpleOpen,
  MagnifyingGlass,
  ShieldCheck,
  Truck,
  User,
  UsersThree,
  Wallet,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type { PageResponse, VerifyStatus } from '../../../../types/iam';
import {
  AdminUserApiError,
  currentUserIdFromToken,
  fetchAdminUser,
  fetchAdminUsers,
  fetchFleetDriverByUser,
  fetchWalletByUser,
  lockAdminUser,
  unlockAdminUser,
  type AccountStatus,
  type AccountType,
  type AdminUserDetail,
  type AdminUserSummary,
  type FleetDriverSnapshot,
  type RoleFilter,
  type WalletSnapshot,
} from '../../../../lib/adminUsers';
import { KycDocumentImage } from '../../../../components/ui/KycDocumentImage';
import { KycDocumentPdf } from '../../../../components/ui/KycDocumentPdf';

type TabKey = 'ALL' | 'BUSINESS' | 'DRIVER' | 'STAFF';

const TABS: { key: TabKey; label: string; roles?: RoleFilter[]; icon: React.ElementType }[] = [
  { key: 'ALL', label: 'Tất cả', icon: UsersThree },
  { key: 'BUSINESS', label: 'Doanh nghiệp', roles: ['BUSINESS'], icon: Buildings },
  { key: 'DRIVER', label: 'Tài xế', roles: ['DRIVER'], icon: Truck },
  { key: 'STAFF', label: 'Nội bộ', roles: ['SUPER_ADMIN', 'DISPATCHER'], icon: ShieldCheck },
];

const ACCOUNT_STATUS_META: Record<AccountStatus, { label: string; className: string }> = {
  ACTIVE: { label: '● HOẠT ĐỘNG', className: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600' },
  LOCKED: { label: '● ĐÃ KHOÁ', className: 'bg-rose-500/10 border-rose-500/20 text-rose-600' },
  TEMP_LOCKED: { label: '● KHOÁ TẠM', className: 'bg-amber-500/10 border-amber-500/20 text-amber-600' },
};

const KYC_META: Record<VerifyStatus, { label: string; className: string }> = {
  PENDING: { label: 'Chờ duyệt', className: 'bg-amber-500/10 border-amber-500/20 text-amber-600' },
  APPROVED: { label: 'Đã duyệt', className: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600' },
  REJECTED: { label: 'Từ chối', className: 'bg-rose-500/10 border-rose-500/20 text-rose-600' },
};

const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  BUSINESS: 'Doanh nghiệp',
  DRIVER: 'Tài xế',
  ADMIN: 'Quản trị viên',
  DISPATCHER: 'Điều phối viên',
  UNASSIGNED: 'Chưa chọn vai trò',
};

const FLEET_STATUS_LABEL: Record<FleetDriverSnapshot['status'], string> = {
  AVAILABLE: 'Đang nhận chuyến',
  BUSY: 'Đang chạy chuyến',
  OFFLINE: 'Ngoại tuyến',
  INCIDENT: 'Đang có sự cố',
};

const PAGE_SIZE = 20;
const MIN_LOCK_REASON = 5;

const fmtDateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN') : '—');
const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : '—');
const fmtVnd = (amount: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount);

/** Tên hiển thị chính của một dòng: tên công ty / họ tên tài xế / tên tài khoản. */
const primaryName = (user: AdminUserSummary) =>
  user.companyLegalName || user.driverFullName || user.displayName || user.email || user.phoneNumber || 'Không tên';

const AccountStatusBadge = ({ status }: { status: AccountStatus }) => (
  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase whitespace-nowrap ${ACCOUNT_STATUS_META[status].className}`}>
    {ACCOUNT_STATUS_META[status].label}
  </span>
);

const KycBadge = ({ status }: { status: VerifyStatus | null }) =>
  status ? (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${KYC_META[status].className}`}>
      KYC: {KYC_META[status].label}
    </span>
  ) : (
    <span className="text-[11px] text-slate-400">—</span>
  );

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0">
    <p className="text-slate-500 text-[11px] font-semibold uppercase tracking-wide">{label}</p>
    <div className="text-slate-800 dark:text-slate-200 text-sm break-words">{children}</div>
  </div>
);

const useDebouncedValue = (value: string, delayMs: number) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
};

export default function AdminUsersPage() {
  const [tab, setTab] = useState<TabKey>('ALL');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | ''>('');
  const [kycFilter, setKycFilter] = useState<VerifyStatus | ''>('');
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebouncedValue(search, 350);

  const [data, setData] = useState<PageResponse<AdminUserSummary> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [fleetDriver, setFleetDriver] = useState<FleetDriverSnapshot | null>(null);
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);

  const [dialog, setDialog] = useState<'LOCK' | 'UNLOCK' | null>(null);
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currentAdminId = useMemo(() => currentUserIdFromToken(), []);
  const activeTab = TABS.find((item) => item.key === tab) ?? TABS[0];

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchAdminUsers({
      q: debouncedSearch,
      roles: activeTab.roles,
      status: statusFilter || undefined,
      kycStatus: kycFilter || undefined,
      page,
      size: PAGE_SIZE,
    })
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setLoadError(null);
        setIsForbidden(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setData(null);
        setLoadError(error instanceof Error ? error.message : 'Không tải được danh sách tài khoản.');
        setIsForbidden(error instanceof AdminUserApiError && error.status === 403);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, debouncedSearch, statusFilter, kycFilter, page, reloadKey]);

  const loadDetail = useCallback(async (userId: string) => {
    setIsDetailLoading(true);
    setFleetDriver(null);
    setWallet(null);
    try {
      const result = await fetchAdminUser(userId);
      setDetail(result);
      const type = result.account.accountType;
      // Thông tin phụ từ fleet/payment: lỗi thì chỉ ẩn đi, không chặn trang chi tiết.
      if (type === 'DRIVER') {
        fetchFleetDriverByUser(userId).then(setFleetDriver).catch(() => setFleetDriver(null));
      }
      if (type === 'DRIVER' || type === 'BUSINESS') {
        fetchWalletByUser(userId).then(setWallet).catch(() => setWallet(null));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không tải được chi tiết tài khoản.');
      setSelectedId(null);
    } finally {
      setIsDetailLoading(false);
    }
  }, []);

  const openDetail = (userId: string) => {
    setSelectedId(userId);
    setDetail(null);
    void loadDetail(userId);
  };

  const closeDetail = () => {
    setSelectedId(null);
    setDetail(null);
    setDialog(null);
    setReason('');
  };

  const submitLock = async () => {
    if (!detail) return;
    if (reason.trim().length < MIN_LOCK_REASON) {
      toast.error(`Vui lòng nhập lý do khoá (tối thiểu ${MIN_LOCK_REASON} ký tự).`);
      return;
    }
    setIsSubmitting(true);
    try {
      const updated = await lockAdminUser(detail.account.id, reason.trim());
      setDetail(updated);
      setDialog(null);
      setReason('');
      setReloadKey((value) => value + 1);
      toast.success('Đã khoá tài khoản và đăng xuất người dùng khỏi mọi thiết bị.');
      if (updated.account.accountType === 'DRIVER') {
        // fleet nhận lệnh khoá bất đồng bộ qua RabbitMQ — đọc lại sau ít giây.
        setTimeout(() => {
          fetchFleetDriverByUser(updated.account.id).then(setFleetDriver).catch(() => undefined);
        }, 2_000);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không khoá được tài khoản.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitUnlock = async () => {
    if (!detail) return;
    setIsSubmitting(true);
    try {
      const updated = await unlockAdminUser(detail.account.id, reason);
      setDetail(updated);
      setDialog(null);
      setReason('');
      setReloadKey((value) => value + 1);
      toast.success(
        updated.account.accountType === 'DRIVER'
          ? 'Đã mở khoá. Tài xế cần tự đăng nhập và bật nhận chuyến lại.'
          : 'Đã mở khoá tài khoản.',
      );
      if (updated.account.accountType === 'DRIVER') {
        setTimeout(() => {
          fetchFleetDriverByUser(updated.account.id).then(setFleetDriver).catch(() => undefined);
        }, 2_000);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không mở khoá được tài khoản.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const users = data?.content ?? [];
  const totalPages = data?.totalPages ?? 0;

  const account = detail?.account;
  const canLock =
    !!account && account.accountStatus !== 'LOCKED' && account.accountType !== 'ADMIN' && account.id !== currentAdminId;
  const canUnlock = !!account && account.accountStatus !== 'ACTIVE';
  const driverOnTrip = fleetDriver?.status === 'BUSY';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-3">
            <UsersThree size={32} className="text-blue-500" />
            Quản Lý Tài Khoản
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Tra cứu doanh nghiệp, tài xế và tài khoản nội bộ; khoá tài khoản vi phạm (đăng xuất ngay khỏi mọi thiết bị) hoặc mở khoá lại.
          </p>
        </div>
        {data && (
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 px-5 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Kết quả</p>
            <p className="text-lg font-black text-slate-800 dark:text-slate-100 tabular-nums">{data.totalElements} tài khoản</p>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 overflow-x-auto">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => {
              setTab(key);
              setPage(0);
            }}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all select-none whitespace-nowrap ${
              tab === key
                ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
            placeholder="Tìm theo tên, email, SĐT, tên công ty, mã số thuế..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value as AccountStatus | '');
            setPage(0);
          }}
          className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          aria-label="Lọc theo trạng thái tài khoản"
        >
          <option value="">Mọi trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="LOCKED">Bị khoá</option>
          <option value="TEMP_LOCKED">Khoá tạm (sai mật khẩu)</option>
        </select>
        <select
          value={kycFilter}
          onChange={(event) => {
            setKycFilter(event.target.value as VerifyStatus | '');
            setPage(0);
          }}
          className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          aria-label="Lọc theo trạng thái KYC"
        >
          <option value="">Mọi trạng thái KYC</option>
          <option value="PENDING">KYC chờ duyệt</option>
          <option value="APPROVED">KYC đã duyệt</option>
          <option value="REJECTED">KYC bị từ chối</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                <th className="px-6 py-4">Tài Khoản</th>
                <th className="px-6 py-4">Loại</th>
                <th className="px-6 py-4">Liên Hệ</th>
                <th className="px-6 py-4">KYC</th>
                <th className="px-6 py-4">Trạng Thái</th>
                <th className="px-6 py-4">Ngày Tạo</th>
                <th className="px-6 py-4 text-center">Chi Tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {loadError ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <div className="inline-flex items-center gap-2 text-rose-600">
                      <WarningCircle size={18} />
                      {loadError}
                    </div>
                    {!isForbidden && (
                      <div>
                        <button
                          onClick={() => setReloadKey((value) => value + 1)}
                          className="mt-3 px-3 py-1.5 rounded-lg border text-xs font-semibold text-slate-600"
                        >
                          Thử lại
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : isLoading && users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-400 animate-pulse">
                    Đang tải danh sách tài khoản...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                    Không có tài khoản nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr
                    key={user.id}
                    onClick={() => openDetail(user.id)}
                    className={`cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-950/40 transition-colors ${
                      isLoading ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold flex-shrink-0 ${
                            user.accountStatus === 'LOCKED'
                              ? 'bg-rose-500/10 text-rose-500'
                              : 'bg-blue-500/10 text-blue-500'
                          }`}
                        >
                          {user.accountStatus === 'LOCKED' ? (
                            <LockSimple size={18} />
                          ) : user.accountType === 'BUSINESS' ? (
                            <Buildings size={18} />
                          ) : user.accountType === 'DRIVER' ? (
                            <Truck size={18} />
                          ) : (
                            <User size={18} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 dark:text-slate-100 truncate max-w-[260px]">
                            {primaryName(user)}
                          </p>
                          {user.taxCode && <p className="text-[10px] text-slate-400 font-mono">MST: {user.taxCode}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {ACCOUNT_TYPE_LABEL[user.accountType] ?? user.accountType}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      <p>{user.email || '—'}</p>
                      <p className="font-mono">{user.phoneNumber || ''}</p>
                    </td>
                    <td className="px-6 py-4">
                      <KycBadge status={user.kycStatus} />
                    </td>
                    <td className="px-6 py-4">
                      <AccountStatusBadge status={user.accountStatus} />
                    </td>
                    <td className="px-6 py-4 text-slate-500 whitespace-nowrap">{fmtDate(user.createdAt)}</td>
                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          openDetail(user.id);
                        }}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                        aria-label="Xem chi tiết"
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
            <span>
              Trang {page + 1}/{totalPages}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((value) => Math.max(0, value - 1))}
                disabled={page === 0 || isLoading}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40"
              >
                <CaretLeft size={12} /> Trước
              </button>
              <button
                onClick={() => setPage((value) => Math.min(totalPages - 1, value + 1))}
                disabled={page >= totalPages - 1 || isLoading}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40"
              >
                Sau <CaretRight size={12} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail drawer */}
      <AnimatePresence>
        {selectedId && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeDetail}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 40, opacity: 0 }}
              className="relative w-full max-w-xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-xl z-10 overflow-y-auto no-scrollbar"
            >
              <div className="sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-6 py-4">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <IdentificationCard size={22} className="text-blue-500" />
                  Chi Tiết Tài Khoản
                </h3>
                <button onClick={closeDetail} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" aria-label="Đóng">
                  <X size={20} />
                </button>
              </div>

              {isDetailLoading || !detail || !account ? (
                <div className="p-8 text-center text-slate-400 animate-pulse">Đang tải chi tiết...</div>
              ) : (
                <div className="p-6 space-y-6 text-sm">
                  {/* Tóm tắt */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xl font-bold text-slate-800 dark:text-slate-100 break-words">{primaryName(account)}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {ACCOUNT_TYPE_LABEL[account.accountType]} · Vai trò: {account.roles.join(', ') || '—'}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono mt-1">ID: {account.id}</p>
                    </div>
                    <AccountStatusBadge status={account.accountStatus} />
                  </div>

                  {account.accountStatus === 'LOCKED' && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/30 p-4 text-rose-800 dark:text-rose-200 text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <LockSimple size={14} /> Đã khoá lúc {fmtDateTime(account.lockedAt)}
                        {detail.lockedByName ? ` bởi ${detail.lockedByName}` : ''}
                      </p>
                      {account.lockReason && <p>Lý do: {account.lockReason}</p>}
                      {account.accountType === 'DRIVER' && fleetDriver?.status === 'BUSY' && (
                        <p className="font-semibold">
                          Tài xế vẫn còn chuyến dở (BUSY) — chuyến không bị huỷ tự động; điều phối cần liên hệ tài xế để xử lý.
                        </p>
                      )}
                    </div>
                  )}
                  {account.accountStatus === 'TEMP_LOCKED' && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30 p-4 text-amber-800 dark:text-amber-200 text-xs">
                      Tự khoá do nhập sai mật khẩu {detail.failedLoginAttempts} lần — tự mở lúc {fmtDateTime(account.temporarilyLockedUntil)}.
                    </div>
                  )}

                  {/* Thông tin tài khoản */}
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Tên hiển thị">{account.displayName || '—'}</Field>
                    <Field label="Đăng nhập bằng">{detail.loginType === 'GLOBAL' ? 'Google' : 'Mật khẩu'}</Field>
                    <Field label="Email">
                      {account.email || '—'}
                      {account.email && (
                        <span className={`ml-1 text-[10px] ${detail.emailVerified ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {detail.emailVerified ? '(đã xác minh)' : '(chưa xác minh)'}
                        </span>
                      )}
                    </Field>
                    <Field label="Số điện thoại">
                      <span className="font-mono">{account.phoneNumber || '—'}</span>
                      {account.phoneNumber && (
                        <span className={`ml-1 text-[10px] ${detail.phoneVerified ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {detail.phoneVerified ? '(đã xác minh)' : '(chưa xác minh)'}
                        </span>
                      )}
                    </Field>
                    <Field label="Ngày tạo">{fmtDateTime(account.createdAt)}</Field>
                    <Field label="Phiên đăng nhập hiện tại">
                      {detail.activeSessions > 0 ? `Từ ${fmtDateTime(detail.lastLoginAt)}` : 'Không có phiên nào đang mở'}
                    </Field>
                  </div>

                  {(wallet || fleetDriver) && (
                    <div className="grid grid-cols-2 gap-4">
                      {wallet && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                          <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                            <Wallet size={14} /> Số dư ví
                          </p>
                          <p className="text-base font-black text-slate-800 dark:text-slate-100 tabular-nums">{fmtVnd(wallet.balance)}</p>
                          {wallet.holdBalance > 0 && (
                            <p className="text-[11px] text-slate-500">Đang giữ: {fmtVnd(wallet.holdBalance)}</p>
                          )}
                          <Link href="/admin/finance" className="text-[11px] text-blue-600 inline-flex items-center gap-1 mt-1">
                            Ví &amp; đối soát <ArrowSquareOut size={12} />
                          </Link>
                        </div>
                      )}
                      {fleetDriver && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                          <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                            <Truck size={14} /> Vận hành (fleet)
                          </p>
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{FLEET_STATUS_LABEL[fleetDriver.status] ?? fleetDriver.status}</p>
                          {fleetDriver.accountLocked && <p className="text-[11px] text-rose-600">Đã chặn nhận chuyến</p>}
                          <Link href="/admin/drivers" className="text-[11px] text-blue-600 inline-flex items-center gap-1 mt-1">
                            Tài xế &amp; đội xe <ArrowSquareOut size={12} />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Hồ sơ doanh nghiệp */}
                  {detail.enterprise && (
                    <section className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                          <Buildings size={16} className="text-blue-500" /> Hồ sơ doanh nghiệp
                        </p>
                        <KycBadge status={detail.enterprise.verifyStatus} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <Field label="Tên công ty">{detail.enterprise.companyLegalName}</Field>
                        <Field label="Mã số thuế">
                          <span className="font-mono">{detail.enterprise.taxCode}</span>
                        </Field>
                      </div>
                      <Field label="Địa chỉ">{detail.enterprise.streetAddress || '—'}</Field>
                      {detail.enterprise.rejectReason && detail.enterprise.verifyStatus === 'REJECTED' && (
                        <p className="text-xs text-rose-600">Lý do từ chối KYC: {detail.enterprise.rejectReason}</p>
                      )}
                      <KycDocumentPdf label="GIẤY PHÉP KINH DOANH (PDF)" fileUrl={detail.enterprise.businessLicenseUrl} />
                    </section>
                  )}

                  {/* Hồ sơ tài xế */}
                  {detail.driver && (
                    <section className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                          <Truck size={16} className="text-blue-500" /> Hồ sơ tài xế
                        </p>
                        <KycBadge status={detail.driver.verifyStatus} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <Field label="Họ tên">{detail.driver.fullName}</Field>
                        <Field label="Số CCCD">
                          <span className="font-mono">{detail.driver.nationalId}</span>
                        </Field>
                        <Field label={`GPLX (hạng ${detail.driver.licenseClass})`}>
                          <span className="font-mono">{detail.driver.licenseNumber}</span>
                        </Field>
                        <Field label="Biển số xe tự khai">
                          <span className="font-mono">{detail.driver.vehiclePlateNumber || '—'}</span>
                          {detail.driver.vehicleType ? ` · ${detail.driver.vehicleType}` : ''}
                        </Field>
                      </div>
                      {detail.driver.rejectReason && detail.driver.verifyStatus === 'REJECTED' && (
                        <p className="text-xs text-rose-600">Lý do từ chối KYC: {detail.driver.rejectReason}</p>
                      )}
                      <div className="grid grid-cols-2 gap-4">
                        <KycDocumentImage label="ẢNH CHÂN DUNG" fileUrl={detail.driver.avatarUrl} />
                        <KycDocumentImage label="ẢNH GPLX (MẶT TRƯỚC)" fileUrl={detail.driver.licenseFrontUrl} />
                      </div>
                    </section>
                  )}

                  {/* Lịch sử khoá */}
                  <section className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                      <ClockCounterClockwise size={16} className="text-blue-500" /> Lịch sử khoá / mở khoá
                    </p>
                    {detail.lockHistory.length === 0 ? (
                      <p className="text-xs text-slate-400">Chưa từng bị khoá.</p>
                    ) : (
                      <ul className="space-y-2">
                        {detail.lockHistory.map((entry, index) => (
                          <li key={`${entry.createdAt}-${index}`} className="text-xs rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3">
                            <p className="font-semibold text-slate-700 dark:text-slate-200">
                              {entry.action === 'ACCOUNT_LOCKED' ? 'Khoá' : 'Mở khoá'} · {fmtDateTime(entry.createdAt)}
                              {entry.actorName ? ` · ${entry.actorName}` : ''}
                            </p>
                            {entry.reason && <p className="text-slate-500 mt-0.5">{entry.reason}</p>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* Hành động */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-end gap-3">
                    {account.accountType === 'ADMIN' && (
                      <p className="text-xs text-slate-400 mr-auto self-center">Không thể khoá tài khoản quản trị viên.</p>
                    )}
                    {canUnlock && (
                      <button
                        onClick={() => {
                          setReason('');
                          setDialog('UNLOCK');
                        }}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold flex items-center gap-2 hover:bg-emerald-600 transition-colors"
                      >
                        <LockSimpleOpen size={18} /> Mở Khoá
                      </button>
                    )}
                    {canLock && (
                      <button
                        onClick={() => {
                          setReason('');
                          setDialog('LOCK');
                        }}
                        className="px-5 py-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold flex items-center gap-2 transition-colors"
                      >
                        <LockSimple size={18} /> Khoá Tài Khoản
                      </button>
                    )}
                  </div>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Lock / unlock dialog */}
      <AnimatePresence>
        {dialog && account && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isSubmitting && setDialog(null)}
              className="absolute inset-0 bg-slate-950/60"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl z-10 space-y-4"
            >
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                {dialog === 'LOCK' ? (
                  <>
                    <LockSimple size={22} className="text-rose-500" /> Khoá tài khoản
                  </>
                ) : (
                  <>
                    <LockSimpleOpen size={22} className="text-emerald-500" /> Mở khoá tài khoản
                  </>
                )}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                <span className="font-semibold">{primaryName(account)}</span>
                {account.email ? ` · ${account.email}` : ''}
              </p>

              {dialog === 'LOCK' ? (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <p>• Người dùng bị đăng xuất khỏi mọi thiết bị ngay lập tức và không đăng nhập lại được.</p>
                  <p>• Lý do sẽ hiển thị cho người dùng khi họ đăng nhập.</p>
                  {account.accountType === 'DRIVER' && <p>• Tài xế không còn được mời nhận chuyến hoặc đơn ghép.</p>}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Người dùng đăng nhập lại được ngay.{' '}
                  {account.accountType === 'DRIVER' && 'Tài xế cần tự bật nhận chuyến lại trên ứng dụng.'}
                </p>
              )}

              {dialog === 'LOCK' && driverOnTrip && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
                  <WarningCircle size={18} className="flex-shrink-0" />
                  <span>
                    Tài xế đang chạy chuyến. Chuyến dở <b>không bị huỷ tự động</b> nhưng tài xế sẽ bị đăng xuất khỏi ứng dụng — điều phối
                    cần liên hệ tài xế để hoàn tất hoặc chuyển đơn.
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">
                  {dialog === 'LOCK' ? 'Lý do khoá (bắt buộc)' : 'Ghi chú (không bắt buộc)'}
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={dialog === 'LOCK' ? 'Ví dụ: Gian lận tiền thu hộ COD nhiều lần...' : 'Ví dụ: Đã xác minh lại với khách hàng...'}
                  className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
                <p className="text-[10px] text-slate-400 text-right">{reason.length}/500</p>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setDialog(null)}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-slate-500 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Huỷ
                </button>
                {dialog === 'LOCK' ? (
                  <button
                    onClick={submitLock}
                    disabled={isSubmitting || reason.trim().length < MIN_LOCK_REASON}
                    className="px-4 py-2 bg-rose-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50"
                  >
                    {isSubmitting ? 'Đang khoá...' : 'Xác nhận khoá'}
                  </button>
                ) : (
                  <button
                    onClick={submitUnlock}
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-emerald-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50"
                  >
                    {isSubmitting ? 'Đang mở khoá...' : 'Xác nhận mở khoá'}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

