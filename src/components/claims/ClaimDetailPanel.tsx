'use client';

import React from 'react';
import { tr, dateLocale } from '@/i18n/runtime';
import { formatVnd } from '../../lib/money';
import type { ParcelClaim } from '../../lib/parcelClaims';
import { ClaimBadge } from './ClaimBadge';

const fmtTime = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString(dateLocale, { hour12: false }) : '—';

/** Phần thân hồ sơ dùng chung cho DN và admin: kiện, mô tả, ảnh, diễn biến. */
export function ClaimDetailPanel({
  claim,
  showDriver = false,
  audience = 'business',
  children,
}: {
  claim: ParcelClaim;
  showDriver?: boolean;
  audience?: 'business' | 'admin';
  children?: React.ReactNode;
}) {
  // Người nhận mới báo, DN chưa chọn kiện: chưa có kiện hay số tiền nào để hiện.
  const awaitingBusiness = claim.status === 'AWAITING_BUSINESS';
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <ClaimBadge status={claim.status} audience={audience} />
        <span className="text-sm text-slate-body">{tr(`claims.source.${claim.source}`)}</span>
        <span className="text-sm text-slate-muted">· {claim.orderCode}</span>
        <span className="text-sm text-slate-muted">· {fmtTime(claim.createdAt)}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {!awaitingBusiness && <Stat label={tr('claims.requested')} value={formatVnd(claim.requestedAmount ?? 0)} />}
        {claim.approvedAmount != null && <Stat label={tr('claims.col.approved')} value={formatVnd(claim.approvedAmount)} />}
        {claim.fareRefundAmount != null && Number(claim.fareRefundAmount) > 0 && (
          <Stat label={tr('claims.fareRefund')} value={formatVnd(claim.fareRefundAmount)} />
        )}
      </div>

      <section>
        <h3 className="mb-2 text-sm font-bold text-slate-heading">
          {tr('claims.units')} ({claim.units.length}
          {claim.totalUnits ? `/${claim.totalUnits}` : ''})
        </h3>
        {claim.units.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-strong p-3 text-sm text-slate-muted">
            {tr(awaitingBusiness ? 'claims.unitsPendingBusiness' : 'claims.noUnits')}
          </p>
        ) : (
        <div className="overflow-hidden rounded-xl border border-border-strong">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-muted">
              <tr>
                <th className="px-3 py-2">{tr('claims.col.unitCode')}</th>
                <th className="px-3 py-2 text-right">{tr('claims.declared')}</th>
                {showDriver && <th className="px-3 py-2 text-right">{tr('claims.fareShare')}</th>}
                {showDriver && <th className="px-3 py-2">{tr('claims.driver')}</th>}
              </tr>
            </thead>
            <tbody>
              {claim.units.map((unit) => (
                <tr key={unit.shipmentUnitId} className="border-t border-border-strong">
                  <td className="px-3 py-2">
                    <p className="font-semibold text-slate-heading">{unit.unitCode}</p>
                    <p className="text-xs text-slate-muted">
                      {unit.itemName}
                      {unit.goodsPaid ? ` · ${tr('claims.goodsPaid')}` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">{formatVnd(unit.declaredValue ?? 0)}</td>
                  {showDriver && <td className="px-3 py-2 text-right">{formatVnd(unit.fareShare ?? 0)}</td>}
                  {showDriver && (
                    <td className="px-3 py-2 text-xs text-slate-body">
                      <span className="font-mono">{unit.driverId?.slice(0, 8) ?? '—'}</span>
                      {unit.escrowStillHeld && (
                        <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 font-bold text-blue-700">
                          {tr('claims.escrowHeld')}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </section>

      {claim.description && (
        <section>
          <h3 className="mb-1 text-sm font-bold text-slate-heading">{tr('claims.describe')}</h3>
          <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-body">{claim.description}</p>
        </section>
      )}

      {claim.evidenceUrls.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {claim.evidenceUrls.map((url) => (
            <a key={url} href={url} target="_blank" rel="noreferrer noopener">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="h-20 w-20 rounded-lg border border-border-strong object-cover" />
            </a>
          ))}
        </div>
      )}

      {claim.driverExplanation && (
        <section className="rounded-xl border border-sky-200 bg-sky-50 p-3 admin-dark:border-sky-800 admin-dark:bg-sky-950">
          <h3 className="text-sm font-bold text-sky-800 admin-dark:text-sky-200">{tr('claims.driverExplanation')}</h3>
          <p className="mt-1 whitespace-pre-line text-sm text-sky-900 admin-dark:text-sky-100">{claim.driverExplanation}</p>
          {claim.driverExplainedAt && (
            <p className="mt-1 text-xs text-sky-700 admin-dark:text-sky-300">{fmtTime(claim.driverExplainedAt)}</p>
          )}
        </section>
      )}

      {claim.decisionNote && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <h3 className="text-sm font-bold text-emerald-800">{tr('claims.decisionNote')}</h3>
          <p className="mt-1 text-sm text-emerald-900">{claim.decisionNote}</p>
          {claim.sanctionStatus && claim.sanctionStatus !== 'NONE' && (
            <p className="mt-1 text-xs font-semibold text-emerald-800">
              {tr('claims.sanctionStatusLabel')}: {tr(`claims.sanctionStatus.${claim.sanctionStatus}`)}
            </p>
          )}
        </section>
      )}

      {children}

      {claim.events.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-bold text-slate-heading">{tr('claims.timeline')}</h3>
          <ol className="space-y-2 border-l-2 border-border-strong pl-4">
            {claim.events.map((event, index) => (
              <li key={index} className="text-sm">
                <span className="text-xs text-slate-muted">{fmtTime(event.createdAt)}</span>
                <span className="ml-2 font-semibold text-slate-heading">
                  {event.actorType ? tr(`claims.actor.${event.actorType as 'ADMIN'}`) : ''}
                </span>
                <p className="text-slate-body">{event.note}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border-strong bg-surface-main p-3">
      <p className="text-xs text-slate-muted">{label}</p>
      <p className="mt-1 text-base font-bold text-slate-heading">{value}</p>
    </div>
  );
}
