'use client';

import React, { useEffect, useState } from 'react';
import { Award, Loader2 } from 'lucide-react';
import { EnterpriseTier, fetchMyEnterpriseTier, formatPercent, TIER_STYLE } from '../../lib/membership';

/**
 * Hạng thành viên của doanh nghiệp: xét lại mỗi tuần theo số đơn giao thành
 * công trong 30 ngày; hạng càng cao càng được giảm cước.
 */
export function MembershipTierCard() {
  const [tier, setTier] = useState<EnterpriseTier | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    fetchMyEnterpriseTier()
      .then((result) => {
        if (isCurrent) setTier(result);
      })
      .catch((err) => {
        if (isCurrent) setError(err.message || 'Không tải được hạng thành viên.');
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  if (error) {
    return (
      <div className="bg-surface-main rounded-2xl border border-border-strong/60 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-muted">Hạng thành viên</p>
        <p className="mt-2 text-sm text-red-600">{error}</p>
      </div>
    );
  }

  if (!tier) {
    return (
      <div className="bg-surface-main rounded-2xl border border-border-strong/60 p-5 flex items-center gap-2 text-sm text-slate-muted">
        <Loader2 size={16} className="animate-spin" /> Đang tải hạng thành viên...
      </div>
    );
  }

  const style = TIER_STYLE[tier.tier];
  const next = tier.nextTier;
  const progress = next
    ? Math.min(100, Math.round((tier.deliveredOrders / Math.max(1, next.minDeliveredOrders)) * 100))
    : 100;
  const remaining = next ? Math.max(0, next.minDeliveredOrders - tier.deliveredOrders) : 0;

  return (
    <div className="bg-surface-main rounded-2xl border border-border-strong/60 p-5">
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${style.badge}`}>
          <Award size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-muted">Hạng thành viên</p>
            <span className={`inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full border ${style.badge}`}>
              {tier.tierLabel}
            </span>
          </div>
          <p className="mt-1 text-sm font-bold text-slate-heading">
            {tier.discountRate > 0
              ? `Giảm ${formatPercent(tier.discountRate)} cước cho mọi đơn`
              : 'Chưa có ưu đãi cước'}
          </p>
          <p className="text-xs text-slate-muted mt-0.5">
            {tier.deliveredOrders.toLocaleString('vi-VN')} đơn giao thành công trong {tier.windowDays} ngày gần nhất
          </p>
        </div>
      </div>

      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full transition-all duration-500 ${style.accent}`} style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-xs text-slate-muted">
          {next
            ? `Còn ${remaining.toLocaleString('vi-VN')} đơn nữa để lên hạng ${next.tierLabel} (giảm ${formatPercent(next.discountRate)} cước).`
            : 'Bạn đang ở hạng cao nhất.'}
          {' '}
          {tier.evaluatedAt
            ? `Hạng được xét lại mỗi tuần — lần gần nhất ${new Date(tier.evaluatedAt).toLocaleDateString('vi-VN')}.`
            : 'Hạng được xét lại mỗi tuần.'}
        </p>
      </div>
    </div>
  );
}
