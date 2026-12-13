'use client';

import { PageLayout } from '../../../../components/layout/PageLayout';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { m, AnimatePresence } from 'framer-motion';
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
import { tr } from '@/i18n/runtime';
import { formatVnd } from '@/lib/money';

type TabKey = 'ALL' | 'BUSINESS' | 'DRIVER' | 'STAFF';

const TABS: { key: TabKey; label: string; roles?: RoleFilter[]; icon: React.ElementType }[] = [
  { key: 'ALL', label: tr('common.all'), icon: UsersThree },
  { key: 'BUSINESS', label: tr('enums.role.BUSINESS'), roles: ['BUSINESS'], icon: Buildings },
  { key: 'DRIVER', label: tr('enums.role.DRIVER'), roles: ['DRIVER'], icon: Truck },
  { key: 'STAFF', label: tr('adminUsers.tab.staff'), roles: ['SUPER_ADMIN'], icon: ShieldCheck },
];

const ACCOUNT_STATUS_META: Record<AccountStatus, { label: string; className: string }> = {
  ACTIVE: { label: tr('adminUsers.status.ACTIVE'), className: 'bg-white border-slate-200 text-emerald-700 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400' },
  LOCKED: { label: tr('adminUsers.status.LOCKED'), className: 'bg-white border-slate-200 text-rose-700 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400' },
  TEMP_LOCKED: { label: tr('adminUsers.status.TEMP_LOCKED'), className: 'bg-white border-slate-200 text-amber-700 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
};

const KYC_META: Record<VerifyStatus, { label: string; className: string }> = {
  PENDING: { label: tr('adminKyc.status.PENDING'), className: 'bg-white border-slate-200 text-amber-700 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
  APPROVED: { label: tr('adminKyc.status.APPROVED'), className: 'bg-white border-slate-200 text-emerald-700 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400' },
  REJECTED: { label: tr('adminKyc.status.REJECTED'), className: 'bg-white border-slate-200 text-rose-700 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400' },
};

const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  BUSINESS: tr('enums.role.BUSINESS'),
  DRIVER: tr('enums.role.DRIVER'),
  ADMIN: tr('enums.role.ADMIN'),
  UNASSIGNED: tr('adminUsers.type.UNASSIGNED'),
};

const FLEET_STATUS_LABEL: Record<FleetDriverSnapshot['status'], string> = {
  AVAILABLE: tr('adminUsers.fleet.AVAILABLE'),
  BUSY: tr('adminUsers.fleet.BUSY'),
  OFFLINE: tr('enums.driverStatus.OFFLINE'),
  INCIDENT: tr('adminUsers.fleet.INCIDENT'),
};

const PAGE_SIZE = 20;
const MIN_LOCK_REASON = 5;

const fmtDateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN') : '—');
const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : '—');
const fmtVnd = (amount: number) =>
  formatVnd(amount);

/** Tên hiển thị chính của một dòng: tên công ty / họ tên tài xế / tên tài khoản. */
const primaryName = (user: AdminUserSummary) =>
  user.companyLegalName || user.driverFullName || user.displayName || user.email || user.phoneNumber || tr('adminUsers.noName');

