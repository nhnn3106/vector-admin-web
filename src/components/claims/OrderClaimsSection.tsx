'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { AlertTriangle } from 'lucide-react';
import { tr } from '@/i18n/runtime';
import { dismissClaim, fetchOrderClaims, type ParcelClaim } from '../../lib/parcelClaims';
import { ClaimBadge } from './ClaimBadge';
import { ReportMissingDialog, claimableUnits } from './ReportMissingDialog';

const REPORT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Khối "Báo thiếu kiện" trong chi tiết đơn của doanh nghiệp. */
export function OrderClaimsSection({ order }: { order: any }) {
  const [claims, setClaims] = useState<ParcelClaim[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    if (!order?.id) return;
    fetchOrderClaims(order.id).then(setClaims).catch(() => setClaims([]));
  }, [order?.id]);

  useEffect(load, [load]);

  const units = claimableUnits(order);
  const deliveredAt = order?.deliveredAt ? new Date(order.deliveredAt).getTime() : null;
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const withinWindow =
    (deliveredAt !== null && now - deliveredAt <= REPORT_WINDOW_MS) ||
    units.some((unit) => unit.status === 'CANCELED');
  const busyClaim = claims.find((claim) => claim.status !== 'AWAITING_BUSINESS' && ['OPEN', 'UNDER_REVIEW', 'NEED_INFO'].includes(claim.status));
  const awaiting = claims.find((claim) => claim.status === 'AWAITING_BUSINESS');
  const canReport = units.length > 0 && withinWindow && !busyClaim;

  if (!canReport && claims.length === 0) return null;

  return (
    <div className="rounded-2xl border border-red-100 bg-red-50/40 p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold text-slate-heading">
          <AlertTriangle className="h-5 w-5 text-red-500" /> {tr('claims.reportTitle')}
        </h3>
        {canReport && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            {awaiting ? tr('claims.confirmRecipient') : tr('claims.reportButton')}
          </button>
        )}
      </div>

      {awaiting && (
        <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <div>
            <p className="font-semibold">{tr('claims.recipientPending')}</p>
            {awaiting.description && <p className="mt-1 whitespace-pre-line">{awaiting.description}</p>}
          </div>
          <button
            type="button"
            className="shrink-0 rounded-lg px-3 py-1 font-semibold hover:bg-amber-100"
            onClick={async () => {
              try {
                await dismissClaim(awaiting.id);
                load();
              } catch (error: any) {
                toast.error(error.message);
              }
            }}
          >
            {tr('claims.dismiss')}
          </button>
        </div>
      )}

      {claims.filter((claim) => claim.status !== 'AWAITING_BUSINESS').length > 0 && (
        <ul className="mt-3 space-y-2">
          {claims
            .filter((claim) => claim.status !== 'AWAITING_BUSINESS')
            .map((claim) => (
              <li key={claim.id}>
                <Link
                  href={`/dashboard/claims?id=${claim.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 text-sm hover:bg-slate-50"
                >
                  <span className="font-semibold text-slate-900">
                    {claim.claimCode} · {claim.units.length} {tr('claims.col.units').toLowerCase()}
                  </span>
                  <ClaimBadge status={claim.status} />
                </Link>
              </li>
            ))}
        </ul>
      )}

      {open && <ReportMissingDialog order={order} onClose={() => setOpen(false)} onCreated={load} />}
    </div>
  );
}
