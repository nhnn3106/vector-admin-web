'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X, Image as ImageIcon } from '@phosphor-icons/react';
import { PageLayout } from '../../../../components/layout/PageLayout';
import { ClaimBadge } from '../../../../components/claims/ClaimBadge';
import { ClaimDetailPanel } from '../../../../components/claims/ClaimDetailPanel';
import {
  SANCTIONS,
  SANCTION_LOCK_DAYS,
  decideClaim,
  fetchAdminClaim,
  fetchAdminClaims,
  requestClaimInfo,
  startClaimReview,
  type ClaimOutcome,
  type DriverSanction,
  type ParcelClaim,
} from '../../../../lib/parcelClaims';
import { fetchDriverUserId, lockAdminUser } from '../../../../lib/adminUsers';
import { getEvidenceViewUrl } from '../../../../lib/evidenceViewUrl';
import { formatVnd } from '../../../../lib/money';
import { tr, dateLocale } from '@/i18n/runtime';

const FILTERS = ['PENDING', 'ALL', 'APPROVED', 'REJECTED'] as const;
const OUTCOMES: ClaimOutcome[] = ['DRIVER_FAULT', 'PLATFORM', 'REJECTED'];

export default function AdminClaimsPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('PENDING');
  const [claims, setClaims] = useState<ParcelClaim[] | null>(null);
  const [selected, setSelected] = useState<ParcelClaim | null>(null);

  const load = useCallback(() => {
    fetchAdminClaims(filter).then(setClaims).catch((error) => {
      toast.error(error.message);
      setClaims([]);
    });
  }, [filter]);

  useEffect(load, [load]);

  const open = (id: string) => fetchAdminClaim(id).then(setSelected).catch((error) => toast.error(error.message));

  return (
    <PageLayout variant="admin" title={tr('claims.adminTitle')} description={tr('claims.adminDescription')}>
      <div className="mb-4 flex gap-2">
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
              filter === value
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
            }`}
          >
            {tr(`claims.filter.${value}`)}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
            <tr>
              <th className="px-4 py-3">{tr('claims.col.code')}</th>
              <th className="px-4 py-3">{tr('claims.col.order')}</th>
              <th className="px-4 py-3">{tr('claims.col.source')}</th>
              <th className="px-4 py-3 text-right">{tr('claims.col.units')}</th>
              <th className="px-4 py-3 text-right">{tr('claims.col.amount')}</th>
              <th className="px-4 py-3">{tr('claims.col.status')}</th>
              <th className="px-4 py-3">{tr('claims.col.createdAt')}</th>
            </tr>
          </thead>
          <tbody>
            {claims?.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  {tr('claims.empty')}
                </td>
              </tr>
            )}
            {claims?.map((claim) => (
              <tr
                key={claim.id}
                onClick={() => open(claim.id)}
                className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
              >
                <td className="px-4 py-3 font-semibold">{claim.claimCode}</td>
                <td className="px-4 py-3">{claim.orderCode}</td>
                <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{tr(`claims.source.${claim.source}`)}</td>
                <td className="px-4 py-3 text-right">{claim.units.length}</td>
                <td className="px-4 py-3 text-right">{formatVnd(claim.requestedAmount ?? 0)}</td>
                <td className="px-4 py-3">
                  <ClaimBadge status={claim.status} />
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {new Date(claim.createdAt).toLocaleString(dateLocale, { hour12: false })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <AdminClaimModal
          claim={selected}
          onClose={() => setSelected(null)}
          onChanged={(claim) => {
            setSelected(claim);
            load();
          }}
        />
      )}
    </PageLayout>
  );
}

function AdminClaimModal({
  claim,
  onClose,
  onChanged,
}: {
  claim: ParcelClaim;
  onClose: () => void;
  onChanged: (claim: ParcelClaim) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [infoNote, setInfoNote] = useState('');
  const [outcome, setOutcome] = useState<ClaimOutcome>('DRIVER_FAULT');
  const [amount, setAmount] = useState<string>(String(claim.requestedAmount ?? 0));
  const [sanction, setSanction] = useState<DriverSanction>('NONE');
  const [note, setNote] = useState('');
  const reviewable = claim.status === 'OPEN' || claim.status === 'UNDER_REVIEW';

  const run = async (action: () => Promise<ParcelClaim>) => {
    setBusy(true);
    try {
      onChanged(await action());
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const decide = () =>
    run(async () => {
      const decided = await decideClaim(claim.id, {
        outcome,
        approvedAmount: outcome === 'REJECTED' ? 0 : Number(amount),
        sanction: outcome === 'DRIVER_FAULT' ? sanction : 'NONE',
        note: note.trim(),
      });
      toast.success(tr('claims.decided'));
      // Q8: admin tự chọn mức xử lý; khoá tài khoản tài xế qua iam ngay sau khi chốt.
      const days = outcome === 'DRIVER_FAULT' ? SANCTION_LOCK_DAYS[sanction] : undefined;
      const driverIds = [...new Set(decided.units.map((unit) => unit.driverId).filter(Boolean))] as string[];
      if (days !== undefined) {
        for (const driverId of driverIds) {
          try {
            // Hồ sơ giữ id tài xế bên fleet; iam khoá theo id tài khoản.
            const userId = await fetchDriverUserId(driverId);
            if (!userId) throw new Error(tr('claims.driverNotFound'));
            await lockAdminUser(userId, tr('claims.lockReason', { code: decided.claimCode }), days);
            toast.success(tr('claims.locked'));
          } catch (error: any) {
            toast.error(tr('claims.lockFailed', { error: error.message }));
          }
        }
      }
      return decided;
    });

  const openEvidence = async (url: string) => {
    try {
      window.open(await getEvidenceViewUrl(url), '_blank', 'noopener');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const unitIds = new Set(claim.units.map((unit) => unit.shipmentUnitId));
  const photos = claim.evidence.filter(
    (row) => row.evidenceImageUrl && (!row.shipmentUnitId || unitIds.has(row.shipmentUnitId)),
  );
  const seen = new Set<string>();
  const uniquePhotos = photos.filter((row) => !seen.has(row.evidenceImageUrl!) && seen.add(row.evidenceImageUrl!));

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-scrim p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">{tr('claims.detailTitle', { code: claim.claimCode })}</h2>
          <button type="button" onClick={onClose} aria-label={tr('claims.close')} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X size={20} />
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <ClaimDetailPanel claim={claim} showDriver />

          <aside className="space-y-4">
            <section className="rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700">
              <h3 className="mb-2 font-bold">{tr('claims.reputation')}</h3>
              {claim.reputation.driverFaults90d !== undefined && (
                <p>{tr('claims.driverFaults', { count: claim.reputation.driverFaults90d })}</p>
              )}
              {claim.reputation.businessClaims !== undefined && (
                <p>
                  {tr('claims.businessClaims', {
                    count: claim.reputation.businessClaims,
                    rejected: claim.reputation.businessRejected ?? 0,
                  })}
                </p>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <h3 className="mb-2 text-sm font-bold">{tr('claims.evidenceTitle')}</h3>
              {uniquePhotos.length === 0 && <p className="text-sm text-slate-500">{tr('claims.noEvidence')}</p>}
              <ul className="space-y-1">
                {uniquePhotos.map((row) => (
                  <li key={row.evidenceImageUrl}>
                    <button
                      type="button"
                      onClick={() => openEvidence(row.evidenceImageUrl!)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ImageIcon size={16} />
                      <span className="flex-1 truncate">{row.description || row.taskType}</span>
                      <span className="text-xs text-slate-500">
                        {new Date(row.createdAt).toLocaleString(dateLocale, { hour12: false })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {claim.status === 'OPEN' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => startClaimReview(claim.id))}
                className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {tr('claims.startReview')}
              </button>
            )}

            {reviewable && (
              <section className="rounded-xl border border-orange-200 p-4 dark:border-orange-900">
                <h3 className="mb-2 text-sm font-bold">{tr('claims.needInfo')}</h3>
                <textarea
                  rows={2}
                  value={infoNote}
                  placeholder={tr('claims.needInfoPlaceholder')}
                  onChange={(event) => setInfoNote(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-transparent p-2 text-sm dark:border-slate-700"
                />
                <button
                  type="button"
                  disabled={busy || !infoNote.trim()}
                  onClick={() => run(() => requestClaimInfo(claim.id, infoNote.trim()))}
                  className="mt-2 rounded-lg bg-orange-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {tr('claims.needInfo')}
                </button>
              </section>
            )}

            {reviewable && (
              <section className="space-y-3 rounded-xl border border-slate-300 p-4 dark:border-slate-600">
                <h3 className="text-sm font-bold">{tr('claims.decide')}</h3>
                {OUTCOMES.map((value) => (
                  <label key={value} className="flex items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name="outcome"
                      checked={outcome === value}
                      onChange={() => setOutcome(value)}
                      className="mt-1"
                    />
                    {tr(`claims.outcome.${value}`)}
                  </label>
                ))}
                {outcome !== 'REJECTED' && (
                  <label className="block text-sm">
                    {tr('claims.approvedAmount')}
                    <input
                      type="number"
                      min={0}
                      max={claim.requestedAmount ?? 0}
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-transparent p-2 dark:border-slate-700"
                    />
                  </label>
                )}
                {outcome === 'DRIVER_FAULT' && (
                  <label className="block text-sm">
                    {tr('claims.sanction')}
                    <select
                      value={sanction}
                      onChange={(event) => setSanction(event.target.value as DriverSanction)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-transparent p-2 dark:border-slate-700"
                    >
                      {SANCTIONS.map((value) => (
                        <option key={value} value={value}>
                          {tr(`claims.sanctions.${value}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <textarea
                  rows={3}
                  value={note}
                  placeholder={tr('claims.note')}
                  onChange={(event) => setNote(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-transparent p-2 text-sm dark:border-slate-700"
                />
                <button
                  type="button"
                  disabled={busy || !note.trim()}
                  onClick={decide}
                  className="w-full rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900"
                >
                  {tr('claims.confirmDecide')}
                </button>
              </section>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
