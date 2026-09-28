'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetIncidentsQuery,
  useUpdateIncidentStatusMutation,
  useLazyGetIncidentByIdQuery,
} from '@/store/api/fleetApi';
import { Incident, IncidentStatus } from '@/types/fleet';
import {
  WarningOctagon,
  Wrench,
  CheckCircle,
  Eye,
  X,
  ShieldWarning,
  Clock,
  MapPin,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';

const VEHICLE_TYPE_LABELS: Record<string, string> = {
  MOTORBIKE: 'Xe máy',
  VAN: 'Xe van',
  TRUCK: 'Xe tải',
};

const CONFIRMATION_LABELS: Record<string, string> = {
  PENDING: 'Đang chờ tài xế xác nhận',
  CONFIRMED_OK: 'Tài xế đã xác nhận an toàn',
  CONFIRMED_ACCIDENT: 'Tự động xác nhận tai nạn (tài xế không phản hồi)',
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

export default function IncidentsPage() {
  const { data: incidents = [], isLoading } = useGetIncidentsQuery();
  const [updateIncidentStatus] = useUpdateIncidentStatusMutation();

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
      toast.success('Đã cập nhật trạng thái sự cố!');
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không thể cập nhật trạng thái sự cố.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-3">
            <WarningOctagon size={32} className="text-rose-500" />
            Sự Cố Tài Sản & Phương Tiện (Physical Incidents)
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Ghi nhận và xử lý các sự cố về xe hỏng, tai nạn, lủng lốp hoặc hỏng hóc thiết bị vận hành.
          </p>
        </div>
      </div>

      {/* Main Data Table */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          Chưa ghi nhận sự cố tài sản nào.
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">Mã Sự Cố</th>
                  <th className="px-6 py-4">Tài Xế Khai Báo</th>
                  <th className="px-6 py-4">CCCD</th>
                  <th className="px-6 py-4">Biển Số Xe</th>
                  <th className="px-6 py-4">Loại Sự Cố</th>
                  <th className="px-6 py-4">Mức Độ Nghiêm Trọng</th>
                  <th className="px-6 py-4">Trạng Thái Xử Lý</th>
                  <th className="px-6 py-4 text-right">Thao Tác Admin</th>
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
                      INC-{inc.id.substring(0, 6)}
                    </td>
                    <td className="px-6 py-4 text-slate-700 dark:text-slate-300">
                      <div className="font-semibold">{inc.driverName || 'Chưa có tên'}</div>
                      {inc.driverPhone && (
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5">{inc.driverPhone}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 font-mono text-slate-700 dark:text-slate-300">
                      {inc.driverNationalId || <span className="text-slate-400">Chưa đồng bộ</span>}
                    </td>
                    <td className="px-6 py-4 font-mono">
                      {inc.vehiclePlateNumber ? (
                        <div>
                          <span className="bg-amber-300 text-slate-900 px-2.5 py-0.5 rounded font-bold whitespace-nowrap">
                            {inc.vehiclePlateNumber}
                          </span>
                          {inc.vehicleType && (
                            <div className="font-sans text-[10px] text-slate-400 mt-1">
                              {VEHICLE_TYPE_LABELS[inc.vehicleType] ?? inc.vehicleType}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 font-normal">N/A</span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-semibold text-rose-500 uppercase">
                      <div className="flex items-center gap-2">
                        {inc.incidentType}
                        {inc.incidentType === 'ACCIDENT' && (
                          <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[9px] font-extrabold uppercase animate-pulse">
                            Tai Nạn
                          </span>
                        )}
                      </div>
                      {inc.incidentType === 'ACCIDENT' && (
                        <div className="text-[9px] font-normal normal-case text-slate-400 mt-0.5">
                          {inc.driverConfirmationStatus === 'PENDING'
                            ? 'Đang chờ tài xế xác nhận...'
                            : inc.driverConfirmationStatus === 'CONFIRMED_ACCIDENT'
                            ? 'Tự động xác nhận (tài xế không phản hồi sau 5 phút)'
                            : inc.driverConfirmationStatus === 'CONFIRMED_OK'
                            ? 'Tài xế đã xác nhận an toàn'
                            : 'Tài xế tự báo cáo'}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                          inc.severity === 'CRITICAL'
                            ? 'bg-rose-600 text-white animate-pulse'
                            : inc.severity === 'HIGH'
                            ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400'
                            : 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400'
                        }`}
                      >
                        {inc.severity}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          inc.status === 'RESOLVED'
                            ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                            : inc.status === 'PROCESSING'
                            ? 'bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400'
                            : 'bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        ● {inc.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                        {inc.status === 'REPORTED' && (
                          <button
                            onClick={(e) => handleStatusUpdate(inc.id, 'PROCESSING', e)}
                            className="px-2.5 py-1 rounded-lg bg-blue-500 text-white font-semibold text-[10px]"
                          >
                            Tiếp Nhận
                          </button>
                        )}
                        {inc.status === 'PROCESSING' && (
                          <button
                            onClick={(e) => handleStatusUpdate(inc.id, 'RESOLVED', e)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-semibold text-[10px]"
                          >
                            Xác Nhận Xử Lý Xong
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
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDetailOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <ShieldWarning size={24} className="text-rose-500" />
                  Chi Tiết Sự Cố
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
                  Đang tải chi tiết sự cố...
                </div>
              ) : selectedIncident ? (
                <div className="space-y-4 text-xs max-h-[70vh] overflow-y-auto pr-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      INC-{selectedIncident.id.substring(0, 6)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 font-bold uppercase text-[10px]">
                      {selectedIncident.incidentType}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold uppercase text-[10px]">
                      {selectedIncident.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold uppercase text-[10px]">
                      {selectedIncident.status}
                    </span>
                  </div>

                  <div className="bg-rose-50 dark:bg-rose-950/30 p-4 rounded-xl border border-rose-200/50 space-y-1">
                    <span className="text-rose-500 font-semibold uppercase text-[10px]">MÔ TẢ SỰ CỐ:</span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 text-sm whitespace-pre-line">
                      {selectedIncident.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">TÀI XẾ KHAI BÁO:</span>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {selectedIncident.driverName || 'Chưa có tên'}
                      </p>
                      <p className="font-mono text-slate-600 dark:text-slate-400">
                        SĐT: {selectedIncident.driverPhone || '—'}
                      </p>
                      <p className="font-mono text-slate-600 dark:text-slate-400">
                        CCCD: {selectedIncident.driverNationalId || 'Chưa đồng bộ'}
                      </p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">PHƯƠNG TIỆN:</span>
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
                        <Clock size={12} /> THỜI GIAN:
                      </span>
                      <p className="text-slate-700 dark:text-slate-300">
                        Ghi nhận: {formatDateTime(selectedIncident.createdAt)}
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">
                        Xử lý xong: {formatDateTime(selectedIncident.resolvedAt)}
                      </p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">ĐƠN HÀNG LIÊN QUAN:</span>
                      <p className="font-mono text-slate-700 dark:text-slate-300 break-all">
                        {selectedIncident.orderId || 'Không gắn với đơn nào'}
                      </p>
                    </div>
                  </div>

                  {selectedIncident.lat != null && selectedIncident.lng != null && (
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold flex items-center gap-1">
                        <MapPin size={12} /> VỊ TRÍ GHI NHẬN:
                      </span>
                      <a
                        href={`https://www.google.com/maps?q=${selectedIncident.lat},${selectedIncident.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-blue-500 hover:underline"
                      >
                        {selectedIncident.lat.toFixed(6)}, {selectedIncident.lng.toFixed(6)} — mở Google Maps
                      </a>
                    </div>
                  )}

                  {selectedIncident.driverConfirmationStatus && (
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">XÁC NHẬN AN TOÀN CỦA TÀI XẾ:</span>
                      <p className="text-slate-700 dark:text-slate-300">
                        {CONFIRMATION_LABELS[selectedIncident.driverConfirmationStatus]}
                      </p>
                      <p className="text-slate-500">
                        Hạn phản hồi: {formatDateTime(selectedIncident.driverConfirmationDeadline)}
                      </p>
                    </div>
                  )}

                  {parseEvidenceImages(selectedIncident.evidenceImages).length > 0 && (
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-2">
                      <span className="text-slate-400 font-semibold">HÌNH ẢNH BẰNG CHỨNG:</span>
                      <div className="grid grid-cols-2 gap-2">
                        {parseEvidenceImages(selectedIncident.evidenceImages).map((url) => (
                          <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt="Bằng chứng sự cố"
                              className="w-full h-32 object-cover rounded-lg border border-slate-200 dark:border-slate-800"
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
