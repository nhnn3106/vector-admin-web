'use client';

import { PageHeader } from '../../../components/layout/PageLayout';
import React from 'react';
import Link from 'next/link';
import {
  useGetVehiclesQuery,
  useGetDriversQuery,
  useGetIncidentsQuery,
} from '@/store/api/fleetApi';
import { VEHICLE_STOPPING_INCIDENT_TYPES } from '../../../types/fleet';
import { StatItem, StatStrip } from '@/components/ui/StatStrip';
import {
  ShieldCheck,
  WarningOctagon,
  ArrowRight,
} from '@phosphor-icons/react';
import { tr } from '@/i18n/runtime';

export default function AdminOverview() {
  const { data: vehicles = [] } = useGetVehiclesQuery();
  const { data: drivers = [] } = useGetDriversQuery();
  const { data: allIncidents = [] } = useGetIncidentsQuery();
  const incidents = allIncidents.filter((inc) => VEHICLE_STOPPING_INCIDENT_TYPES.includes(inc.incidentType));

  // Metrics calculation
  const totalVehicles = vehicles.length;
  const activeVehicles = vehicles.filter((v) => v.status === 'ACTIVE').length;
  const maintenanceVehicles = vehicles.filter((v) => v.status === 'MAINTENANCE' || v.status === 'BROKEN').length;

  const totalDrivers = drivers.length;
  const availableDrivers = drivers.filter((d) => d.status === 'AVAILABLE').length;
  const pendingKycDrivers = drivers.filter((d) => d.status === 'OFFLINE' || (d as any).status === 'PENDING').length;
  const incidentDrivers = drivers.filter((d) => d.status === 'INCIDENT').length;

  const activeIncidents = incidents.filter((i) => i.status !== 'RESOLVED').length;

  // Calculate Fleet Total Payload
  const totalCapacityKg = vehicles.reduce((sum, v) => sum + (v.maxWeight || 0), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        variant="admin"
        title={tr('adminOverview.title')}
        description={tr('adminOverview.description')}
      />

      <StatStrip label={tr('adminOverview.statsLabel')}>
        <StatItem
          href="/admin/drivers"
          label={tr('adminOverview.availableTrucks')}
          value={activeVehicles}
          unit={`/ ${totalVehicles} xe`}
          notes={[{ text: tr('adminOverview.maintenance', { count: maintenanceVehicles }), tone: maintenanceVehicles > 0 ? 'warning' : 'neutral' }]}
        />
        <StatItem
          href="/admin/drivers"
          label={tr('adminOverview.totalPayload')}
          value={(totalCapacityKg / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}
          unit={tr('adminOverview.tonnes')}
          notes={[{ text: `${totalCapacityKg.toLocaleString('vi-VN')} kg` }]}
        />
        <StatItem
          href="/admin/kyc"
          label={tr('adminOverview.readyDrivers')}
          value={availableDrivers}
          unit={tr('adminOverview.ofDrivers', { total: totalDrivers })}
          notes={[
            { text: tr('adminOverview.pendingKyc', { count: pendingKycDrivers }), tone: pendingKycDrivers > 0 ? 'warning' : 'neutral' },
            ...(incidentDrivers > 0 ? [{ text: tr('adminOverview.lockedDrivers', { count: incidentDrivers }), tone: 'danger' as const }] : []),
          ]}
        />
        <StatItem
          href="/admin/incidents"
          label={tr('adminOverview.openAccidents')}
          value={activeIncidents}
          unit={tr('adminOverview.cases')}
          valueTone={activeIncidents > 0 ? 'danger' : 'neutral'}
          notes={[{ text: activeIncidents > 0 ? tr('adminOverview.contactFirst') : tr('adminOverview.noOpen') }]}
        />
      </StatStrip>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Hồ sơ KYC chờ duyệt */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <header className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                <ShieldCheck size={20} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
                {tr('adminOverview.kycTitle')}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {tr('adminOverview.kycNote')}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-slate-900 dark:text-amber-300 border border-slate-200 dark:border-slate-700">
              {tr('adminOverview.pendingBadge', { count: pendingKycDrivers })}
            </span>
          </header>

          {drivers.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">{tr('adminOverview.kycEmpty')}</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {drivers.slice(0, 3).map((driver) => (
                <li key={driver.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {tr('adminOverview.license')} <span className="font-mono">{driver.licenseNumber}</span>
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {tr('adminOverview.iamId')} <span className="font-mono">{driver.userId.substring(0, 16)}…</span>
                    </p>
                  </div>
                  <Link
                    href="/admin/kyc"
                    className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-blue-700 hover:bg-slate-50 dark:text-blue-400 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    {tr('adminOverview.review')}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <Link
            href="/admin/kyc"
            className="mt-auto flex items-center gap-1 self-start pt-4 text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            {tr('adminOverview.openKyc')}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </section>

        {/* Sự cố đang mở */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <header className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                <WarningOctagon size={20} className="text-red-600 dark:text-red-400" aria-hidden="true" />
                {tr('adminOverview.incidentsTitle')}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {tr('adminOverview.incidentsNote')}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-red-800 dark:bg-slate-900 dark:text-red-300 border border-slate-200 dark:border-slate-700">
              {tr('adminOverview.openBadge', { count: activeIncidents })}
            </span>
          </header>

          {activeIncidents === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">{tr('adminOverview.incidentsEmpty')}</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {incidents
                .filter((i) => i.status !== 'RESOLVED')
                .slice(0, 3)
                .map((inc) => (
                  <li key={inc.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {inc.driverName || tr('adminOverview.noName')}
                        {inc.vehiclePlateNumber && (
                          <span className="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">{inc.vehiclePlateNumber}</span>
                        )}
                      </span>
                      <time dateTime={inc.createdAt} className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                        {new Date(inc.createdAt).toLocaleString('vi-VN')}
                      </time>
                    </div>
                    <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{inc.description}</p>
                  </li>
                ))}
            </ul>
          )}

          <Link
            href="/admin/incidents"
            className="mt-auto flex items-center gap-1 self-start pt-4 text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            {tr('adminOverview.openIncidents')}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