const AccountStatusBadge = ({ status }: { status: AccountStatus }) => (
  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${ACCOUNT_STATUS_META[status].className}`}>
    {ACCOUNT_STATUS_META[status].label}
  </span>
);

const KycBadge = ({ status }: { status: VerifyStatus | null }) =>
  status ? (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${KYC_META[status].className}`}>
      KYC: {KYC_META[status].label}
    </span>
  ) : (
    <span className="text-[11px] text-slate-400">—</span>
  );

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0">
    <p className="text-slate-500 text-xs font-semibold">{label}</p>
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
        setLoadError(error instanceof Error ? error.message : tr('lib.adminUsers.listFailed'));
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
      toast.error(error instanceof Error ? error.message : tr('lib.adminUsers.detailFailed'));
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

  // Esc: đóng hộp xác nhận trước (đang gửi thì thôi), rồi mới tới ngăn chi tiết.
  useEffect(() => {
    if (!selectedId) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (dialog) {
        if (!isSubmitting) setDialog(null);
      } else {
        closeDetail();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, dialog, isSubmitting]);

  const submitLock = async () => {
    if (!detail) return;
    if (reason.trim().length < MIN_LOCK_REASON) {
      toast.error(tr('adminUsers.lockReasonMin', { min: MIN_LOCK_REASON }));
      return;
    }
    setIsSubmitting(true);
    try {
      const updated = await lockAdminUser(detail.account.id, reason.trim());
      setDetail(updated);
      setDialog(null);
      setReason('');
      setReloadKey((value) => value + 1);
      toast.success(tr('adminUsers.locked'));
      if (updated.account.accountType === 'DRIVER') {
        // fleet nhận lệnh khoá bất đồng bộ qua RabbitMQ — đọc lại sau ít giây.
        setTimeout(() => {
          fetchFleetDriverByUser(updated.account.id).then(setFleetDriver).catch(() => undefined);
        }, 2_000);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('lib.adminUsers.lockFailed'));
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
          ? tr('adminUsers.unlockedDriver')
          : tr('adminUsers.unlocked'),
      );
      if (updated.account.accountType === 'DRIVER') {
        setTimeout(() => {
          fetchFleetDriverByUser(updated.account.id).then(setFleetDriver).catch(() => undefined);
        }, 2_000);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('lib.adminUsers.unlockFailed'));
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
    <PageLayout
      variant="admin"
      title={tr('adminUsers.title')}
      description={tr('adminUsers.description')}
      contentClassName="space-y-6"
      actions={data && (
        <p className="text-sm tabular-nums text-slate-500 dark:text-slate-400">{tr('adminUsers.total', { count: data.totalElements })}</p>
      )}
    >

      {/* Tabs */}
      <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 overflow-x-auto">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => {
              setTab(key);
              setPage(0);
            }}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition select-none whitespace-nowrap ${
              tab === key
                ? 'bg-blue-500 text-white shadow-md shadow-slate-900/10'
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
            placeholder={tr('adminUsers.search')}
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
          aria-label={tr('adminUsers.filterStatus')}
        >
          <option value="">{tr('adminUsers.anyStatus')}</option>
          <option value="ACTIVE">{tr('adminUsers.optActive')}</option>
          <option value="LOCKED">{tr('adminUsers.optLocked')}</option>
          <option value="TEMP_LOCKED">{tr('adminUsers.optTempLocked')}</option>
        </select>
        <select
          value={kycFilter}
          onChange={(event) => {
            setKycFilter(event.target.value as VerifyStatus | '');
            setPage(0);
          }}
          className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          aria-label={tr('adminUsers.filterKyc')}
        >
          <option value="">{tr('adminUsers.anyKyc')}</option>
          <option value="PENDING">{tr('adminUsers.kycPending')}</option>
          <option value="APPROVED">{tr('adminUsers.kycApproved')}</option>
          <option value="REJECTED">{tr('adminUsers.kycRejected')}</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold bg-slate-50/50 dark:bg-slate-950/40">
                <th className="px-6 py-4">{tr('adminUsers.col.account')}</th>
                <th className="px-6 py-4">{tr('adminIncidents.col.type')}</th>
                <th className="px-6 py-4">{tr('adminUsers.col.contact')}</th>
                <th className="px-6 py-4">KYC</th>
                <th className="px-6 py-4">{tr('adminPromotions.col.status')}</th>
                <th className="px-6 py-4">{tr('adminUsers.col.created')}</th>
                <th className="px-6 py-4 text-center">{tr('adminUsers.col.detail')}</th>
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
                          {tr('common.actions.retry')}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : isLoading && users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-400 animate-pulse">
                    {tr('adminUsers.loading')}
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                    {tr('adminUsers.empty')}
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
                              ? 'bg-white text-rose-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400'
                              : 'bg-white text-blue-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-blue-400'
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
                          {user.taxCode && <p className="text-xs text-slate-400 font-mono">MST: {user.taxCode}</p>}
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
                        aria-label={tr('adminUsers.viewDetail')}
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
                <CaretLeft size={12} /> {tr('adminUsers.prev')}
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
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeDetail}
              className="absolute inset-0 bg-scrim backdrop-blur-sm"
            />
            <m.aside
              initial={{ x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 40, opacity: 0 }}
              className="relative w-full max-w-xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-xl z-10 overflow-y-auto no-scrollbar"
            >
              <div className="sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-6 py-4">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <IdentificationCard size={22} className="text-blue-500" />
                  {tr('adminUsers.detailTitle')}
                </h3>
                <button onClick={closeDetail} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" aria-label={tr('common.actions.close')}>
                  <X size={20} />
                </button>
              </div>

              {isDetailLoading || !detail || !account ? (
                <div className="p-8 text-center text-slate-400 animate-pulse">{tr('adminIncidents.detailLoading')}</div>
              ) : (
                <div className="p-6 space-y-6 text-sm">
                  {/* Tóm tắt */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xl font-bold text-slate-800 dark:text-slate-100 break-words">{primaryName(account)}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {tr('adminUsers.typeAndRoles', { type: ACCOUNT_TYPE_LABEL[account.accountType], roles: account.roles.join(', ') || '—' })}
                      </p>
                      <p className="text-xs text-slate-400 font-mono mt-1">ID: {account.id}</p>
                    </div>
                    <AccountStatusBadge status={account.accountStatus} />
                  </div>

                  {account.accountStatus === 'LOCKED' && (
                    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-4 text-rose-800 dark:text-rose-200 text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <LockSimple size={14} /> {tr('adminUsers.lockedAt', { time: fmtDateTime(account.lockedAt) })}
                        {detail.lockedByName ? tr('adminUsers.lockedBy', { name: detail.lockedByName }) : ''}
                      </p>
                      <p className="font-semibold">
                        {account.adminLockedUntil
                          ? tr('adminUsers.lockedUntil', { time: fmtDateTime(account.adminLockedUntil) })
                          : tr('adminUsers.lockedForever')}
                      </p>
                      {account.lockReason && <p>{tr('adminUsers.reason', { reason: account.lockReason })}</p>}
                      {account.accountType === 'DRIVER' && fleetDriver?.status === 'BUSY' && (
                        <p className="font-semibold">
                          {tr('adminUsers.busyNote')}
                        </p>
                      )}
                    </div>
                  )}
                  {account.accountStatus === 'TEMP_LOCKED' && (
                    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-4 text-amber-800 dark:text-amber-200 text-xs">
                      {tr('adminUsers.tempLocked', { attempts: detail.failedLoginAttempts, time: fmtDateTime(account.temporarilyLockedUntil) })}
                    </div>
                  )}

                  {/* Thông tin tài khoản */}
                  <div className="grid grid-cols-2 gap-4">
                    <Field label={tr('adminUsers.field.displayName')}>{account.displayName || '—'}</Field>
                    <Field label={tr('adminUsers.field.loginType')}>{detail.loginType === 'GLOBAL' ? 'Google' : tr('adminUsers.password')}</Field>
                    <Field label="Email">
                      {account.email || '—'}
                      {account.email && (
                        <span className={`ml-1 text-[11px] ${detail.emailVerified ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {detail.emailVerified ? tr('adminUsers.verified') : tr('adminUsers.unverified')}
                        </span>
                      )}
                    </Field>
                    <Field label={tr('account.addressBook.phone')}>
                      <span className="font-mono">{account.phoneNumber || '—'}</span>
                      {account.phoneNumber && (
                        <span className={`ml-1 text-[11px] ${detail.phoneVerified ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {detail.phoneVerified ? tr('adminUsers.verified') : tr('adminUsers.unverified')}
                        </span>
                      )}
                    </Field>
                    <Field label={tr('adminUsers.col.created')}>{fmtDateTime(account.createdAt)}</Field>
                    <Field label={tr('adminUsers.field.session')}>
                      {detail.activeSessions > 0 ? tr('adminUsers.sessionSince', { time: fmtDateTime(detail.lastLoginAt) }) : tr('adminUsers.noSession')}
                    </Field>
                  </div>

                  {(wallet || fleetDriver) && (
                    <div className="grid grid-cols-2 gap-4">
                      {wallet && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                            <Wallet size={14} /> {tr('adminFinance.balance')}
                          </p>
                          <p className="text-base font-black text-slate-800 dark:text-slate-100 tabular-nums">{fmtVnd(wallet.balance)}</p>
                          {wallet.holdBalance > 0 && (
                            <p className="text-xs text-slate-500">{tr('adminUsers.holding', { amount: fmtVnd(wallet.holdBalance) })}</p>
                          )}
                          <Link href="/admin/finance" className="text-[11px] text-blue-600 inline-flex items-center gap-1 mt-1">
                            {tr('adminUsers.walletLink')} <ArrowSquareOut size={12} />
                          </Link>
                        </div>
                      )}
                      {fleetDriver && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                            <Truck size={14} /> {tr('adminUsers.fleetOps')}
                          </p>
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{FLEET_STATUS_LABEL[fleetDriver.status] ?? fleetDriver.status}</p>
                          {fleetDriver.accountLocked && <p className="text-xs text-rose-600">{tr('adminUsers.blocked')}</p>}
                          <Link href="/admin/drivers" className="text-[11px] text-blue-600 inline-flex items-center gap-1 mt-1">
                            {tr('adminUsers.fleetLink')} <ArrowSquareOut size={12} />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Hồ sơ doanh nghiệp */}
                  {detail.enterprise && (
                    <section className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <p className="text-slate-500 text-xs font-bold flex items-center gap-2">
                          <Buildings size={16} className="text-blue-500" /> {tr('account.enterprise.title')}
                        </p>
                        <KycBadge status={detail.enterprise.verifyStatus} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <Field label={tr('adminKyc.companyName')}>{detail.enterprise.companyLegalName}</Field>
                        <Field label={tr('account.enterprise.taxCode')}>
                          <span className="font-mono">{detail.enterprise.taxCode}</span>
                        </Field>
                      </div>
                      <Field label={tr('adminUsers.field.address')}>{detail.enterprise.streetAddress || '—'}</Field>
                      {detail.enterprise.rejectReason && detail.enterprise.verifyStatus === 'REJECTED' && (
                        <p className="text-xs text-rose-600">{tr('adminUsers.kycRejectReason', { reason: detail.enterprise.rejectReason })}</p>
                      )}
                      <KycDocumentPdf label={tr('adminKyc.licensePdf')} fileUrl={detail.enterprise.businessLicenseUrl} />
                    </section>
                  )}

                  {/* Hồ sơ tài xế */}
                  {detail.driver && (
                    <section className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <p className="text-slate-500 text-xs font-bold flex items-center gap-2">
                          <Truck size={16} className="text-blue-500" /> {tr('adminUsers.driverProfile')}
                        </p>
                        <KycBadge status={detail.driver.verifyStatus} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <Field label={tr('adminUsers.field.fullName')}>{detail.driver.fullName}</Field>
                        <Field label={tr('adminUsers.field.nationalId')}>
                          <span className="font-mono">{detail.driver.nationalId}</span>
                        </Field>
                        <Field label={tr('adminUsers.licenseField', { cls: detail.driver.licenseClass })}>
                          <span className="font-mono">{detail.driver.licenseNumber}</span>
                        </Field>
                        <Field label={tr('adminKyc.col.declaredPlate')}>
                          <span className="font-mono">{detail.driver.vehiclePlateNumber || '—'}</span>
                          {detail.driver.vehicleType ? ` · ${detail.driver.vehicleType}` : ''}
                        </Field>
                      </div>
                      {detail.driver.rejectReason && detail.driver.verifyStatus === 'REJECTED' && (
                        <p className="text-xs text-rose-600">{tr('adminUsers.kycRejectReason', { reason: detail.driver.rejectReason })}</p>
                      )}
                      <div className="grid grid-cols-2 gap-4">
                        <KycDocumentImage label={tr('adminKyc.portrait')} fileUrl={detail.driver.avatarUrl} />
                        <KycDocumentImage label={tr('adminKyc.licenseFront')} fileUrl={detail.driver.licenseFrontUrl} />
                      </div>
                    </section>
                  )}

                  {/* Lịch sử khoá */}
                  <section className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500 text-xs font-bold flex items-center gap-2">
                      <ClockCounterClockwise size={16} className="text-blue-500" /> {tr('adminUsers.history')}
                    </p>
                    {detail.lockHistory.length === 0 ? (
                      <p className="text-xs text-slate-400">{tr('adminUsers.neverLocked')}</p>
                    ) : (
                      <ul className="space-y-2">
                        {detail.lockHistory.map((entry, index) => (
                          <li key={`${entry.createdAt}-${index}`} className="text-xs rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3">
                            <p className="font-semibold text-slate-700 dark:text-slate-200">
                              {entry.action === 'ACCOUNT_LOCKED' ? tr('adminUsers.actLock') : tr('adminUsers.actUnlock')} · {fmtDateTime(entry.createdAt)}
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
                      <p className="text-xs text-slate-400 mr-auto self-center">{tr('adminUsers.cannotLockAdmin')}</p>
                    )}
                    {canUnlock && (
                      <button
                        onClick={() => {
                          setReason('');
                          setDialog('UNLOCK');
                        }}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold flex items-center gap-2 hover:bg-emerald-600 transition-colors"
                      >
                        <LockSimpleOpen size={18} /> {tr('adminUsers.unlock')}
                      </button>
                    )}
                    {canLock && (
                      <button
                        onClick={() => {
                          setReason('');
                          setDialog('LOCK');
                        }}
                        className="px-5 py-2.5 rounded-xl bg-white text-rose-700 hover:bg-slate-50 font-semibold flex items-center gap-2 transition-colors border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400"
                      >
                        <LockSimple size={18} /> {tr('adminUsers.lock')}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </m.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Lock / unlock dialog */}
      <AnimatePresence>
        {dialog && account && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isSubmitting && setDialog(null)}
              // Hộp khoá/mở khoá mở chồng lên ngăn chi tiết: phủ tối + mờ cả ngăn
              // kéo, không thì ngăn kéo sáng trông như đang đè lên hộp xác nhận.
              className="absolute inset-0 bg-scrim backdrop-blur-sm"
            />
            <m.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl z-10 space-y-4"
            >
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                {dialog === 'LOCK' ? (
                  <>
                    <LockSimple size={22} className="text-rose-500" /> {tr('adminUsers.lock')}
                  </>
                ) : (
                  <>
                    <LockSimpleOpen size={22} className="text-emerald-500" /> {tr('adminUsers.unlockAccount')}
                  </>
                )}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                <span className="font-semibold">{primaryName(account)}</span>
                {account.email ? ` · ${account.email}` : ''}
              </p>

              {dialog === 'LOCK' ? (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <p>{tr('adminUsers.lockRule1')}</p>
                  <p>{tr('adminUsers.lockRule2')}</p>
                  {account.accountType === 'DRIVER' && <p>{tr('adminUsers.lockRule3')}</p>}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {tr('adminUsers.unlockRule')}{' '}
                  {account.accountType === 'DRIVER' && tr('adminUsers.unlockDriverRule')}
                </p>
              )}

              {dialog === 'LOCK' && driverOnTrip && (
                <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-3 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
                  <WarningCircle size={18} className="flex-shrink-0" />
                  <span>
                    {tr.rich('adminUsers.busyWarning', { b: (chunks) => <b>{chunks}</b> })}
                    
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">
                  {dialog === 'LOCK' ? tr('adminUsers.lockReasonLabel') : tr('adminUsers.noteLabel')}
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={dialog === 'LOCK' ? tr('adminUsers.lockPlaceholder') : tr('adminUsers.unlockPlaceholder')}
                  className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
                <p className="text-xs text-slate-400 text-right">{reason.length}/500</p>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setDialog(null)}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-slate-500 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  {tr('common.actions.cancel')}
                </button>
                {dialog === 'LOCK' ? (
                  <button
                    onClick={submitLock}
                    disabled={isSubmitting || reason.trim().length < MIN_LOCK_REASON}
                    className="px-4 py-2 bg-rose-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50"
                  >
                    {isSubmitting ? tr('adminUsers.locking') : tr('adminUsers.confirmLock')}
                  </button>
                ) : (
                  <button
                    onClick={submitUnlock}
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-emerald-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50"
                  >
                    {isSubmitting ? tr('adminUsers.unlocking') : tr('adminUsers.confirmUnlock')}
                  </button>
                )}
              </div>
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </PageLayout>
  );
}

