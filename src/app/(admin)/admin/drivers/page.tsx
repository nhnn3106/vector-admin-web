'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetDriversQuery,
  useCreateDriverMutation,
  useUpdateDriverMutation,
  useUpdateDriverStatusMutation,
  useLazyGetDriverByIdQuery,
  useGetVehiclesQuery,
  useCreateVehicleMutation,
  useUpdateVehicleMutation,
} from '@/store/api/fleetApi';
import { Driver, DriverStatus, Vehicle, VehicleType } from '@/types/fleet';
import {
  Plus,
  PencilSimple,
  X,
  SteeringWheel,
  Eye,
  Car,
  CircleNotch,
  Wallet,
  Star,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';
import { DriverTier, fetchDriverTiers, formatPercent, TIER_STYLE } from '../../../../lib/membership';

export default function DriversPage() {
  const router = useRouter();
  const { data: drivers = [], isLoading } = useGetDriversQuery();
  const { data: vehicles = [] } = useGetVehiclesQuery();
  const [createDriver, { isLoading: isCreatingDriver }] = useCreateDriverMutation();
  const [updateDriver, { isLoading: isUpdatingDriver }] = useUpdateDriverMutation();
  const [updateDriverStatus] = useUpdateDriverStatusMutation();
  const [createVehicle, { isLoading: isCreatingVehicle }] = useCreateVehicleMutation();
  const [updateVehicle, { isLoading: isUpdatingVehicle }] = useUpdateVehicleMutation();

  // Hạng tài xế (xét mỗi tuần bên order-service) — tải theo lô cho cả bảng.
  const [tiersByDriverId, setTiersByDriverId] = useState<Record<string, DriverTier>>({});
  const driverIdsKey = drivers.map((driver) => driver.id).join('|');
  useEffect(() => {
    if (!driverIdsKey) return;
    let isCurrent = true;
    fetchDriverTiers(driverIdsKey.split('|'))
      .then((tiers) => {
        if (isCurrent) setTiersByDriverId(Object.fromEntries(tiers.map((tier) => [tier.driverId, tier])));
      })
      .catch((error) => console.error('Failed to fetch driver tiers:', error));
    return () => {
      isCurrent = false;
    };
  }, [driverIdsKey]);

  const isSavingDriver = isCreatingDriver || isUpdatingDriver;
  const isSavingVehicle = isCreatingVehicle || isUpdatingVehicle;

  // Lazy Query for the combined detail view
  const [fetchDriverDetail, { data: selectedDriver, isFetching: isFetchingDetail }] =
    useLazyGetDriverByIdQuery();
  const selectedVehicle = selectedDriver
    ? vehicles.find((v) => v.id === selectedDriver.currentVehicleId) ?? null
    : null;

  // Modal state
  const [isDriverModalOpen, setIsDriverModalOpen] = useState(false);
  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  // Driver form state
  const [userId, setUserId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');

  // Vehicle form state
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('TRUCK');
  const [maxWeight, setMaxWeight] = useState(1500);
  const [boxLength, setBoxLength] = useState(420);
  const [boxWidth, setBoxWidth] = useState(200);
  const [boxHeight, setBoxHeight] = useState(220);

  const openCreateDriverModal = () => {
    setEditingDriver(null);
    setUserId('');
    setLicenseNumber('');
    setIsDriverModalOpen(true);
  };

  const openEditDriverModal = (driver: Driver, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingDriver(driver);
    setUserId(driver.userId);
    setLicenseNumber(driver.licenseNumber);
    setIsDriverModalOpen(true);
  };

  const openCreateVehicleModal = () => {
    setEditingVehicle(null);
    setPlateNumber('');
    setVehicleType('TRUCK');
    setMaxWeight(1500);
    setBoxLength(420);
    setBoxWidth(200);
    setBoxHeight(220);
    setIsVehicleModalOpen(true);
  };

  const openEditVehicleModal = (vehicle: Vehicle, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingVehicle(vehicle);
    setPlateNumber(vehicle.plateNumber);
    setVehicleType(vehicle.vehicleType ?? 'TRUCK');
    setMaxWeight(vehicle.maxWeight ?? 1500);
    setBoxLength(vehicle.boxLength ?? 420);
    setBoxWidth(vehicle.boxWidth ?? 200);
    setBoxHeight(vehicle.boxHeight ?? 220);
    setIsVehicleModalOpen(true);
  };

  const handleRowClick = (driverId: string) => {
    setIsDetailModalOpen(true);
    fetchDriverDetail(driverId);
  };

  const handleDriverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDriver) {
        await updateDriver({ id: editingDriver.id, body: { licenseNumber } }).unwrap();
        toast.success('Cập nhật bằng lái thành công!');
      } else {
        await createDriver({ userId, licenseNumber }).unwrap();
        toast.success('Đăng ký tài xế mới thành công!');
      }
      setIsDriverModalOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Thao tác thất bại. Mã người dùng (User ID) phải là duy nhất.');
    }
  };

  const handleVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { plateNumber, vehicleType, maxWeight, boxLength, boxWidth, boxHeight };
    try {
      if (editingVehicle) {
        await updateVehicle({ id: editingVehicle.id, body: payload }).unwrap();
        toast.success('Cập nhật xe thành công!');
      } else {
        await createVehicle(payload).unwrap();
        toast.success('Đăng ký xe mới thành công!');
      }
      setIsVehicleModalOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Thao tác thất bại. Vui lòng kiểm tra lại thông tin.');
    }
  };

  const handleSetStatus = async (id: string, newStatus: DriverStatus, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await updateDriverStatus({ id, status: newStatus }).unwrap();
      toast.success(`Đã đổi trạng thái tài xế thành ${newStatus}`);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không thể cập nhật trạng thái tài xế.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Quản Lý Tài Xế & Đội Xe
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Mỗi tài xế freelancer gắn với đúng một xe — xem cả hai trong cùng một dòng, không cần chuyển trang.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={openCreateVehicleModal}
            className="flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-[0.98] text-slate-700 dark:text-slate-200 font-semibold text-sm rounded-xl px-5 py-3 transition-all select-none"
          >
            <Car size={16} weight="bold" />
            Đăng Ký Xe Mới
          </button>
          <button
            onClick={openCreateDriverModal}
            className="flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
          >
            <Plus size={16} weight="bold" />
            Thêm Tài Xế Mới
          </button>
        </div>
      </div>

      {/* Main Data Grid / Table */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"
            ></div>
          ))}
        </div>
      ) : drivers.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          Chưa có hồ sơ tài xế nào trong hệ thống.
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">Tài Xế</th>
                  <th className="px-6 py-4">Hạng · Đánh Giá</th>
                  <th className="px-6 py-4">Số Bằng Lái</th>
                  <th className="px-6 py-4">Xe Phụ Trách</th>
                  <th className="px-6 py-4">Trạng Thái Tài Xế</th>
                  <th className="px-6 py-4">Trạng Thái Xe</th>
                  <th className="px-6 py-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {drivers.map((driver) => {
                  const vehicle = vehicles.find((v) => v.id === driver.currentVehicleId) ?? null;

                  return (
                    <tr
                      key={driver.id}
                      onClick={() => handleRowClick(driver.id)}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center font-bold">
                            <SteeringWheel size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200 hover:text-blue-500">
                              {driver.fullName || `Tài Xế #${driver.id.substring(0, 6)}`}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              ID: {driver.id.substring(0, 8)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {(() => {
                          const tier = tiersByDriverId[driver.id];
                          if (!tier) return <span className="text-slate-400">—</span>;
                          return (
                            <div>
                              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${TIER_STYLE[tier.tier].badge}`}>
                                {tier.tierLabel}
                              </span>
                              <p className="mt-1 flex items-center gap-1 text-slate-600 dark:text-slate-300">
                                <Star size={12} weight="fill" className="text-amber-400" />
                                <span className="font-semibold">{Number(tier.avgRating).toFixed(2).replace('.', ',')}</span>
                                <span className="text-[10px] text-slate-400">({tier.ratingCount})</span>
                              </p>
                              <p className="text-[10px] text-slate-400">
                                Phí {formatPercent(tier.platformFeeRate)} · giao OK {formatPercent(tier.successRate)}
                              </p>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {driver.licenseNumber}
                        </p>
                        {driver.licenseClass && (
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Hạng {driver.licenseClass}
                            {driver.licenseExpiryDate ? ` · hết hạn ${driver.licenseExpiryDate}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 font-mono">
                        {vehicle ? (
                          <>
                            <span className="px-2 py-1 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold">
                              {vehicle.plateNumber}
                            </span>
                            <p className="text-[10px] text-slate-400 mt-1 font-sans">
                              {vehicle.vehicleType ?? 'Chưa rõ loại'}
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-400 italic font-sans">Chưa gán xe</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                            driver.status === 'AVAILABLE'
                              ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                              : driver.status === 'BUSY'
                              ? 'bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400'
                              : 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          ● {driver.status === 'AVAILABLE' ? 'SẴN SÀNG' : driver.status === 'BUSY' ? 'ĐANG CHẠY' : 'OFFLINE / KHÓA'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {vehicle ? (
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                              vehicle.status === 'ACTIVE'
                                ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500'
                                : vehicle.status === 'MAINTENANCE'
                                ? 'bg-amber-500/10 border border-amber-500/20 text-amber-500'
                                : 'bg-rose-500/10 border border-rose-500/20 text-rose-500'
                            }`}
                          >
                            {vehicle.status}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          {driver.status === 'AVAILABLE' ? (
                            <button
                              onClick={(e) => handleSetStatus(driver.id, 'OFFLINE', e)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 border border-amber-500/20 hover:bg-amber-500/20 font-semibold"
                              title="Tạm khóa / Cho nghỉ"
                            >
                              Tạm Khóa
                            </button>
                          ) : (
                            <button
                              onClick={(e) => handleSetStatus(driver.id, 'AVAILABLE', e)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 hover:bg-emerald-500/20 font-semibold"
                              title="Kích hoạt sẵn sàng"
                            >
                              Mở Khóa
                            </button>
                          )}
                          <button
                            onClick={(e) => openEditDriverModal(driver, e)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Sửa bằng lái"
                          >
                            <PencilSimple size={16} />
                          </button>
                          {vehicle && (
                            <button
                              onClick={(e) => openEditVehicleModal(vehicle, e)}
                              className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Sửa thông số xe"
                            >
                              <Car size={16} />
                            </button>
                          )}
                          <button
                            onClick={() => handleRowClick(driver.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Xem chi tiết tài xế và xe"
                          >
                            <Eye size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Combined Detail Modal — driver identity + linked vehicle, expanded in one view */}
      <AnimatePresence>
        {isDetailModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDetailModalOpen(false)}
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
                  <SteeringWheel size={22} className="text-blue-500" />
                  Hồ Sơ Tài Xế & Xe
                </h3>
                <button
                  onClick={() => setIsDetailModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={20} />
                </button>
              </div>

              {isFetchingDetail ? (
                <div className="py-12 text-center text-slate-400 animate-pulse">
                  Đang tải dữ liệu từ API...
                </div>
              ) : selectedDriver ? (
                <div className="space-y-6 text-xs">
                  {/* DRIVER SECTION */}
                  <div className="space-y-3">
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Thông Tin Tài Xế</p>
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">TÀI KHOẢN IAM LINK:</span>
                      <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">
                        {selectedDriver.userId}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                        <span className="text-slate-400 font-semibold">SỐ BẰNG LÁI:</span>
                        <p className="font-mono font-bold text-blue-500 text-sm mt-1">
                          {selectedDriver.licenseNumber}
                        </p>
                        {selectedDriver.licenseClass && (
                          <p className="text-slate-400 text-[10px] mt-1">Hạng {selectedDriver.licenseClass}</p>
                        )}
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                        <span className="text-slate-400 font-semibold">TRẠNG THÁI:</span>
                        <p className="font-bold text-emerald-500 mt-1 uppercase">
                          {selectedDriver.status}
                        </p>
                      </div>
                    </div>

                    {(selectedDriver.licenseIssueDate || selectedDriver.licenseExpiryDate || selectedDriver.licenseFrontImageUrl) && (
                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                        <span className="text-slate-400 font-semibold">GIẤY PHÉP LÁI XE:</span>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          {selectedDriver.licenseIssueDate && (
                            <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                              Cấp: {selectedDriver.licenseIssueDate}
                            </span>
                          )}
                          {selectedDriver.licenseExpiryDate && (
                            <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                              Hết hạn: {selectedDriver.licenseExpiryDate}
                            </span>
                          )}
                          {selectedDriver.licenseFrontImageUrl && (
                            <a
                              href={selectedDriver.licenseFrontImageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 font-semibold text-[10px] hover:bg-blue-500/20"
                            >
                              Xem ảnh GPLX
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* VEHICLE SECTION */}
                  <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                      <Car size={16} className="text-blue-500" />
                      Thông Tin Xe
                    </p>

                    {selectedVehicle ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">BIỂN SỐ:</span>
                            <p className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm mt-1">
                              {selectedVehicle.plateNumber}
                            </p>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">LOẠI / HÃNG:</span>
                            <p className="font-bold text-slate-800 dark:text-slate-200 mt-1">
                              {selectedVehicle.vehicleType ?? '—'}{selectedVehicle.brand ? ` · ${selectedVehicle.brand}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">TẢI TRỌNG:</span>
                            <p className="font-mono font-bold text-slate-700 dark:text-slate-300 mt-1">
                              {selectedVehicle.maxWeight != null ? `${selectedVehicle.maxWeight.toLocaleString()} kg` : '—'}
                            </p>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">KÍCH THƯỚC THÙNG:</span>
                            <p className="font-mono font-bold text-slate-700 dark:text-slate-300 mt-1">
                              {selectedVehicle.boxLength != null && selectedVehicle.boxWidth != null && selectedVehicle.boxHeight != null
                                ? `${selectedVehicle.boxLength}x${selectedVehicle.boxWidth}x${selectedVehicle.boxHeight} cm`
                                : '—'}
                            </p>
                          </div>
                        </div>

                        {(selectedVehicle.inspectionExpiryDate || selectedVehicle.registrationCertificateFrontImageUrl || selectedVehicle.inspectionCertificateImageUrl) && (
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">GIẤY TỜ XE:</span>
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              {selectedVehicle.inspectionExpiryDate && (
                                <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                                  Hạn kiểm định: {selectedVehicle.inspectionExpiryDate}
                                </span>
                              )}
                              {selectedVehicle.registrationCertificateFrontImageUrl && (
                                <a
                                  href={selectedVehicle.registrationCertificateFrontImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 font-semibold text-[10px] hover:bg-blue-500/20"
                                >
                                  Xem cà vẹt xe
                                </a>
                              )}
                              {selectedVehicle.inspectionCertificateImageUrl && (
                                <a
                                  href={selectedVehicle.inspectionCertificateImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 font-semibold text-[10px] hover:bg-blue-500/20"
                                >
                                  Xem giấy đăng kiểm
                                </a>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl flex items-center justify-between">
                          <span className="text-slate-400 font-semibold">TRẠNG THÁI XE:</span>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                              selectedVehicle.status === 'ACTIVE'
                                ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500'
                                : selectedVehicle.status === 'MAINTENANCE'
                                ? 'bg-amber-500/10 border border-amber-500/20 text-amber-500'
                                : 'bg-rose-500/10 border border-rose-500/20 text-rose-500'
                            }`}
                          >
                            {selectedVehicle.status}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">
                        Tài xế chưa có xe được gán.
                      </div>
                    )}
                  </div>

                  <div className="pt-2">
                    <button
                      onClick={() => router.push(`/admin/finance?driverId=${selectedDriver.id}`)}
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-bold shadow-md shadow-violet-500/20 transition-all active:scale-[0.98]"
                    >
                      <Wallet size={18} weight="fill" />
                      Xem Ví & Thanh Toán Tài Xế
                    </button>
                  </div>
                </div>
              ) : null}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Create/Edit Driver Modal */}
      <AnimatePresence>
        {isDriverModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDriverModalOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {editingDriver ? 'Cập Nhật Hồ Sơ Tài Xế' : 'Thêm Tài Xế Mới'}
                </h3>
                <button
                  onClick={() => setIsDriverModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-250"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleDriverSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Mã Người Dùng IAM (User UUID)
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!!editingDriver}
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    placeholder="VD: 550e8400-e29b-41d4-a716-446655440000"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Số Bằng Lái Xe Tải
                  </label>
                  <input
                    type="text"
                    required
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    placeholder="VD: DL-98342749"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                  />
                </div>

                <div className="pt-4 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsDriverModalOpen(false)}
                    className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-850 text-sm font-semibold"
                  >
                    Huỷ
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingDriver}
                    className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none"
                  >
                    {isSavingDriver && <CircleNotch size={16} className="animate-spin" />}
                    {editingDriver ? 'Lưu Thay Đổi' : 'Tạo Tài Xế'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Create/Edit Vehicle Modal */}
      <AnimatePresence>
        {isVehicleModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsVehicleModalOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {editingVehicle ? 'Sửa Thông Số Xe' : 'Đăng Ký Xe Mới'}
                </h3>
                <button
                  onClick={() => setIsVehicleModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-250 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleVehicleSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Biển Số Xe
                  </label>
                  <input
                    type="text"
                    required
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                    placeholder="VD: 51F-123.45"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Loại Xe
                    </label>
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    >
                      <option value="TRUCK">TRUCK</option>
                      <option value="VAN">VAN</option>
                      <option value="MOTORBIKE">MOTORBIKE</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Tải Trọng Tối Đa (kg)
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={maxWeight}
                      onChange={(e) => setMaxWeight(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Dài (cm)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min={1}
                      required
                      value={boxLength}
                      onChange={(e) => setBoxLength(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Rộng (cm)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min={1}
                      required
                      value={boxWidth}
                      onChange={(e) => setBoxWidth(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Cao (cm)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min={1}
                      required
                      value={boxHeight}
                      onChange={(e) => setBoxHeight(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsVehicleModalOpen(false)}
                    className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold select-none transition-colors"
                  >
                    Huỷ
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingVehicle}
                    className="flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none"
                  >
                    {isSavingVehicle && <CircleNotch size={16} className="animate-spin" />}
                    {editingVehicle ? 'Lưu Thay Đổi' : 'Đăng Ký Xe'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
