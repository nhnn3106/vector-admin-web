'use client';

import { PageLayout } from '../../../../components/layout/PageLayout';
import React, { useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  useGetIncidentsQuery,
  useUpdateIncidentStatusMutation,
  useLazyGetIncidentByIdQuery,
} from '@/store/api/fleetApi';
import {
  Incident,
  IncidentStatus,
  INCIDENT_TYPE_LABELS,
  VEHICLE_STOPPING_INCIDENT_TYPES,
} from '@/types/fleet';
import {
  Wrench,
  CheckCircle,
  Eye,
  X,
  ShieldWarning,
  Clock,
  MapPin,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';
import { Phone } from 'lucide-react';
import { useCall } from '../../../../components/call/CallProvider';
import { IncidentChatPanel } from '../../../../components/chat/IncidentChatPanel';
import { authFetch } from '../../../../lib/authFetch';
import { tr } from '@/i18n/runtime';

const VEHICLE_TYPE_LABELS: Record<string, string> = {
  VAN: 'Xe van',
  TRUCK: tr('adminIncidents.vehicle.TRUCK'),
};

const CONFIRMATION_LABELS: Record<string, string> = {
  PENDING: tr('adminIncidents.confirm.PENDING'),
  CONFIRMED_OK: tr('adminIncidents.confirm.CONFIRMED_OK'),
  CONFIRMED_ACCIDENT: tr('adminIncidents.confirm.CONFIRMED_ACCIDENT'),
};

const INCIDENT_STATUS_ORDER: Record<IncidentStatus, number> = {
  REPORTED: 0,
  PROCESSING: 1,
  RESOLVED: 2,
};

/** Null driverConfirmationStatus = tài xế tự bấm báo tai nạn trên app. */
const SOURCE_LABELS: Record<string, string> = {
  SELF_REPORTED: tr('adminIncidents.source.SELF_REPORTED'),
  PENDING: tr('adminIncidents.source.PENDING'),
  CONFIRMED_ACCIDENT: tr('adminIncidents.source.CONFIRMED_ACCIDENT'),
  CONFIRMED_OK: tr('adminIncidents.source.CONFIRMED_OK'),
};

/** evidenceImages is stored either as a single URL or a JSON array of URLs. */
function parseEvidenceImages(raw: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.filter((url): url is string => typeof url === 'string' && url.length > 0);
    } catch {
      // fall through to treating it as a plain string
    }
  }
  return trimmed.split(',').map((url) => url.trim()).filter(Boolean);
}

function formatDateTime(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString('vi-VN') : '—';
}

/**
 * Số tin tài xế gửi mà admin này chưa đọc, theo sự cố. Tải lúc mở trang và mỗi
 * khi tài xế nhắn/gọi (sự kiện incident_message qua CallProvider).
 */
