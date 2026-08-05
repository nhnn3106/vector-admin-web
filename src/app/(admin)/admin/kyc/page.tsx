'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetDriversQuery,
  useGetVehiclesQuery,
  useUpdateDriverStatusMutation,
  useUpdateVehicleMutation,
  useLazyGetDriverByIdQuery,
  useLazyGetVehicleByIdQuery,
} from '@/store/api/fleetApi';
import { Driver, Vehicle } from '@/types/fleet';
import {
  ShieldCheck,
  CheckCircle,
  XCircle,
  Eye,
  User,
  Car,
  X,
  FileText,
  IdentificationCard,
} from '@phosphor-icons/react';

export default function KycApprovalsPage() {
  const [activeTab, setActiveTab] = useState<'DRIVERS' | 'VEHICLES'>('DRIVERS');

  // Queries
  const { data: drivers = [], isLoading: isLoadingDrivers } = useGetDriversQuery();
  const { data: vehicles = [], isLoading: isLoadingVehicles } = useGetVehiclesQuery();

  // Mutations
  const [updateDriverStatus] = useUpdateDriverStatusMutation();
  const [updateVehicle] = useUpdateVehicleMutation();

  // Lazy queries for detailed modal inspection
  const [fetchDriverDetail, { data: selectedDriverDetail, isFetching: isFetchingDriver }] =
    useLazyGetDriverByIdQuery();
  const [fetchVehicleDetail, { data: selectedVehicleDetail, isFetching: isFetchingVehicle }] =
    useLazyGetVehicleByIdQuery();

  // Modal State
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [inspectType, setInspectType] = useState<'DRIVER' | 'VEHICLE' | null>(null);

  // Filter PENDING records (Simulating PENDING status when status is OFFLINE or unassigned)
  const pendingDrivers = drivers.filter(
    (d) => d.status === 'OFFLINE' || (d as any).status === 'PENDING'
  );
  const pendingVehicles = vehicles.filter(
    (v) => v.status === 'BROKEN' || (v as any).status === 'PENDING'
  );

  const handleApproveDriver = async (driverId: string) => {
    try {
      await updateDriverStatus({ id: driverId, status: 'AVAILABLE' }).unwrap();
      setIsDetailOpen(false);
    } catch (err) {
      alert('Không thể phê duyệt tài xế.');
    }
  };

  const handleRejectDriver = async (driverId: string) => {
    try {
      await updateDriverStatus({ id: driverId, status: 'OFFLINE' }).unwrap();
      setIsDetailOpen(false);
    } catch (err) {
      alert('Không thể từ chối tài xế.');
    }
  };

  const handleApproveVehicle = async (vehicleId: string) => {
    try {
      await updateVehicle({ id: vehicleId, body: { status: 'ACTIVE' } as any }).unwrap();
      setIsDetailOpen(false);
    } catch (err) {
      alert('Không thể phê duyệt phương tiện.');
    }
  };

  const handleInspectDriver = (driverId: string) => {
    setInspectType('DRIVER');
    setIsDetailOpen(true);
    fetchDriverDetail(driverId);
  };

  const handleInspectVehicle = (vehicleId: string) => {
    setInspectType('VEHICLE');
    setIsDetailOpen(true);
    fetchVehicleDetail(vehicleId);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-3">
            <ShieldCheck size={32} className="text-blue-500" />
            Kiểm Duyệt KYC (Onboarding & Approvals)
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Xác minh hồ sơ pháp lý, bằng lái tài xế và kiểm định xe tải trước khi đưa vào vận hành.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          onClick={() => setActiveTab('DRIVERS')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all select-none ${
            activeTab === 'DRIVERS'
              ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <User size={16} />
          Hồ Sơ Tài Xế PENDING ({pendingDrivers.length})
        </button>

        <button
          onClick={() => setActiveTab('VEHICLES')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all select-none ${
            activeTab === 'VEHICLES'
              ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Car size={16} />
          Phương Tiện Mới PENDING ({pendingVehicles.length})
        </button>
      </div>

      {/* Main Data Table */}
      {activeTab === 'DRIVERS' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">Tài Xế</th>
                  <th className="px-6 py-4">Số Bằng Lái</th>
                  <th className="px-6 py-4">Mã Liên Kết IAM</th>
                  <th className="px-6 py-4">Trạng Thái Hồ Sơ</th>
                  <th className="px-6 py-4 text-center">Hành Động duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLoadingDrivers ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-400 animate-pulse">
                      Đang tải danh sách kiểm duyệt tài xế...
                    </td>
                  </tr>
                ) : pendingDrivers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                      Không có hồ sơ tài xế nào đang chờ phê duyệt.
                    </td>
                  </tr>
                ) : (
                  pendingDrivers.map((driver) => (
                    <tr
                      key={driver.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-950/40 transition-colors"
                    >
                      <td
                        onClick={() => handleInspectDriver(driver.id)}
                        className="px-6 py-4 cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold">
                            <User size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-100 hover:text-blue-500">
                              Tài xế #{driver.id.substring(0, 6)}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              ID: {driver.id}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {driver.licenseNumber}
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-400">
                        {driver.userId.substring(0, 12)}...
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 border border-amber-500/20 text-amber-500 uppercase">
                          ● PENDING KYC
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleInspectDriver(driver.id)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                            title="Xem chi tiết hồ sơ"
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            onClick={() => handleApproveDriver(driver.id)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-white font-semibold hover:bg-emerald-600 transition-all shadow-sm"
                          >
                            <CheckCircle size={14} /> Duyệt
                          </button>
                          <button
                            onClick={() => handleRejectDriver(driver.id)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500 text-white font-semibold hover:bg-rose-600 transition-all shadow-sm"
                          >
                            <XCircle size={14} /> Từ Chối
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">Biển Số Xe</th>
                  <th className="px-6 py-4">Loại Phương Tiện</th>
                  <th className="px-6 py-4">Tải Trọng Tối Đa</th>
                  <th className="px-6 py-4">Kích Thước Thùng (m)</th>
                  <th className="px-6 py-4">Trạng Thái Kiểm Định</th>
                  <th className="px-6 py-4 text-center">Hành Động Duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLoadingVehicles ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-400 animate-pulse">
                      Đang tải danh sách phương tiện...
                    </td>
                  </tr>
                ) : pendingVehicles.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                      Không có phương tiện nào chờ thẩm định.
                    </td>
                  </tr>
                ) : (
                  pendingVehicles.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-950/40 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-slate-800 dark:text-slate-100">
                        <span className="bg-amber-300 text-slate-900 px-3 py-1 rounded font-bold">
                          {v.plateNumber}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-semibold text-blue-500 uppercase">
                        {v.vehicleType}
                      </td>
                      <td className="px-6 py-4 font-mono">
                        {(v.maxWeight / 1000).toFixed(1)} Tấn ({v.maxWeight} kg)
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500">
                        {v.boxLength} x {v.boxWidth} x {v.boxHeight} m
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 border border-amber-500/20 text-amber-500 uppercase">
                          ● CHO DUYET
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleInspectVehicle(v.id)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            onClick={() => handleApproveVehicle(v.id)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-white font-semibold hover:bg-emerald-600 transition-all shadow-sm"
                          >
                            <CheckCircle size={14} /> Duyệt Xe
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Lazy Loaded Modal Detail */}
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
              className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10 space-y-6"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <IdentificationCard size={24} className="text-blue-500" />
                  Chi Tiết Hồ Sơ Thẩm Định
                </h3>
                <button
                  onClick={() => setIsDetailOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={20} />
                </button>
              </div>

              {inspectType === 'DRIVER' ? (
                isFetchingDriver ? (
                  <div className="py-12 text-center text-slate-400 animate-pulse">
                    Đang tải thông tin chi tiết bằng lái & hồ sơ...
                  </div>
                ) : selectedDriverDetail ? (
                  <div className="space-y-4 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-2">
                      <p className="font-semibold text-slate-400">MÃ TÀI XẾ:</p>
                      <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">
                        {selectedDriverDetail.id}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                        <p className="font-semibold text-slate-400">SỐ BẰNG LÁI (DRIVING LICENSE):</p>
                        <p className="font-mono font-bold text-blue-500 text-sm mt-1">
                          {selectedDriverDetail.licenseNumber}
                        </p>
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                        <p className="font-semibold text-slate-400">TRẠNG THÁI KHAI BÁO:</p>
                        <p className="font-bold text-amber-500 mt-1 uppercase">
                          {selectedDriverDetail.status}
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => handleRejectDriver(selectedDriverDetail.id)}
                        className="px-5 py-2.5 rounded-xl bg-rose-500 text-white font-semibold"
                      >
                        Từ Chối
                      </button>
                      <button
                        onClick={() => handleApproveDriver(selectedDriverDetail.id)}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold"
                      >
                        Chấp Nhận & Duyệt
                      </button>
                    </div>
                  </div>
                ) : null
              ) : isFetchingVehicle ? (
                <div className="py-12 text-center text-slate-400 animate-pulse">
                  Đang tải thông tin phương tiện...
                </div>
              ) : selectedVehicleDetail ? (
                <div className="space-y-4 text-xs">
                  <div className="bg-amber-100 dark:bg-amber-950/40 p-4 rounded-xl border border-amber-300">
                    <p className="text-slate-500">BIỂN SỐ ĐĂNG KÝ:</p>
                    <p className="font-mono text-xl font-extrabold text-slate-900 dark:text-amber-300">
                      {selectedVehicleDetail.plateNumber}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                      <p className="font-semibold text-slate-400">TẢI TRỌNG (KG):</p>
                      <p className="font-mono font-bold text-slate-800 dark:text-slate-200 mt-1">
                        {selectedVehicleDetail.maxWeight} kg
                      </p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                      <p className="font-semibold text-slate-400">CBM THÙNG:</p>
                      <p className="font-mono font-bold text-blue-500 mt-1">
                        {(
                          selectedVehicleDetail.boxLength *
                          selectedVehicleDetail.boxWidth *
                          selectedVehicleDetail.boxHeight
                        ).toFixed(2)}{' '}
                        m³
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => handleApproveVehicle(selectedVehicleDetail.id)}
                      className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold"
                    >
                      Xác Nhận Đạt Kiểm Định
                    </button>
                  </div>
                </div>
              ) : null}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
