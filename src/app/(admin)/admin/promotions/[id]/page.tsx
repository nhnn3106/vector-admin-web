'use client';

import { PageLayout } from '../../../../../components/layout/PageLayout';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowLeft, Eye, Lightning, Pause, PencilSimple, Play, Prohibit, StopCircle, Trash, WarningCircle } from '@phosphor-icons/react';
import { AuthGuard } from '../../../../../components/auth/AuthGuard';
import { ConfirmModal, type ConfirmTone } from '../../../../../components/ui/ConfirmModal';
import MonthlyLoyaltyFormModal from '../../../../../components/promotions/MonthlyLoyaltyFormModal';
import PromotionFormModal from '../../../../../components/promotions/PromotionFormModal';
import { StatItem, StatStrip } from '../../../../../components/ui/StatStrip';
import {
  SERVICE_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
  TRIGGER_LABELS,
  VOUCHER_STATUS_LABELS,
  availableActions,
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
  revokePromotionVoucher,
  type PromotionAction,
  type PromotionCampaign,
  type PromotionPreview,
  type PromotionVoucher,
} from '../../../../../lib/promotions';

const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

type ConfirmRequest = {
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  tone: ConfirmTone;
  icon: React.ReactNode;
  task: () => Promise<void>;
};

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
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);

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

  const confirmAndRun = () => {
    if (!confirmRequest) return;
    const { task } = confirmRequest;
    run(async () => {
      await task();
      setConfirmRequest(null);
    });
  };

  const changeStatus = async (action: PromotionAction) => {
    try {
      await changePromotionStatus(id, action);
      toast.success(action === 'activate' ? 'Đã kích hoạt chương trình.' : action === 'pause' ? 'Đã tạm dừng.' : 'Đã kết thúc chương trình.');
      setPreview(null);
      await load();
    } catch (error) {
      toast.error(errorText(error, 'Không đổi được trạng thái.'));
    }
  };

  const grant = async () => {
    try {
      const result = await grantPromotion(id);
      toast.success(`Đã phát ${result.issued} voucher cho ${result.eligibleEnterprises} doanh nghiệp đủ điều kiện.`);
      if (result.stoppedByQuotaOrBudget) toast('Đã dừng vì hết tổng số voucher hoặc ngân sách.', { icon: <WarningCircle size={20} weight="fill" className="text-amber-500" /> });
      await load();
    } catch (error) {
      toast.error(errorText(error, 'Không phát được voucher.'));
    }
  };

  const remove = async () => {
    try {
      await deletePromotion(id);
      toast.success('Đã xoá bản nháp.');
      router.push('/admin/promotions');
    } catch (error) {
      toast.error(errorText(error, 'Không xoá được chương trình.'));
    }
  };

  const showPreview = () => run(async () => {
    try {
      setPreview(await previewPromotion(id));
    } catch (error) {
      toast.error(errorText(error, 'Không xem trước được.'));
    }
  });

  const revoke = async (voucher: PromotionVoucher) => {
    try {
      await revokePromotionVoucher(voucher.id);
      toast.success('Đã thu hồi voucher.');
      await load();
    } catch (error) {
      toast.error(errorText(error, 'Không thu hồi được voucher.'));
    }
  };

  if (!campaign) {
    return <div className="p-6 text-slate-500">Đang tải dữ liệu…</div>;
  }

  const actions = availableActions(campaign);
  const monthly = campaign.triggerType === 'MONTHLY_LOYALTY';
  const buttonClass = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-60';

  return (
    <PageLayout
      variant="admin"
      title={campaign.name}
      description={TRIGGER_LABELS[campaign.triggerType]}
      contentClassName="space-y-6"
      eyebrow={
        <Link href="/admin/promotions" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
          <ArrowLeft size={14} /> Danh sách khuyến mãi
        </Link>
      }
      badge={
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[campaign.status]}`}>
          {STATUS_LABELS[campaign.status]}
        </span>
      }
      actions={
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
            <button type="button" disabled={busy} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
              onClick={() => setConfirmRequest({
                title: campaign.status === 'PAUSED' ? 'Kích hoạt lại chương trình?' : 'Kích hoạt chương trình?',
                description: campaign.triggerType === 'ORDER_MILESTONE' && campaign.status === 'DRAFT'
                  ? 'Doanh nghiệp đã đạt mốc đơn hàng sẽ nhận voucher ngay khi kích hoạt.'
                  : `Chương trình sẽ ${campaign.status === 'PAUSED' ? 'tiếp tục' : 'bắt đầu'} phát voucher cho doanh nghiệp đủ điều kiện.`,
                confirmLabel: 'Kích hoạt',
                pendingLabel: 'Đang kích hoạt…',
                tone: 'success',
                icon: <Play size={22} weight="fill" />,
                task: () => changeStatus('activate'),
              })}>
              <Play size={16} /> Kích hoạt
            </button>
          )}
          {actions.grant && (
            <button type="button" disabled={busy} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
              onClick={() => setConfirmRequest({
                title: 'Phát voucher ngay?',
                description: preview
                  ? <>Mỗi doanh nghiệp đủ điều kiện nhận một voucher — hiện có <strong>{preview.eligibleEnterprises}</strong> doanh nghiệp,
                      chi phí tối đa ước tính <strong>{formatVnd(preview.estimatedMaxCost)}</strong>.</>
                  : 'Mỗi doanh nghiệp đủ điều kiện sẽ nhận một voucher. Bấm "Xem trước" để biết số lượng và chi phí ước tính.',
                confirmLabel: 'Phát ngay',
                pendingLabel: 'Đang phát…',
                tone: 'primary',
                icon: <Lightning size={22} weight="fill" />,
                task: grant,
              })}>
              <Lightning size={16} /> Phát ngay
            </button>
          )}
          {actions.pause && (
            <button type="button" disabled={busy} className={`${buttonClass} border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
              onClick={() => setConfirmRequest({
                title: 'Tạm dừng chương trình?',
                description: 'Không phát thêm voucher cho tới khi kích hoạt lại. Voucher đã phát vẫn dùng được tới hạn.',
                confirmLabel: 'Tạm dừng',
                pendingLabel: 'Đang tạm dừng…',
                tone: 'warning',
                icon: <Pause size={22} weight="fill" />,
                task: () => changeStatus('pause'),
              })}>
              <Pause size={16} /> Tạm dừng
            </button>
          )}
          {actions.end && (
            <button type="button" disabled={busy} className={`${buttonClass} border border-slate-300 text-red-700 hover:bg-slate-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-slate-800`}
              onClick={() => setConfirmRequest({
                title: 'Kết thúc chương trình?',
                description: 'Không phát thêm voucher nữa và không thể kích hoạt lại. Voucher đã phát vẫn dùng được tới hạn.',
                confirmLabel: 'Kết thúc',
                pendingLabel: 'Đang kết thúc…',
                tone: 'danger',
                icon: <StopCircle size={22} weight="fill" />,
                task: () => changeStatus('end'),
              })}>
              <StopCircle size={16} /> Kết thúc
            </button>
          )}
          {actions.remove && (
            <button type="button" disabled={busy} className={`${buttonClass} text-rose-700 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-rose-400`}
              onClick={() => setConfirmRequest({
                title: 'Xoá bản nháp?',
                description: <>Bản nháp <strong>{campaign.name}</strong> sẽ bị xoá vĩnh viễn.</>,
                confirmLabel: 'Xoá nháp',
                pendingLabel: 'Đang xoá…',
                tone: 'danger',
                icon: <Trash size={22} weight="fill" />,
                task: remove,
              })}>
              <Trash size={16} /> Xoá nháp
            </button>
          )}
        </div>
      }
    >
      {campaign.description && <p className="mt-2 max-w-2xl text-sm text-slate-700 dark:text-slate-300">{campaign.description}</p>}

      {preview && (
        <div className="rounded-lg bg-white px-4 py-3 text-sm text-blue-900 dark:bg-slate-900 dark:text-blue-200 border border-slate-200 dark:border-slate-700" aria-live="polite">
          Hiện có <strong>{preview.eligibleEnterprises}</strong> doanh nghiệp đủ điều kiện nhận thêm{' '}
          <strong>{preview.vouchersToIssue}</strong> voucher — chi phí tối đa ước tính <strong>{formatVnd(preview.estimatedMaxCost)}</strong>.
          {preview.quotaRemaining != null && ` Còn ${preview.quotaRemaining} voucher trong tổng số.`}
          {preview.budgetRemaining != null && ` Ngân sách còn ${formatVnd(preview.budgetRemaining)}.`}
        </div>
      )}

      <StatStrip label="Số liệu chương trình" columns={5}>
        <StatItem
          label="Đã phát"
          value={campaign.issuedCount}
          unit={campaign.totalQuota == null ? "voucher, không giới hạn" : `/ ${campaign.totalQuota} voucher`}
          notes={[{ text: `${campaign.enterpriseCount} doanh nghiệp` }]}
        />
        <StatItem label="Đã dùng" value={campaign.usedCount} unit="voucher" notes={[{ text: `Giảm thực tế ${formatVnd(campaign.usedAmount)}` }]} />
        <StatItem label="Còn hiệu lực" value={campaign.availableCount} unit="voucher" />
        <StatItem label="Đã thu hồi" value={campaign.revokedCount} unit="voucher" />
        <StatItem
          label="Ngân sách đã dùng"
          value={formatVnd(campaign.issuedValue)}
          unit={campaign.budgetAmount == null ? "không giới hạn" : `/ ${formatVnd(campaign.budgetAmount)}`}
          notes={[{ text: "Tính theo mức giảm tối đa đã phát" }]}
        />
      </StatStrip>

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2">
        <div><div className="text-xs font-semibold text-slate-500">Điều kiện nhận</div><div className="mt-1">{conditionSummary(campaign)}</div>
          {campaign.minCountedBaseFee > 0 && <div className="mt-1 text-xs text-slate-500">Chỉ tính đơn có cước gốc từ {formatVnd(campaign.minCountedBaseFee)}</div>}
        </div>
        <div><div className="text-xs font-semibold text-slate-500">Phần thưởng</div><div className="mt-1">{discountSummary(campaign)}</div>
          <div className="mt-1 text-xs text-slate-500">
            {campaign.minOrderBaseFee > 0 && `Đơn có cước gốc từ ${formatVnd(campaign.minOrderBaseFee)} · `}
            {campaign.serviceTypes.length ? `Dịch vụ: ${campaign.serviceTypes.map((s) => SERVICE_LABELS[s] ?? s).join(', ')}` : 'Mọi dịch vụ'}
          </div>
        </div>
        <div><div className="text-xs font-semibold text-slate-500">Thời gian</div>
          <div className="mt-1">{formatDateTime(campaign.startsAt)} → {campaign.endsAt ? formatDateTime(campaign.endsAt) : 'không thời hạn'}</div>
        </div>
        <div><div className="text-xs font-semibold text-slate-500">Hạn dùng voucher</div>
          <div className="mt-1">{campaign.voucherValidDays} ngày kể từ lúc phát
            {campaign.voucherExpiresAt && `, chậm nhất ${formatDateTime(campaign.voucherExpiresAt)}`}</div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-bold dark:border-slate-800">Voucher đã phát ({vouchers.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 dark:bg-slate-800/50 dark:text-slate-400">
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
                    <td className="px-5 py-3 text-right text-xs font-semibold text-blue-700 dark:text-blue-400">{voucherDiscount(v)}</td>
                    <td className="px-5 py-3 text-xs">{formatDateTime(v.issuedAt)}</td>
                    <td className="px-5 py-3 text-xs">{formatDateTime(v.expiresAt)}</td>
                    <td className="px-5 py-3 text-xs">{VOUCHER_STATUS_LABELS[status] ?? status}</td>
                    <td className="px-5 py-3 text-xs">
                      {v.usedOrderCode ? <><span className="font-mono">{v.usedOrderCode}</span>
                        {v.appliedAmount != null && <div className="text-slate-500">−{formatVnd(v.appliedAmount)}</div>}</> : '—'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {status === 'AVAILABLE' && (
                        <button type="button" disabled={busy}
                          onClick={() => setConfirmRequest({
                            title: 'Thu hồi voucher?',
                            description: <>Voucher <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{v.code}</span> ({voucherDiscount(v)}) sẽ bị thu hồi — doanh nghiệp không dùng được nữa.</>,
                            confirmLabel: 'Thu hồi',
                            pendingLabel: 'Đang thu hồi…',
                            tone: 'danger',
                            icon: <Prohibit size={22} weight="bold" />,
                            task: () => revoke(v),
                          })}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-slate-50 disabled:opacity-60 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-rose-400">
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

      <ConfirmModal
        isOpen={confirmRequest !== null}
        title={confirmRequest?.title ?? ''}
        description={confirmRequest?.description}
        confirmLabel={confirmRequest?.confirmLabel ?? ''}
        pendingLabel={confirmRequest?.pendingLabel}
        tone={confirmRequest?.tone}
        icon={confirmRequest?.icon}
        isPending={busy}
        onClose={() => setConfirmRequest(null)}
        onConfirm={confirmAndRun}
      />

      {editing && (monthly ? (
        <MonthlyLoyaltyFormModal campaign={campaign} onClose={() => setEditing(false)}
          onSaved={(saved) => { setEditing(false); setCampaign(saved); }} />
      ) : (
        <PromotionFormModal campaign={campaign} onClose={() => setEditing(false)}
          onSaved={(saved) => { setEditing(false); setCampaign(saved); }} />
      ))}
    </PageLayout>
  );
}

export default function PromotionDetailPage() {
  return (
    <AuthGuard roles={['SUPER_ADMIN']}>
      <PromotionDetail />
    </AuthGuard>
  );
}