function useIncidentUnread() {
  const call = useCall();
  const [unread, setUnread] = useState<Record<string, number>>({});

  const reload = React.useCallback(async () => {
    try {
      const response = await authFetch('/api/v1/chat/incidents/unread');
      if (!response.ok) return;
      const payload = await response.json();
      setUnread(payload?.data ?? {});
    } catch {
      // Không tải được thì chỉ thiếu chấm "tin mới", trang vẫn dùng được.
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  React.useEffect(() => {
    if (!call) return;
    return call.subscribeIncidentMessages(({ incidentId }) =>
      setUnread((current) => ({ ...current, [incidentId]: (current[incidentId] ?? 0) + 1 })),
    );
  }, [call]);

  const markRead = React.useCallback((incidentId: string) => {
    setUnread((current) => {
      if (!current[incidentId]) return current;
      const next = { ...current };
      delete next[incidentId];
      return next;
    });
  }, []);

  return { unread, markRead };
}

export default function IncidentsPage() {
  // Tai nạn và hỏng xe (cùng luồng bàn giao hàng) — NETWORK_ISSUE (tự sinh khi
  // tài xế mất tín hiệu) và các loại cũ khác không hiện ở đây.
  const { data: allIncidents = [], isLoading } = useGetIncidentsQuery();
  // Sự cố chưa giải quyết lên đầu (mới báo → đang xử lý → đã xử lý), trong
  // từng nhóm thì mới nhất trước — tài xế còn kẹt INCIDENT không bị lẫn xuống dưới.
  const incidents = allIncidents
    .filter((inc) => VEHICLE_STOPPING_INCIDENT_TYPES.includes(inc.incidentType))
    .sort((a, b) =>
      INCIDENT_STATUS_ORDER[a.status] - INCIDENT_STATUS_ORDER[b.status]
      || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const [updateIncidentStatus] = useUpdateIncidentStatusMutation();
  const call = useCall();
  const { unread, markRead } = useIncidentUnread();
  const isInCall = !!call && call.state.phase !== 'idle' && call.state.phase !== 'ended';

  // Lazy query for detailed inspection
  const [fetchIncidentDetail, { data: selectedIncident, isFetching: isFetchingDetail }] =
    useLazyGetIncidentByIdQuery();

  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const handleRowClick = (incidentId: string) => {
    setIsDetailOpen(true);
    fetchIncidentDetail(incidentId);
  };

  const handleStatusUpdate = async (id: string, incidentStatus: IncidentStatus, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await updateIncidentStatus({ id, incidentStatus }).unwrap();
      toast.success(tr('adminIncidents.updated'));
    } catch (err: any) {
      toast.error(err?.data?.message || tr('adminIncidents.updateFailed'));
    }
  };

  return (
    <PageLayout
      variant="admin"
      title={tr('adminIncidents.title')}
      description={tr('adminIncidents.description')}
      contentClassName="space-y-8"
    >

      {/* Main Data Table */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          {tr('adminIncidents.empty')}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">{tr('adminIncidents.col.code')}</th>
                  <th className="px-6 py-4">{tr('adminIncidents.col.type')}</th>
                  <th className="px-6 py-4">{tr('adminIncidents.col.driver')}</th>
                  <th className="px-6 py-4">CCCD</th>
                  <th className="px-6 py-4">{tr('adminIncidents.col.plate')}</th>
                  <th className="px-6 py-4">{tr('adminIncidents.col.source')}</th>
                  <th className="px-6 py-4">{tr('adminIncidents.col.status')}</th>
                  <th className="px-6 py-4 text-right">{tr('adminIncidents.col.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {incidents.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => handleRowClick(inc.id)}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors cursor-pointer"
                  >
                    <td className="px-6 py-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                      <span className="inline-flex items-center gap-2">
                        INC-{inc.id.substring(0, 6)}
                        {!!unread[inc.id] && (
                          <span
                            className="rounded-full bg-blue-500 px-1.5 py-0.5 font-sans text-[11px] font-bold text-white"
                            title={tr('adminIncidents.unreadTitle')}
                          >
                            {tr('adminIncidents.unread', { count: unread[inc.id] })}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                          inc.incidentType === 'BREAKDOWN'
                            ? 'bg-white border border-slate-200 text-amber-700 dark:text-amber-400 dark:bg-slate-900 dark:border-slate-700'
                            : 'bg-white border border-slate-200 text-rose-700 dark:text-rose-400 dark:bg-slate-900 dark:border-slate-700'
                        }`}
                      >
                        {INCIDENT_TYPE_LABELS[inc.incidentType] ?? inc.incidentType}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-700 dark:text-slate-300">
                      <div className="font-semibold">{inc.driverName || tr('adminOverview.noName')}</div>
                      {inc.driverPhone && (
                        <div className="font-mono text-[11px] text-slate-400 mt-0.5">{inc.driverPhone}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 font-mono text-slate-700 dark:text-slate-300">
                      {inc.driverNationalId || <span className="text-slate-400">{tr('adminIncidents.notSynced')}</span>}
                    </td>
                    <td className="px-6 py-4 font-mono">
                      {inc.vehiclePlateNumber ? (
                        <div>
                          <span className="bg-amber-300 text-slate-900 px-2.5 py-0.5 rounded font-bold whitespace-nowrap">
                            {inc.vehiclePlateNumber}
                          </span>
                          {inc.vehicleType && (
                            <div className="font-sans text-[11px] text-slate-400 mt-1">
                              {VEHICLE_TYPE_LABELS[inc.vehicleType] ?? inc.vehicleType}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 font-normal">N/A</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-slate-600 dark:text-slate-300">
                      {SOURCE_LABELS[inc.driverConfirmationStatus ?? 'SELF_REPORTED']}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          inc.status === 'RESOLVED'
                            ? 'bg-white border border-slate-200 text-emerald-700 dark:text-emerald-400 dark:bg-slate-900 dark:border-slate-700'
                            : inc.status === 'PROCESSING'
                            ? 'bg-white border border-slate-200 text-blue-700 dark:text-blue-400 dark:bg-slate-900 dark:border-slate-700'
                            : 'bg-white border border-slate-200 text-rose-700 dark:text-rose-400 dark:bg-slate-900 dark:border-slate-700'
                        }`}
                      >
                        {inc.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                        {inc.status === 'REPORTED' && (
                          <button
                            onClick={(e) => handleStatusUpdate(inc.id, 'PROCESSING', e)}
                            className="px-2.5 py-1 rounded-lg bg-blue-500 text-white font-semibold text-[11px]"
                          >
                            {tr('adminIncidents.acknowledge')}
                          </button>
                        )}
                        {inc.status === 'PROCESSING' && (
                          <button
                            onClick={(e) => handleStatusUpdate(inc.id, 'RESOLVED', e)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-semibold text-[11px]"
                          >
                            {tr('adminIncidents.resolve')}
                          </button>
                        )}
                        <button
                          onClick={() => handleRowClick(inc.id)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-200"
                        >
                          <Eye size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Lazy Loaded Detail Modal */}
      <AnimatePresence>
        {isDetailOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDetailOpen(false)}
              className="absolute inset-0 bg-scrim backdrop-blur-sm"
            />

            <m.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-xl z-10 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <ShieldWarning size={24} className="text-rose-500" />
                  {tr('adminIncidents.detailTitle')}
                </h3>
                <button
                  onClick={() => setIsDetailOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={20} />
                </button>
              </div>

              {isFetchingDetail ? (
                <div className="py-12 text-center text-slate-400 animate-pulse">
                  {tr('adminIncidents.detailLoading')}
                </div>
              ) : selectedIncident ? (
                <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="space-y-4 text-xs max-h-[70vh] overflow-y-auto pr-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      INC-{selectedIncident.id.substring(0, 6)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold text-[11px]">
                      {selectedIncident.status}
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 space-y-1">
                    <span className="text-rose-500 font-semibold text-[11px]">{tr('adminIncidents.descriptionLabel')}</span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 text-sm whitespace-pre-line">
                      {selectedIncident.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">{tr('adminIncidents.driverLabel')}</span>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {selectedIncident.driverName || tr('adminOverview.noName')}
                      </p>
                      <p className="font-mono text-slate-600 dark:text-slate-400">
                        {tr('adminIncidents.phone', { phone: selectedIncident.driverPhone || '—' })}
                      </p>
                      <p className="font-mono text-slate-600 dark:text-slate-400">
                        {tr('adminIncidents.nationalId', { id: selectedIncident.driverNationalId || tr('adminIncidents.notSynced') })}
                      </p>
                      {call && selectedIncident.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() =>
                            call.startIncidentCall(
                              selectedIncident.id,
                              `INC-${selectedIncident.id.substring(0, 6)}`,
                              selectedIncident.driverName,
                            )
                          }
                          disabled={isInCall}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                        >
                          <Phone size={13} />
                          {isInCall && call.state.incidentId === selectedIncident.id ? tr('ui.call.inCall') : tr('adminIncidents.callDriver')}
                        </button>
                      )}
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">{tr('adminIncidents.vehicleLabel')}</span>
                      {selectedIncident.vehiclePlateNumber ? (
                        <>
                          <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                            {selectedIncident.vehiclePlateNumber}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400">
                            {[
                              selectedIncident.vehicleType
                                ? VEHICLE_TYPE_LABELS[selectedIncident.vehicleType] ?? selectedIncident.vehicleType
                                : null,
                              selectedIncident.vehicleBrand,
                            ]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </p>
                        </>
                      ) : (
                        <p className="text-slate-400">N/A</p>
                      )}
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold flex items-center gap-1">
                        <Clock size={12} /> {tr('adminIncidents.timeLabel')}
                      </span>
                      <p className="text-slate-700 dark:text-slate-300">
                        {tr('adminIncidents.recordedAt', { time: formatDateTime(selectedIncident.createdAt) })}
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">
                        {tr('adminIncidents.resolvedAt', { time: formatDateTime(selectedIncident.resolvedAt) })}
                      </p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">{tr('adminIncidents.orderLabel')}</span>
                      <p className="font-mono text-slate-700 dark:text-slate-300 break-all">
                        {selectedIncident.orderId || tr('adminIncidents.noOrder')}
                      </p>
                    </div>
                  </div>

                  {selectedIncident.lat != null && selectedIncident.lng != null && (
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold flex items-center gap-1">
                        <MapPin size={12} /> {tr('adminIncidents.locationLabel')}
                      </span>
                      <a
                        href={`https://www.google.com/maps?q=${selectedIncident.lat},${selectedIncident.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-blue-500 hover:underline"
                      >
                        {tr('adminIncidents.openMaps', { lat: selectedIncident.lat.toFixed(6), lng: selectedIncident.lng.toFixed(6) })}
                      </a>
                    </div>
                  )}

                  {selectedIncident.driverConfirmationStatus && (
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">{tr('adminIncidents.safetyLabel')}</span>
                      <p className="text-slate-700 dark:text-slate-300">
                        {CONFIRMATION_LABELS[selectedIncident.driverConfirmationStatus]}
                      </p>
                      <p className="text-slate-500">
                        {tr('adminIncidents.deadline', { time: formatDateTime(selectedIncident.driverConfirmationDeadline) })}
                      </p>
                    </div>
                  )}

                  {parseEvidenceImages(selectedIncident.evidenceImages).length > 0 && (
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-2">
                      <span className="text-slate-400 font-semibold">{tr('adminIncidents.evidenceLabel')}</span>
                      <div className="grid grid-cols-2 gap-2">
                        {parseEvidenceImages(selectedIncident.evidenceImages).map((url) => (
                          <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={tr('adminIncidents.evidenceAlt')}
                              className="w-full h-32 object-cover rounded-lg border border-slate-200 dark:border-slate-800"
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="h-[min(520px,70vh)]">
                  <IncidentChatPanel
                    incidentId={selectedIncident.id}
                    driverName={selectedIncident.driverName}
                    closed={selectedIncident.status === 'RESOLVED'}
                    onRead={() => markRead(selectedIncident.id)}
                  />
                </div>
                </div>
              ) : null}
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </PageLayout>
  );
}
