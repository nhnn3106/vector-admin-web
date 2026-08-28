'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetVehiclesQuery,
  useGetDriversQuery,
  useUpdateVehicleMutation,
  useCreateVehicleMutation,
} from '@/store/api/fleetApi';
import { Vehicle, VehicleType, VehicleStatus } from '@/types/fleet';
import { Plus, PencilSimple, X, CircleNotch, UserMinus, UserPlus } from '@phosphor-icons/react';
import toast from 'react-hot-toast';

export default function VehiclesPage() {
  const { data: vehicles = [], isLoading } = useGetVehiclesQuery();
  const { data: drivers = [] } = useGetDriversQuery();
  const [createVehicle, { isLoading: isCreating }] = useCreateVehicleMutation();
  const [updateVehicle, { isLoading: isUpdating }] = useUpdateVehicleMutation();

  const isSaving = isCreating || isUpdating;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  // Form State
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('TRUCK');
  const [maxWeight, setMaxWeight] = useState(1500);

  const [boxLength, setBoxLength] = useState(4.2);
  const [boxWidth, setBoxWidth] = useState(2.0);
  const [boxHeight, setBoxHeight] = useState(2.2);

  const openCreateModal = () => {
    setEditingVehicle(null);
    setPlateNumber('');
    setVehicleType('TRUCK');
    setMaxWeight(1500);
    setBoxLength(4.2);
    setBoxWidth(2.0);
    setBoxHeight(2.2);
    setIsModalOpen(true);
  };

  const openEditModal = (vehicle: Vehicle) => {
    // Self-declared vehicles (via the driver-app AI document scan) normally
    // arrive with real dimensions already read off the giấy đăng kiểm; these
    // fallbacks only matter if that read failed and dispatcher-service would
    // otherwise refuse the vehicle for having no capacity numbers at all.
    setEditingVehicle(vehicle);
    setPlateNumber(vehicle.plateNumber);
    setVehicleType(vehicle.vehicleType ?? 'TRUCK');
    setMaxWeight(vehicle.maxWeight ?? 1500);
    setBoxLength(vehicle.boxLength ?? 4.2);
    setBoxWidth(vehicle.boxWidth ?? 2.0);
    setBoxHeight(vehicle.boxHeight ?? 2.2);
    setIsModalOpen(true);
  };



  const handleRevokeDriver = (vehicleId: string) => {
    toast.error('Tính năng đang phát triển');
  };

  const openAssignModal = (vehicle: Vehicle) => {
    toast.error('Tính năng đang phát triển');
  };

  const handleSubmit = async (e: React.FormEvent) => {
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
      setIsModalOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Thao tác thất bại. Vui lòng kiểm tra lại thông tin.');
    }
  };



  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Vehicles Roster
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Track vehicle registration plates, statuses, dimensions, and active driver links.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
        >
          <Plus size={16} weight="bold" />
          Add Vehicle
        </button>
      </div>

      {/* Main Grid/List */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          No vehicles registered. Add a vehicle to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {vehicles.map((v) => {
            const linkedDriver = drivers.find((d) => d.id === v.currentDriverId);

            return (
              <div
                key={v.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                        {v.vehicleType ?? 'Chưa rõ loại'}
                      </span>
                      {(v.maxWeight == null || v.boxLength == null || v.boxWidth == null || v.boxHeight == null) && (
                        <span
                          className="px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wide"
                          title="Không đọc được đầy đủ thông số từ giấy đăng kiểm — bổ sung tay hoặc chờ tài xế nộp lại ảnh rõ hơn."
                        >
                          Thiếu thông số
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditModal(v)}
                        className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <PencilSimple size={16} />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 leading-tight tracking-tight">
                    {v.plateNumber}
                  </h3>
                  {v.brand && (
                    <p className="text-xs text-slate-400 mt-0.5">{v.brand}{v.color ? ` · ${v.color}` : ''}</p>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-4 text-xs border-b border-slate-100 dark:border-slate-800/60 pb-4">
                    <div>
                      <span className="block text-slate-400 font-medium">Capacity Weight</span>
                      <span className="font-semibold font-mono text-slate-700 dark:text-slate-350">
                        {v.maxWeight != null ? `${v.maxWeight.toLocaleString()} kg` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-medium">Internal Volume</span>
                      <span className="font-semibold font-mono text-slate-700 dark:text-slate-350">
                        {v.boxLength != null && v.boxWidth != null && v.boxHeight != null
                          ? `${v.boxLength}x${v.boxWidth}x${v.boxHeight} m`
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Registration / Inspection Documents (alias từ iam-service) */}
                  {(v.inspectionExpiryDate || v.registrationCertificateFrontImageUrl || v.inspectionCertificateImageUrl) && (
                    <div className="mt-4 pt-2 border-b border-slate-100 dark:border-slate-800/60 pb-4">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                        Giấy Tờ Xe
                      </span>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {v.inspectionExpiryDate && (
                          <span className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-900 font-mono text-slate-600 dark:text-slate-300">
                            Hạn kiểm định: {v.inspectionExpiryDate}
                          </span>
                        )}
                        {v.registrationCertificateFrontImageUrl && (
                          <a
                            href={v.registrationCertificateFrontImageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 font-semibold hover:bg-blue-500/20"
                          >
                            Xem cà vẹt xe
                          </a>
                        )}
                        {v.inspectionCertificateImageUrl && (
                          <a
                            href={v.inspectionCertificateImageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 font-semibold hover:bg-blue-500/20"
                          >
                            Xem giấy đăng kiểm
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Driver Assignment Block */}
                  <div className="mt-4 pt-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      Vehicle Ownership (Liên kết chủ xe)
                    </span>
                    {linkedDriver ? (
                      <div className="flex items-center justify-between bg-blue-500/5 dark:bg-blue-500/2 border border-blue-500/10 rounded-xl p-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-slate-300">
                            Owner Driver (Tài xế sở hữu)
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            License: {linkedDriver.licenseNumber}
                          </p>
                        </div>
                        <button
                          onClick={() => handleRevokeDriver(v.id)}
                          className="flex items-center gap-1 text-rose-500 hover:text-rose-600 font-semibold"
                        >
                          <UserMinus size={16} />
                          Unlink
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-900 rounded-xl p-3 text-xs">
                        <span className="text-slate-400">No owner linked (Xe chưa gán chủ)</span>
                        <button
                          onClick={() => openAssignModal(v)}
                          className="flex items-center gap-1 text-blue-500 hover:text-blue-600 font-semibold"
                        >
                          <UserPlus size={16} />
                          Link Owner
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs">
                  <span className="text-slate-400">ID: {v.id.substring(0, 8)}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${v.status === 'ACTIVE'
                      ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500'
                      : 'bg-rose-500/10 border border-rose-500/20 text-rose-500'
                      }`}
                  >
                    {v.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Modal Dialog */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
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
                  {editingVehicle ? 'Edit Vehicle Details' : 'Register Vehicle'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-250 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Plate Number
                  </label>
                  <input
                    type="text"
                    required
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                    placeholder="e.g. 51F-123.45"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Vehicle Type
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
                      Max Weight Capacity (kg)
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
                      Length (m)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={boxLength}
                      onChange={(e) => setBoxLength(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Width (m)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={boxWidth}
                      onChange={(e) => setBoxWidth(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Height (m)
                    </label>
                    <input
                      type="number"
                      step="0.1"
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
                    onClick={() => setIsModalOpen(false)}
                    className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold select-none transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none"
                  >
                    {isSaving && <CircleNotch size={16} className="animate-spin" />}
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
