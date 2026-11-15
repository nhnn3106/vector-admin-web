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
import { tr } from '@/i18n/runtime';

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
    ? tr('adminPromoDetail.rateCap', { rate: formatRate(v.discountRate), max: formatVnd(v.voucherAmount) })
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
      toast.error(errorText(error, tr('lib.promotions.loadFailed')));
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
      toast.success(action === 'activate' ? tr('adminPromoDetail.activated') : action === 'pause' ? tr('adminPromoDetail.paused') : tr('adminPromoDetail.ended'));
      setPreview(null);
      await load();
    } catch (error) {
      toast.error(errorText(error, tr('lib.promotions.statusFailed')));
    }
  };

  const grant = async () => {
    try {
      const result = await grantPromotion(id);
      toast.success(tr('adminPromoDetail.granted', { issued: result.issued, eligible: result.eligibleEnterprises }));
      if (result.stoppedByQuotaOrBudget) toast(tr('adminPromoDetail.stopped'), { icon: <WarningCircle size={20} weight="fill" className="text-amber-500" /> });
      await load();
    } catch (error) {
      toast.error(errorText(error, tr('lib.promotions.grantFailed')));
    }
  };

  const remove = async () => {
    try {
      await deletePromotion(id);
      toast.success(tr('adminPromoDetail.draftDeleted'));
      router.push('/admin/promotions');
    } catch (error) {
      toast.error(errorText(error, tr('lib.promotions.deleteFailed')));
    }
  };

  const showPreview = () => run(async () => {
    try {
      setPreview(await previewPromotion(id));
    } catch (error) {
      toast.error(errorText(error, tr('lib.promotions.previewFailed')));
    }
  });

  const revoke = async (voucher: PromotionVoucher) => {
    try {
      await revokePromotionVoucher(voucher.id);
      toast.success(tr('adminPromoDetail.revoked'));
      await load();
    } catch (error) {
      toast.error(errorText(error, tr('lib.promotions.revokeFailed')));
    }
  };

  if (!campaign) {
    return <div className="p-6 text-slate-500">{tr('common.state.loadingData')}</div>;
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
          <ArrowLeft size={14} /> {tr('adminPromoDetail.backToList')}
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
              <PencilSimple size={16} /> {tr('common.actions.edit')}
            </button>
          )}
          {!monthly && campaign.status !== 'ENDED' && (
            <button type="button" disabled={busy} onClick={showPreview}
              className={`${buttonClass} border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}>
              <Eye size={16} /> {tr('promoForm.preview')}
            </button>
          )}
          {actions.activate && (
            <button type="button" disabled={busy} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
              onClick={() => setConfirmRequest({
                title: campaign.status === 'PAUSED' ? tr('adminPromoDetail.resumeTitle') : tr('adminPromoDetail.activateTitle'),
                description: campaign.triggerType === 'ORDER_MILESTONE' && campaign.status === 'DRAFT'
                  ? tr('adminPromoDetail.activateMilestone')
                  : tr(campaign.status === 'PAUSED' ? 'adminPromoDetail.resumeBody' : 'adminPromoDetail.activateBody'),
                confirmLabel: tr('adminPromoDetail.activate'),
                pendingLabel: tr('adminPromoDetail.activating'),
                tone: 'success',
                icon: <Play size={22} weight="fill" />,
                task: () => changeStatus('activate'),
              })}>
              <Play size={16} /> {tr('adminPromoDetail.activate')}
            </button>
          )}
          {actions.grant && (
            <button type="button" disabled={busy} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
              onClick={() => setConfirmRequest({
                title: tr('adminPromoDetail.grantTitle'),
                description: preview
                  ? tr.rich('adminPromoDetail.grantPreview', { eligible: preview.eligibleEnterprises, cost: formatVnd(preview.estimatedMaxCost), b: (chunks) => <strong>{chunks}</strong> })
                      
                  : tr('adminPromoDetail.grantBody'),
                confirmLabel: tr('adminPromoDetail.grant'),
                pendingLabel: tr('adminPromoDetail.granting'),
                tone: 'primary',
                icon: <Lightning size={22} weight="fill" />,
                task: grant,
              })}>
              <Lightning size={16} /> {tr('adminPromoDetail.grant')}
            </button>
          )}
          {actions.pause && (
            <button type="button" disabled={busy} className={`${buttonClass} border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
              onClick={() => setConfirmRequest({
                title: tr('adminPromoDetail.pauseTitle'),
                description: tr('adminPromoDetail.pauseBody'),
                confirmLabel: tr('adminPromoDetail.pause'),
                pendingLabel: tr('adminPromoDetail.pausing'),
                tone: 'warning',
                icon: <Pause size={22} weight="fill" />,
                task: () => changeStatus('pause'),
              })}>
              <Pause size={16} /> {tr('adminPromoDetail.pause')}
            </button>
          )}
          {actions.end && (
            <button type="button" disabled={busy} className={`${buttonClass} border border-slate-300 text-red-700 hover:bg-slate-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-slate-800`}
              onClick={() => setConfirmRequest({
                title: tr('adminPromoDetail.endTitle'),
                description: tr('adminPromoDetail.endBody'),
                confirmLabel: tr('adminPromoDetail.end'),
                pendingLabel: tr('adminPromoDetail.ending'),
                tone: 'danger',
                icon: <StopCircle size={22} weight="fill" />,
                task: () => changeStatus('end'),
              })}>
              <StopCircle size={16} /> {tr('adminPromoDetail.end')}
            </button>
          )}
          {actions.remove && (
            <button type="button" disabled={busy} className={`${buttonClass} text-rose-700 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-rose-400`}
              onClick={() => setConfirmRequest({
                title: tr('adminPromoDetail.deleteTitle'),
                description: tr.rich('adminPromoDetail.deleteBody', { name: campaign.name, b: (chunks) => <strong>{chunks}</strong> }),
                confirmLabel: tr('adminPromoDetail.deleteDraft'),
                pendingLabel: tr('adminPromoDetail.deleting'),
                tone: 'danger',
                icon: <Trash size={22} weight="fill" />,
                task: remove,
              })}>
              <Trash size={16} /> {tr('adminPromoDetail.deleteDraft')}
            </button>
          )}
        </div>
      }
    >
      {campaign.description && <p className="mt-2 max-w-2xl text-sm text-slate-700 dark:text-slate-300">{campaign.description}</p>}

      {preview && (
        <div className="rounded-lg bg-white px-4 py-3 text-sm text-blue-900 dark:bg-slate-900 dark:text-blue-200 border border-slate-200 dark:border-slate-700" aria-live="polite">
          {tr.rich('adminPromoDetail.previewSummary', { eligible: preview.eligibleEnterprises, vouchers: preview.vouchersToIssue, cost: formatVnd(preview.estimatedMaxCost), b: (chunks) => <strong>{chunks}</strong> })}
          
          {preview.quotaRemaining != null && tr('adminPromoDetail.quotaLeft', { count: preview.quotaRemaining })}
          {preview.budgetRemaining != null && tr('adminPromoDetail.budgetLeft', { amount: formatVnd(preview.budgetRemaining) })}
        </div>
      )}

      <StatStrip label={tr('adminPromoDetail.statsLabel')} columns={5}>
        <StatItem
          label={tr('adminPromotions.col.issued')}
          value={campaign.issuedCount}
          unit={campaign.totalQuota == null ? tr('adminPromoDetail.unlimitedVouchers') : tr('adminPromoDetail.ofQuota', { total: campaign.totalQuota })}
          notes={[{ text: tr('adminPromoDetail.enterprises', { count: campaign.enterpriseCount }) }]}
        />
        <StatItem label={tr('adminPromotions.col.used')} value={campaign.usedCount} unit="voucher" notes={[{ text: tr('adminPromoDetail.actualDiscount', { amount: formatVnd(campaign.usedAmount) }) }]} />
        <StatItem label={tr('adminPromoDetail.stillValid')} value={campaign.availableCount} unit="voucher" />
        <StatItem label={tr('lib.promotions.voucherStatus.REVOKED')} value={campaign.revokedCount} unit="voucher" />
        <StatItem
          label={tr('adminPromoDetail.budgetUsed')}
          value={formatVnd(campaign.issuedValue)}
          unit={campaign.budgetAmount == null ? tr('lib.promotions.unlimited') : `/ ${formatVnd(campaign.budgetAmount)}`}
          notes={[{ text: tr('adminPromoDetail.budgetNote') }]}
        />
      </StatStrip>

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2">
        <div><div className="text-xs font-semibold text-slate-500">{tr('promoForm.section.conditions')}</div><div className="mt-1">{conditionSummary(campaign)}</div>
          {campaign.minCountedBaseFee > 0 && <div className="mt-1 text-xs text-slate-500">{tr('adminPromoDetail.countedFrom', { amount: formatVnd(campaign.minCountedBaseFee) })}</div>}
        </div>
        <div><div className="text-xs font-semibold text-slate-500">{tr('promoForm.section.reward')}</div><div className="mt-1">{discountSummary(campaign)}</div>
          <div className="mt-1 text-xs text-slate-500">
            {campaign.minOrderBaseFee > 0 && tr('adminPromoDetail.minOrderFee', { amount: formatVnd(campaign.minOrderBaseFee) })}
            {campaign.serviceTypes.length ? tr('adminPromoDetail.services', { list: campaign.serviceTypes.map((s) => SERVICE_LABELS[s] ?? s).join(', ') }) : tr('adminPromoDetail.allServices')}
          </div>
        </div>
        <div><div className="text-xs font-semibold text-slate-500">{tr('promoForm.section.time')}</div>
          <div className="mt-1">{formatDateTime(campaign.startsAt)} → {campaign.endsAt ? formatDateTime(campaign.endsAt) : tr('adminPromotions.noEnd')}</div>
        </div>
        <div><div className="text-xs font-semibold text-slate-500">{tr('adminPromoDetail.voucherValidity')}</div>
          <div className="mt-1">{tr('adminPromoDetail.validDays', { days: campaign.voucherValidDays })}
            {campaign.voucherExpiresAt && tr('adminPromoDetail.latest', { date: formatDateTime(campaign.voucherExpiresAt) })}</div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-bold dark:border-slate-800">{tr('adminPromoDetail.issuedTitle', { count: vouchers.length })}</h2>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">{tr('adminPromoDetail.col.code')}</th>
                <th className="px-5 py-3">{tr('enums.role.BUSINESS')}</th>
                <th className="px-5 py-3 text-right">{tr('adminPromoDetail.col.discount')}</th>
                <th className="px-5 py-3">{tr('adminPromoDetail.col.issuedAt')}</th>
                <th className="px-5 py-3">{tr('adminPromoDetail.col.expires')}</th>
                <th className="px-5 py-3">{tr('adminPromotions.col.status')}</th>
                <th className="px-5 py-3">{tr('adminPromoDetail.col.usedOrder')}</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {vouchers.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-500">{tr('adminPromoDetail.noVouchers')}</td></tr>
              ) : vouchers.map((v) => {
                const expired = v.status === 'AVAILABLE' && new Date(v.expiresAt).getTime() <= Date.now();
                const status = expired ? 'EXPIRED' : v.status;
                return (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-3 font-mono text-xs font-semibold">{v.code}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-400" title={v.enterpriseId}>
                      {v.enterpriseId.slice(0, 8)}…
                      {v.deliveredOrderCount != null && <div className="font-sans text-slate-500">{tr('adminPromoDetail.orders', { count: v.deliveredOrderCount })}</div>}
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
                            title: tr('adminPromoDetail.revokeTitle'),
                            description: tr.rich('adminPromoDetail.revokeBody', { code: v.code, discount: voucherDiscount(v), mono: (chunks) => <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{chunks}</span> }),
                            confirmLabel: tr('adminPromoDetail.revoke'),
                            pendingLabel: tr('adminPromoDetail.revoking'),
                            tone: 'danger',
                            icon: <Prohibit size={22} weight="bold" />,
                            task: () => revoke(v),
                          })}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-slate-50 disabled:opacity-60 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-rose-400">
                          <Prohibit size={14} /> {tr('adminPromoDetail.revoke')}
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
