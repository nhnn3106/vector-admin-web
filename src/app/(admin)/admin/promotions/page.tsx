'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { ArrowClockwise, Gift, Plus } from '@phosphor-icons/react';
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
      toast.error(error instanceof Error ? error.message : 'Không tải được danh sách khuyến mãi.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Gift className="h-8 w-8 text-pink-500" />
            Khuyến mãi &amp; Voucher
          </h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            Tạo chương trình phát voucher cho doanh nghiệp theo số đơn hoàn thành, hạng thành viên hoặc phát hàng loạt.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={load} aria-label="Làm mới"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <ArrowClockwise size={18} />
          </button>
          <button type="button" onClick={() => setCreating(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            <Plus size={16} /> Tạo chương trình
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo trạng thái">
        {FILTERS.map((item) => (
          <button key={item} type="button" role="tab" aria-selected={filter === item} onClick={() => setFilter(item)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
              filter === item
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}>
            {item === 'ALL' ? 'Tất cả' : STATUS_LABELS[item]}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Chương trình</th>
                <th className="px-5 py-3">Điều kiện</th>
                <th className="px-5 py-3">Phần thưởng</th>
                <th className="px-5 py-3">Thời gian</th>
                <th className="px-5 py-3 text-right">Đã phát</th>
                <th className="px-5 py-3 text-right">Đã dùng</th>
                <th className="px-5 py-3 text-right">Ngân sách</th>
                <th className="px-5 py-3">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-500">Đang tải dữ liệu…</td></tr>
              ) : campaigns.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-500">Chưa có chương trình nào.</td></tr>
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
                    <td className="px-5 py-4 text-xs font-medium text-pink-600 dark:text-pink-400">{discountSummary(c)}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600 dark:text-slate-400">
                      {formatDateTime(c.startsAt)}
                      <br />→ {c.endsAt ? formatDateTime(c.endsAt) : 'không thời hạn'}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-xs">{quotaSummary(c)}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-xs">
                      {c.usedCount}
                      <div className="text-slate-500">{formatVnd(c.usedAmount)}</div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-xs">{budgetSummary(c)}</td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[c.status]}`}>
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
    </div>
  );
}

export default function PromotionsPage() {
  return (
    <AuthGuard roles={['SUPER_ADMIN']}>
      <PromotionsContent />
    </AuthGuard>
  );
}
