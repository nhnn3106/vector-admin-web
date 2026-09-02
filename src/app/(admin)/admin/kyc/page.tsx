'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetVehiclesQuery,
  useUpdateVehicleMutation,
  useLazyGetVehicleByIdQuery,
} from '@/store/api/fleetApi';
import {
  useGetKycDriversQuery,
  useGetKycEnterprisesQuery,
  useVerifyKycDriverMutation,
  useVerifyKycEnterpriseMutation,
} from '@/store/api/iamApi';
import { ShieldCheck, Check, X, Eye, User, Car, Buildings, CircleNotch, IdentificationCard } from '@phosphor-icons/react';
import toast from 'react-hot-toast';

export default function KycApprovalsPage() {
  const [activeTab, setActiveTab] = useState<'DRIVERS' | 'ENTERPRISES' | 'VEHICLES'>('DRIVERS');

  // IAM Queries for Drivers and Enterprises
  const { data: driversData, isLoading: isLoadingDrivers } = useGetKycDriversQuery({ status: 'PENDING', size: 100 });
  const { data: enterprisesData, isLoading: isLoadingEnterprises } = useGetKycEnterprisesQuery({ status: 'PENDING', size: 100 });
  
  // Fleet Query for Vehicles
  const { data: vehicles = [], isLoading: isLoadingVehicles } = useGetVehiclesQuery();

  // Mutations
  const [verifyDriver, { isLoading: isVerifyingDriver }] = useVerifyKycDriverMutation();
  const [verifyEnterprise, { isLoading: isVerifyingEnterprise }] = useVerifyKycEnterpriseMutation();
  const [updateVehicleStatus, { isLoading: isUpdatingVehicle }] = useUpdateVehicleMutation();

  const isSaving = isVerifyingDriver || isVerifyingEnterprise || isUpdatingVehicle;

  // Lazy query for Vehicle
  const [fetchVehicleDetail, { data: selectedVehicleDetail, isFetching: isFetchingVehicle }] =
    useLazyGetVehicleByIdQuery();

  // Modal State
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [inspectType, setInspectType] = useState<'DRIVER' | 'ENTERPRISE' | 'VEHICLE' | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [selectedEnterpriseId, setSelectedEnterpriseId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isRejecting, setIsRejecting] = useState(false);

  const pendingDrivers = driversData?.content || [];
  const pendingEnterprises = enterprisesData?.content || [];
  const pendingVehicles = vehicles.filter(
    (v) => v.status === 'BROKEN' || (v as any).status === 'PENDING'
  );

  const selectedDriver = pendingDrivers.find((d) => d.id === selectedDriverId);
  const selectedEnterprise = pendingEnterprises.find((e) => e.id === selectedEnterpriseId);

  // DRIVER ACTIONS
  const handleApproveDriver = async (driverId: string) => {
    try {
      await verifyDriver({ id: driverId, body: { status: 'APPROVED' } }).unwrap();
      toast.success('Đã duyệt tài xế thành công!');
      setIsDetailOpen(false);
      setIsRejecting(false);
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không thể phê duyệt tài xế.');
    }
  };

  const handleRejectDriver = async (driverId: string) => {
    if (!rejectReason.trim()) {
      toast.error('Vui lòng nhập lý do từ chối.');
      return;
    }
    try {
      await verifyDriver({ id: driverId, body: { status: 'REJECTED', rejectReason } }).unwrap();
      toast.success('Đã từ chối tài xế.');
      setIsDetailOpen(false);
      setIsRejecting(false);
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không thể từ chối tài xế.');
    }
  };

  // ENTERPRISE ACTIONS
  const handleApproveEnterprise = async (enterpriseId: string) => {
    try {
      await verifyEnterprise({ id: enterpriseId, body: { status: 'APPROVED' } }).unwrap();
      toast.success('Đã duyệt doanh nghiệp thành công!');
      setIsDetailOpen(false);
      setIsRejecting(false);
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không thể phê duyệt doanh nghiệp.');
    }
  };

  const handleRejectEnterprise = async (enterpriseId: string) => {
    if (!rejectReason.trim()) {
      toast.error('Vui lòng nhập lý do từ chối.');
      return;
    }
    try {
      await verifyEnterprise({ id: enterpriseId, body: { status: 'REJECTED', rejectReason } }).unwrap();
      toast.success('Đã từ chối doanh nghiệp.');
      setIsDetailOpen(false);
      setIsRejecting(false);
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không thể từ chối doanh nghiệp.');
    }
  };

  // VEHICLE ACTIONS
  const handleApproveVehicle = async (vehicleId: string) => {
    try {
      await updateVehicleStatus({ id: vehicleId, body: { status: 'ACTIVE' } as any }).unwrap();
      toast.success('Đã duyệt phương tiện thành công!');
      setIsDetailOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không thể phê duyệt phương tiện.');
    }
  };
  
  const handleRejectVehicle = async (vehicleId: string) => {
    try {
      await updateVehicleStatus({ id: vehicleId, body: { status: 'MAINTENANCE' } as any }).unwrap();
      toast.success('Đã từ chối phương tiện.');
      setIsDetailOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không thể từ chối phương tiện.');
    }
  };

  const handleInspectDriver = (driverId: string) => {
    setSelectedDriverId(driverId);
    setInspectType('DRIVER');
    setIsDetailOpen(true);
    setIsRejecting(false);
    setRejectReason('');
  };

  const handleInspectEnterprise = (enterpriseId: string) => {
    setSelectedEnterpriseId(enterpriseId);
    setInspectType('ENTERPRISE');
    setIsDetailOpen(true);
    setIsRejecting(false);
    setRejectReason('');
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
            Xác minh hồ sơ pháp lý doanh nghiệp, bằng lái tài xế và kiểm định xe tải.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 overflow-x-auto">
        <button
          onClick={() => setActiveTab('ENTERPRISES')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all select-none whitespace-nowrap ${
            activeTab === 'ENTERPRISES'
              ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Buildings size={16} />
          Hồ Sơ Doanh Nghiệp ({pendingEnterprises.length})
        </button>

        <button
          onClick={() => setActiveTab('DRIVERS')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all select-none whitespace-nowrap ${
            activeTab === 'DRIVERS'
              ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <User size={16} />
          Hồ Sơ Tài Xế ({pendingDrivers.length})
        </button>

        <button
          onClick={() => setActiveTab('VEHICLES')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all select-none whitespace-nowrap ${
            activeTab === 'VEHICLES'
              ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Car size={16} />
          Phương Tiện Mới ({pendingVehicles.length})
        </button>
      </div>

      {/* ENTERPRISES TABLE */}
      {activeTab === 'ENTERPRISES' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">Tên Doanh Nghiệp</th>
                  <th className="px-6 py-4">Mã Số Thuế</th>
                  <th className="px-6 py-4">Email / SĐT</th>
                  <th className="px-6 py-4">Trạng Thái</th>
                  <th className="px-6 py-4 text-center">Hành Động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLoadingEnterprises ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-400 animate-pulse">
                      Đang tải danh sách kiểm duyệt...
                    </td>
                  </tr>
                ) : pendingEnterprises.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                      Không có hồ sơ doanh nghiệp nào đang chờ duyệt.
                    </td>
                  </tr>
                ) : (
                  pendingEnterprises.map((enterprise) => (
                    <tr
                      key={enterprise.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-950/40 transition-colors"
                    >
                      <td onClick={() => handleInspectEnterprise(enterprise.id)} className="px-6 py-4 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold">
                            <Buildings size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-100 hover:text-blue-500">
                              {enterprise.companyLegalName}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono">ID: {enterprise.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {enterprise.taxCode}
                      </td>
                      <td className="px-6 py-4 text-slate-500">
                        <p>{enterprise.email}</p>
                        <p>{enterprise.phoneNumber}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 border border-amber-500/20 text-amber-500 uppercase">
                          ● PENDING
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleInspectEnterprise(enterprise.id)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                          >
                            <Eye size={16} />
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

      {/* DRIVERS TABLE */}
      {activeTab === 'DRIVERS' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">Tài Xế</th>
                  <th className="px-6 py-4">Số CMND/CCCD</th>
                  <th className="px-6 py-4">Số Bằng Lái</th>
                  <th className="px-6 py-4">Trạng Thái</th>
                  <th className="px-6 py-4 text-center">Hành Động</th>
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
                      <td onClick={() => handleInspectDriver(driver.id)} className="px-6 py-4 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold">
                            <User size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-100 hover:text-blue-500">
                              {driver.fullName}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono">SĐT: {driver.phoneNumber}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {driver.nationalId}
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500">
                        {driver.licenseNumber} (Hạng {driver.licenseClass})
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 border border-amber-500/20 text-amber-500 uppercase">
                          ● PENDING
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleInspectDriver(driver.id)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                          >
                            <Eye size={16} />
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

      {/* VEHICLES TABLE */}
      {activeTab === 'VEHICLES' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">Biển Số Xe</th>
                  <th className="px-6 py-4">Loại Phương Tiện</th>
                  <th className="px-6 py-4">Tải Trọng Tối Đa</th>
                  <th className="px-6 py-4">Kích Thước Thùng (m)</th>
                  <th className="px-6 py-4 text-center">Hành Động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLoadingVehicles ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-400 animate-pulse">
                      Đang tải danh sách phương tiện...
                    </td>
                  </tr>
                ) : pendingVehicles.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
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
                        {((v.maxWeight ?? 0) / 1000).toFixed(1)} Tấn ({v.maxWeight ?? 0} kg)
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500">
                        {v.boxLength} x {v.boxWidth} x {v.boxHeight} m
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleInspectVehicle(v.id)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                          >
                            <Eye size={16} />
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
              className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10 space-y-6 max-h-[90vh] overflow-y-auto no-scrollbar"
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

              {/* ENTERPRISE DETAILS */}
              {inspectType === 'ENTERPRISE' && selectedEnterprise && (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">TÊN CÔNG TY</p>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{selectedEnterprise.companyLegalName}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">MÃ SỐ THUẾ</p>
                      <p className="font-mono text-slate-800 dark:text-slate-200">{selectedEnterprise.taxCode}</p>
                    </div>
                  </div>
                  <div className="mt-4">
                    <p className="text-slate-500 text-xs font-semibold">ĐỊA CHỈ DOANH NGHIỆP</p>
                    <p className="text-slate-800 dark:text-slate-200 text-sm">
                      {selectedEnterprise.streetAddress}
                    </p>
                    {(selectedEnterprise.latitude && selectedEnterprise.longitude) && (
                      <p className="text-slate-500 text-xs mt-1">
                        Tọa độ: {selectedEnterprise.latitude}, {selectedEnterprise.longitude}
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-4 mt-4">
                    <div>
                      <p className="text-slate-500 text-xs font-semibold mb-2">GIẤY PHÉP KINH DOANH (GPKD)</p>
                      {selectedEnterprise.businessLicenseUrl ? (
                        <img src={selectedEnterprise.businessLicenseUrl} alt="GPKD" className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800" />
                      ) : (
                        <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">Chưa có ảnh GPKD</div>
                      )}
                    </div>
                  </div>
                  
                  {isRejecting ? (
                    <div className="space-y-2 pt-4">
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-400">Lý do từ chối:</label>
                      <textarea 
                        className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-rose-500 outline-none"
                        rows={3}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Nhập lý do hồ sơ bị từ chối..."
                      />
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => setIsRejecting(false)} className="px-4 py-2 text-slate-500 text-sm font-semibold hover:bg-slate-100 rounded-lg">Hủy</button>
                        <button onClick={() => handleRejectEnterprise(selectedEnterprise.id)} disabled={isSaving} className="px-4 py-2 bg-rose-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50">Xác nhận Từ chối</button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => setIsRejecting(true)}
                        className="px-5 py-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold transition-colors"
                      >
                        Từ Chối
                      </button>
                      <button
                        onClick={() => handleApproveEnterprise(selectedEnterprise.id)}
                        disabled={isSaving}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold flex items-center gap-2 hover:bg-emerald-600 transition-colors"
                      >
                        <Check size={18} /> Phê Duyệt Hồ Sơ
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* DRIVER DETAILS */}
              {inspectType === 'DRIVER' && selectedDriver && (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">HỌ TÊN TÀI XẾ</p>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{selectedDriver.fullName}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">SĐT / EMAIL</p>
                      <p className="text-slate-800 dark:text-slate-200">{selectedDriver.phoneNumber} / {selectedDriver.email}</p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">CMND/CCCD</p>
                      <p className="font-mono text-slate-800 dark:text-slate-200">{selectedDriver.nationalId}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">BẰNG LÁI (Hạng {selectedDriver.licenseClass})</p>
                      <p className="font-mono text-slate-800 dark:text-slate-200">{selectedDriver.licenseNumber}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div>
                      <p className="text-slate-500 text-xs font-semibold mb-2">MẶT TRƯỚC CMND/CCCD</p>
                      {selectedDriver.nationalIdFrontUrl ? <img src={selectedDriver.nationalIdFrontUrl} alt="Front ID" className="rounded-lg border border-slate-200 dark:border-slate-800 w-full" /> : <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">Trống</div>}
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold mb-2">MẶT SAU CMND/CCCD</p>
                      {selectedDriver.nationalIdBackUrl ? <img src={selectedDriver.nationalIdBackUrl} alt="Back ID" className="rounded-lg border border-slate-200 dark:border-slate-800 w-full" /> : <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">Trống</div>}
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold mb-2">MẶT TRƯỚC GPLX</p>
                      {selectedDriver.licenseFrontUrl ? <img src={selectedDriver.licenseFrontUrl} alt="Front License" className="rounded-lg border border-slate-200 dark:border-slate-800 w-full" /> : <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">Trống</div>}
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold mb-2">MẶT SAU GPLX</p>
                      {selectedDriver.licenseBackUrl ? <img src={selectedDriver.licenseBackUrl} alt="Back License" className="rounded-lg border border-slate-200 dark:border-slate-800 w-full" /> : <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">Trống</div>}
                    </div>
                  </div>

                  {isRejecting ? (
                    <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800 mt-4">
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-400">Lý do từ chối:</label>
                      <textarea 
                        className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-rose-500 outline-none"
                        rows={3}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Nhập lý do hồ sơ bị từ chối..."
                      />
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => setIsRejecting(false)} className="px-4 py-2 text-slate-500 text-sm font-semibold hover:bg-slate-100 rounded-lg">Hủy</button>
                        <button onClick={() => handleRejectDriver(selectedDriver.id)} disabled={isSaving} className="px-4 py-2 bg-rose-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50">Xác nhận Từ chối</button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800 mt-4">
                      <button
                        onClick={() => setIsRejecting(true)}
                        className="px-5 py-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold transition-colors"
                      >
                        Từ Chối
                      </button>
                      <button
                        onClick={() => handleApproveDriver(selectedDriver.id)}
                        disabled={isSaving}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold flex items-center gap-2 hover:bg-emerald-600 transition-colors"
                      >
                        <Check size={18} /> Phê Duyệt Hồ Sơ
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* VEHICLE DETAILS */}
              {inspectType === 'VEHICLE' && (
                isFetchingVehicle ? (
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
                            (selectedVehicleDetail.boxLength ?? 0) *
                            (selectedVehicleDetail.boxWidth ?? 0) *
                            (selectedVehicleDetail.boxHeight ?? 0)
                          ).toFixed(2)}{' '}
                          m³
                        </p>
                      </div>
                    </div>
                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => handleRejectVehicle(selectedVehicleDetail.id)}
                        disabled={isSaving}
                        className="px-5 py-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold"
                      >
                        Từ chối
                      </button>
                      <button
                        onClick={() => handleApproveVehicle(selectedVehicleDetail.id)}
                        disabled={isSaving}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold"
                      >
                        Xác Nhận Đạt Kiểm Định
                      </button>
                    </div>
                  </div>
                ) : null
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
