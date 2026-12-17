'use client';

import React from 'react';
import { tr } from '@/i18n/runtime';
import type { ClaimStatus } from '../../lib/parcelClaims';

const TONE: Record<ClaimStatus, string> = {
  AWAITING_BUSINESS: 'bg-amber-50 text-amber-700 border-amber-200',
  OPEN: 'bg-blue-50 text-blue-700 border-blue-200',
  UNDER_REVIEW: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  NEED_INFO: 'bg-orange-50 text-orange-700 border-orange-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  APPROVED_PLATFORM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  DISMISSED: 'bg-slate-100 text-slate-600 border-slate-200',
};

/** Cùng một trạng thái đọc khác nhau theo người xem: "Chờ bạn xác nhận" chỉ đúng với DN. */
export function ClaimBadge({ status, audience = 'business' }: { status: ClaimStatus; audience?: 'business' | 'admin' }) {
  const label = audience === 'admin' && status === 'AWAITING_BUSINESS'
    ? tr('claims.statusAdmin.AWAITING_BUSINESS')
    : tr(`claims.status.${status}`);
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${TONE[status] ?? TONE.DISMISSED}`}>
      {label}
    </span>
  );
}
