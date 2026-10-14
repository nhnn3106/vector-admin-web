'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowLeft, Eye, Lightning, Pause, PencilSimple, Play, Prohibit, StopCircle, Trash } from '@phosphor-icons/react';
import { AuthGuard } from '../../../../../components/auth/AuthGuard';
import MonthlyLoyaltyFormModal from '../../../../../components/promotions/MonthlyLoyaltyFormModal';
import PromotionFormModal from '../../../../../components/promotions/PromotionFormModal';
import {
  SERVICE_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
  TRIGGER_LABELS,
  VOUCHER_STATUS_LABELS,
  availableActions,
  budgetSummary,
  changePromotionStatus,
  conditionSummary,
  deletePromotion,
  discountSummary,
  fetchPromotion,
  fetchPromotionVouchers,
  formatDateTime,
  formatRate,
  formatVnd,
  grantPromotion,
  previewPromotion,
  quotaSummary,
  revokePromotionVoucher,
  type PromotionAction,
  type PromotionCampaign,
  type PromotionPreview,
  type PromotionVoucher,
} from '../../../../../lib/promotions';

const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

function voucherDiscount(v: PromotionVoucher) {
  return v.discountType === 'PERCENT' && v.discountRate != null
    ? `${formatRate(v.discountRate)}, tối đa ${formatVnd(v.voucherAmount)}`
    : formatVnd(v.voucherAmount);
}

function PromotionDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [campaign, setCampaign] = useState<PromotionCampaign | null>(null);
  const [vouchers, setVouchers] = useState<PromotionVoucher[]>([]);
  const [preview, setPreview] = useState<PromotionPreview | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, v] = await Promise.all([fetchPromotion(id), fetchPromotionVouchers(id)]);
      setCampaign(c);
      setVouchers(v);
    } catch (error) {
      toast.error(errorText(error, 'Không tải được chương trình.'));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = (action: PromotionAction, confirmText?: string) => run(async () => {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await changePromotionStatus(id, action);
      toast.success(action === 'activate' ? 'Đã kích hoạt chương trình.' : action === 'pause' ? 'Đã tạm dừng.' : 'Đã kết thúc chương trình.');
      setPreview(null);
      await load();
    } catch (error) {
      toast.error(errorText(error, 'Không đổi được trạng thái.'));
    }
  });

  const grant = () => run(async () => {
    if (!window.confirm('Phát ngay một voucher cho mỗi doanh nghiệp đủ điều kiện?')) return;
    try {
      const result = await grantPromotion(id);
      toast.success(`Đã phát ${result.issued} voucher cho ${result.eligibleEnterprises} doanh nghiệp đủ điều kiện.`);
      if (result.stoppedByQuotaOrBudget) toast('Đã dừng vì hết tổng số voucher hoặc ngân sách.', { icon: '⚠️' });
      await load();
    } catch (error) {
      toast.error(errorText(error, 'Không phát được voucher.'));
    }
  });

  const remove = () => run(async () => {
    if (!window.confirm('Xoá bản nháp này?')) return;
    try {
      await deletePromotion(id);
      toast.success('Đã xoá bản nháp.');
      router.push('/admin/promotions');
    } catch (error) {
      toast.error(errorText(error, 'Không xoá được chương trình.'));
    }
  });

  const showPreview = () => run(async () => {
    try {
      setPreview(await previewPromotion(id));
    } catch (error) {
      toast.error(errorText(error, 'Không xem trước được.'));
    }
  });

  const revoke = (voucher: PromotionVoucher) => run(async () => {
    if (!window.confirm(`Thu hồi voucher ${voucher.code}? Doanh nghiệp sẽ không dùng được nữa.`)) return;
    try {
      await revokePromotionVoucher(voucher.id);
      toast.success('Đã thu hồi voucher.');
      await load();
    } catch (error) {
      toast.error(errorText(error, 'Không thu hồi được voucher.'));
    }
  });

  if (!campaign) {
    return <div className="p-6 text-slate-500">Đang tải dữ liệu…</div>;
  }

  const actions = availableActions(campaign);
  const monthly = campaign.triggerType === 'MONTHLY_LOYALTY';
  const buttonClass = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-60';

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <Link href="/admin/promotions" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
        <ArrowLeft size={14} /> Danh sách khuyến mãi
      </Link>

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">{campaign.name}</h1>
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[campaign.status]}`}>
              {STATUS_LABELS[campaign.status]}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">{TRIGGER_LABELS[campaign.triggerType]}</p>
          {campaign.description && <p className="mt-2 max-w-2xl text-sm text-slate-700 dark:text-slate-300">{campaign.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {actions.edit && (
            <button type="button" disabled={busy} onClick={() => setEditing(true)}
              className={`${buttonClass} border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}>
              <PencilSimple size={16} /> Sửa
            </button>
          )}
          {!monthly && campaign.status !== 'ENDED' && (
            <button type="button" disabled={busy} onClick={showPreview}
              className={`${buttonClass} border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}>
              <Eye size={16} /> Xem trước
            </button>
          )}
          {actions.activate && (
            <button type="button" disabled={busy} className={`${buttonClass} bg-emerald-600 text-white hover:bg-emerald-700`}
              onClick={() => changeStatus('activate', campaign.status === 'DRAFT' && campaign.triggerType === 'ORDER_MILESTONE'
                ? 'Kích hoạt chương trình? Doanh nghiệp đã đạt mốc sẽ nhận voucher ngay.' : undefined)}>
              <Play size={16} /> Kích hoạt
            </button>
          )}
          {actions.grant && (
            <button type="button" disabled={busy} onClick={grant} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}>
              <Lightning size={16} /> Phát ngay
            </button>
          )}
          {actions.pause && (
            <button type="button" disabled={busy} onClick={() => changeStatus('pause')} className={`${buttonClass} bg-amber-500 text-white hover:bg-amber-600`}>
              <Pause size={16} /> Tạm dừng
            </button>
          )}
          {actions.end && (
            <button type="button" disabled={busy} className={`${buttonClass} bg-rose-600 text-white hover:bg-rose-700`}
              onClick={() => changeStatus('end', 'Kết thúc chương trình? Không phát thêm voucher nữa; voucher đã phát vẫn dùng được tới hạn.')}>
              <StopCircle size={16} /> Kết thúc
            </button>
          )}
          {actions.remove && (
            <button type="button" disabled={busy} onClick={remove} className={`${buttonClass} text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10`}>
              <Trash size={16} /> Xoá nháp
            </button>
          )}
        </div>
      </div>

      {preview && (
        <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:bg-blue-500/10 dark:text-blue-200" aria-live="polite">
          Hiện có <strong>{preview.eligibleEnterprises}</strong> doanh nghiệp đủ điều kiện nhận thêm{' '}
          <strong>{preview.vouchersToIssue}</strong> voucher — chi phí tối đa ước tính <strong>{formatVnd(preview.estimatedMaxCost)}</strong>.
          {preview.quotaRemaining != null && ` Còn ${preview.quotaRemaining} voucher trong tổng số.`}
          {preview.budgetRemaining != null && ` Ngân sách còn ${formatVnd(preview.budgetRemaining)}.`}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Đã phát" value={quotaSummary(campaign)} sub={`${campaign.enterpriseCount} doanh nghiệp`} />
        <Stat label="Đã dùng" value={String(campaign.usedCount)} sub={`Giảm thực tế ${formatVnd(campaign.usedAmount)}`} />
        <Stat label="Còn hiệu lực" value={String(campaign.availableCount)} />
        <Stat label="Đã thu hồi" value={String(campaign.revokedCount)} />
        <Stat label="Ngân sách" value={budgetSummary(campaign)} sub="Tính theo mức giảm tối đa đã phát" />
      </div>

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2">
        <div><div className="text-xs font-semibold uppercase text-slate-500">Điều kiện nhận</div><div className="mt-1">{conditionSummary(campaign)}</div>
          {campaign.minCountedBaseFee > 0 && <div className="mt-1 text-xs text-slate-500">Chỉ tính đơn có cước gốc từ {formatVnd(campaign.minCountedBaseFee)}</div>}
        </div>
        <div><div className="text-xs font-semibold uppercase text-slate-500">Phần thưởng</div><div className="mt-1">{discountSummary(campaign)}</div>
          <div className="mt-1 text-xs text-slate-500">
            {campaign.minOrderBaseFee > 0 && `Đơn có cước gốc từ ${formatVnd(campaign.minOrderBaseFee)} · `}
            {campaign.serviceTypes.length ? `Dịch vụ: ${campaign.serviceTypes.map((s) => SERVICE_LABELS[s] ?? s).join(', ')}` : 'Mọi dịch vụ'}
          </div>
        </div>
        <div><div className="text-xs font-semibold uppercase text-slate-500">Thời gian</div>
          <div className="mt-1">{formatDateTime(campaign.startsAt)} → {campaign.endsAt ? formatDateTime(campaign.endsAt) : 'không thời hạn'}</div>
        </div>
        <div><div className="text-xs font-semibold uppercase text-slate-500">Hạn dùng voucher</div>
          <div className="mt-1">{campaign.voucherValidDays} ngày kể từ lúc phát
            {campaign.voucherExpiresAt && `, chậm nhất ${formatDateTime(campaign.voucherExpiresAt)}`}</div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-bold dark:border-slate-800">Voucher đã phát ({vouchers.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Mã voucher</th>
                <th className="px-5 py-3">Doanh nghiệp</th>
                <th className="px-5 py-3 text-right">Mức giảm</th>
                <th className="px-5 py-3">Phát lúc</th>
                <th className="px-5 py-3">Hạn dùng</th>
                <th className="px-5 py-3">Trạng thái</th>
                <th className="px-5 py-3">Đơn đã dùng</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {vouchers.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-500">Chưa phát voucher nào.</td></tr>
              ) : vouchers.map((v) => {
                const expired = v.status === 'AVAILABLE' && new Date(v.expiresAt).getTime() <= Date.now();
                const status = expired ? 'EXPIRED' : v.status;
                return (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-3 font-mono text-xs font-semibold">{v.code}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-400" title={v.enterpriseId}>
                      {v.enterpriseId.slice(0, 8)}…
                      {v.deliveredOrderCount != null && <div className="font-sans text-slate-500">{v.deliveredOrderCount} đơn</div>}
                    </td>
                    <td className="px-5 py-3 text-right text-xs font-semibold text-pink-600 dark:text-pink-400">{voucherDiscount(v)}</td>
                    <td className="px-5 py-3 text-xs">{formatDateTime(v.issuedAt)}</td>
                    <td className="px-5 py-3 text-xs">{formatDateTime(v.expiresAt)}</td>
                    <td className="px-5 py-3 text-xs">{VOUCHER_STATUS_LABELS[status] ?? status}</td>
                    <td className="px-5 py-3 text-xs">
                      {v.usedOrderCode ? <><span className="font-mono">{v.usedOrderCode}</span>
                        {v.appliedAmount != null && <div className="text-slate-500">−{formatVnd(v.appliedAmount)}</div>}</> : '—'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {status === 'AVAILABLE' && (
                        <button type="button" disabled={busy} onClick={() => revoke(v)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:hover:bg-rose-500/10">
                          <Prohibit size={14} /> Thu hồi
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (monthly ? (
        <MonthlyLoyaltyFormModal campaign={campaign} onClose={() => setEditing(false)}
          onSaved={(saved) => { setEditing(false); setCampaign(saved); }} />
      ) : (
        <PromotionFormModal campaign={campaign} onClose={() => setEditing(false)}
          onSaved={(saved) => { setEditing(false); setCampaign(saved); }} />
      ))}
    </div>
  );
}

export default function PromotionDetailPage() {
  return (
    <AuthGuard roles={['SUPER_ADMIN']}>
      <PromotionDetail />
    </AuthGuard>
  );
}
