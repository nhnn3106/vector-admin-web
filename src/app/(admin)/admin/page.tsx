'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  useGetVehiclesQuery,
  useGetDriversQuery,
  useGetIncidentsQuery,
} from '@/store/api/fleetApi';
import { VEHICLE_STOPPING_INCIDENT_TYPES } from '../../../types/fleet';
import {
  Car,
  Users,
  ShieldCheck,
  WarningOctagon,
  ArrowRight,
  CheckCircle,
  Clock,
  Wrench,
} from '@phosphor-icons/react';

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 15 },
  show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 100, damping: 15 } },
};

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
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-8"
    >
      {/* Header Banner */}
      <motion.div variants={itemVariants} className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
          Tổng Quan Nguồn Lực & Tài Sản (Fleet Asset Dashboard)
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm max-w-[75ch]">
          Hệ thống theo dõi sức khỏe đội xe, trạng thái khả dụng của tài xế, thẩm định hồ sơ đăng ký KYC mới và xử lý sự cố phương tiện.
        </p>
      </motion.div>

      {/* Resource KPI Metrics */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
      >
        {/* Vehicles KPI */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Đội Xe Tải Khả Dụng
            </span>
            <div className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-2">
              {activeVehicles} <span className="text-sm font-normal text-slate-400">/ {totalVehicles} xe</span>
            </div>
            <p className="text-[10px] text-amber-500 font-semibold mt-1">
              ● {maintenanceVehicles} xe đang bảo dưỡng / hỏng
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <Car size={24} />
          </div>
        </div>

        {/* Payload KPI */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Tổng Tải Trọng Đội Xe
            </span>
            <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-2">
              {(totalCapacityKg / 1000).toFixed(1)} <span className="text-sm font-normal">Tấn</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1 font-mono">
              ({totalCapacityKg.toLocaleString()} kg max load)
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <Wrench size={24} />
          </div>
        </div>

        {/* Drivers KPI */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Tài Xế Sẵn Sàng
            </span>
            <div className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-2">
              {availableDrivers} <span className="text-sm font-normal text-slate-400">/ {totalDrivers} tài xế</span>
            </div>
            <p className="text-[10px] text-blue-500 font-semibold mt-1">
              ● {pendingKycDrivers} hồ sơ chờ duyệt KYC
            </p>
            {incidentDrivers > 0 && (
              <p className="text-[10px] text-red-500 font-semibold mt-1">
                ● {incidentDrivers} tài xế đang khoá do tai nạn
              </p>
            )}
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <Users size={24} />
          </div>
        </div>

        {/* Incidents KPI */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Tai Nạn Cần Xử Lý
            </span>
            <div className="text-2xl font-bold font-mono text-rose-500 mt-2">
              {activeIncidents} <span className="text-sm font-normal text-slate-400">vụ chưa xử lý</span>
            </div>
            <p className="text-[10px] text-rose-400 font-semibold mt-1">
              Ưu tiên liên hệ tài xế gặp nạn
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
            <WarningOctagon size={24} />
          </div>
        </div>
      </motion.div>

      {/* Main Resource Stream Grid */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 lg:grid-cols-2 gap-8"
      >
        {/* Onboarding & KYC Approvals Preview Widget */}
        <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <ShieldCheck size={20} className="text-blue-500" />
                Hồ Sơ Đăng Ký Mới Cần Kiểm Duyệt (KYC)
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-500 text-[10px] font-bold">
                {pendingKycDrivers} Hồ sơ PENDING
              </span>
            </div>

            <p className="text-slate-400 text-xs mb-6">
              Danh sách tài xế và phương tiện mới đăng ký tài khoản cần Admin xác minh bằng lái và thông số kiểm định.
            </p>

            <div className="space-y-3">
              {drivers.length === 0 ? (
                <div className="text-slate-400 text-xs text-center py-8">
                  Không có hồ sơ nào chờ kiểm duyệt.
                </div>
              ) : (
                drivers.slice(0, 3).map((driver) => (
                  <div
                    key={driver.id}
                    className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-xl p-4 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        Tài Xế Bằng Lái: <span className="font-mono text-blue-500">{driver.licenseNumber}</span>
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        Mã IAM: {driver.userId.substring(0, 16)}...
                      </p>
                    </div>

                    <Link
                      href="/admin/kyc"
                      className="flex items-center gap-1 text-blue-500 hover:text-blue-600 font-semibold text-xs"
                    >
                      Kiểm duyệt ngay <ArrowRight size={14} />
                    </Link>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/60 flex justify-between items-center text-xs">
            <span className="text-slate-400">Xem toàn bộ hồ sơ thẩm định</span>
            <Link href="/admin/kyc" className="text-blue-500 hover:underline font-semibold flex items-center gap-1">
              Đến Trang Kiểm Duyệt KYC <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        {/* Asset Physical Incidents Stream */}
        <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <WarningOctagon size={20} className="text-rose-500" />
                Va Chạm / Tai Nạn
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-500 text-[10px] font-bold">
                {activeIncidents} Chưa xử lý
              </span>
            </div>

            <p className="text-slate-400 text-xs mb-6">
              Các vụ va chạm / tai nạn do tài xế báo hoặc hệ thống tự phát hiện.
            </p>

            <div className="space-y-3">
              {incidents.filter((i) => i.status !== 'RESOLVED').length === 0 ? (
                <div className="text-slate-400 text-xs text-center py-8">
                  Không có vụ va chạm / tai nạn nào đang mở.
                </div>
              ) : (
                incidents
                  .filter((i) => i.status !== 'RESOLVED')
                  .slice(0, 3)
                  .map((inc) => (
                    <div
                      key={inc.id}
                      className="border-l-2 border-rose-500 bg-rose-500/5 dark:bg-rose-500/2 p-3 text-xs space-y-1.5 rounded-r-xl"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-rose-600 dark:text-rose-400 text-[10px]">
                          {inc.driverName || 'Chưa có tên'}
                          {inc.vehiclePlateNumber ? ` · ${inc.vehiclePlateNumber}` : ''}
                        </span>
                        <span className="text-[9px] text-slate-400">
                          {new Date(inc.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 font-medium">
                        "{inc.description}"
                      </p>
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/60 flex justify-between items-center text-xs">
            <span className="text-slate-400">Xem tất cả vụ va chạm / tai nạn</span>
            <Link href="/admin/incidents" className="text-blue-500 hover:underline font-semibold flex items-center gap-1">
              Đến Trang Tai Nạn <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
