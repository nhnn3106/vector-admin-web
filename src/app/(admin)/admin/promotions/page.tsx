'use client';

import { PageLayout } from '../../../../components/layout/PageLayout';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { ArrowClockwise, Plus } from '@phosphor-icons/react';
import { AuthGuard } from '../../../../components/auth/AuthGuard';
import PromotionFormModal from '../../../../components/promotions/PromotionFormModal';
import {
  STATUS_LABELS,
  STATUS_STYLES,
  TRIGGER_LABELS,
  budgetSummary,
  conditionSummary,
  discountSummary,
  fetchPromotions,
  formatDateTime,
  formatVnd,
  quotaSummary,
  type PromotionCampaign,
  type PromotionStatus,
} from '../../../../lib/promotions';
import { tr } from '@/i18n/runtime';

const FILTERS: (PromotionStatus | 'ALL')[] = ['ALL', 'ACTIVE', 'DRAFT', 'PAUSED', 'ENDED'];

function PromotionsContent() {
  const [filter, setFilter] = useState<PromotionStatus | 'ALL'>('ALL');
  const [campaigns, setCampaigns] = useState<PromotionCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCampaigns(await fetchPromotions(filter));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('lib.promotions.listFailed'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <PageLayout
      variant="admin"
      title={tr('adminPromotions.title')}
      description={tr('adminPromotions.description')}
      contentClassName="space-y-6"
      actions={
        <div className="flex gap-2">
          <button type="button" onClick={load} aria-label={tr('common.actions.refresh')}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <ArrowClockwise size={18} />
          </button>
          <button type="button" onClick={() => setCreating(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            <Plus size={16} /> {tr('adminPromotions.create')}
          </button>
        </div>
      }
    >

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={tr('adminPromotions.filterAria')}>
        {FILTERS.map((item) => (
          <button key={item} type="button" role="tab" aria-selected={filter === item} onClick={() => setFilter(item)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
              filter === item
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}>
            {item === 'ALL' ? tr('common.all') : STATUS_LABELS[item]}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">{tr('adminPromotions.col.campaign')}</th>
                <th className="px-5 py-3">{tr('adminPromotions.col.condition')}</th>
                <th className="px-5 py-3">{tr('adminPromotions.col.reward')}</th>
                <th className="px-5 py-3">{tr('adminPromotions.col.time')}</th>
                <th className="px-5 py-3 text-right">{tr('adminPromotions.col.issued')}</th>
                <th className="px-5 py-3 text-right">{tr('adminPromotions.col.used')}</th>
                <th className="px-5 py-3 text-right">{tr('adminPromotions.col.budget')}</th>
                <th className="px-5 py-3">{tr('adminPromotions.col.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-500">{tr('common.state.loadingData')}</td></tr>
              ) : campaigns.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-500">{tr('adminPromotions.empty')}</td></tr>
              ) : (
                campaigns.map((c) => (
                  <tr key={c.id} className="align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-4">
                      <Link href={`/admin/promotions/${c.id}`} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
                        {c.name}
                      </Link>
                      <div className="mt-0.5 text-xs text-slate-500">{TRIGGER_LABELS[c.triggerType]}</div>
                    </td>
                    <td className="max-w-xs px-5 py-4 text-xs text-slate-700 dark:text-slate-300">{conditionSummary(c)}</td>
                    <td className="px-5 py-4 text-xs font-medium text-blue-700 dark:text-blue-400">{discountSummary(c)}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600 dark:text-slate-400">
                      {formatDateTime(c.startsAt)}
                      <br />→ {c.endsAt ? formatDateTime(c.endsAt) : tr('adminPromotions.noEnd')}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-xs">{quotaSummary(c)}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-xs">
                      {c.usedCount}
                      <div className="text-slate-500">{formatVnd(c.usedAmount)}</div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-xs">{budgetSummary(c)}</td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[c.status]}`}>
                        {STATUS_LABELS[c.status]}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {creating && (
        <PromotionFormModal
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            load();
          }}
        />
      )}
    </PageLayout>
  );
}

export default function PromotionsPage() {
  return (
    <AuthGuard roles={['SUPER_ADMIN']}>
      <PromotionsContent />
    </AuthGuard>
  );
}
