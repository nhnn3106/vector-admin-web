'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetVehiclesQuery,
  useGetDriversQuery,
  useCreateVehicleMutation,
  useUpdateVehicleMutation,
  useAssignDriverToVehicleMutation,
  useRevokeDriverFromVehicleMutation,
} from '@/store/api/fleetApi';
import { Vehicle, VehicleType, VehicleStatus } from '@/types/fleet';
import { Plus, PencilSimple, X, UserPlus, UserMinus, ShieldCheck } from '@phosphor-icons/react';

export default function VehiclesPage() {
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('TRUCK');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  const { data: vehicles = [], isLoading } = useGetVehiclesQuery(
    selectedTypeFilter === 'ALL' ? undefined : { vehicleType: selectedTypeFilter as VehicleType }
  );
  const { data: drivers = [] } = useGetDriversQuery();
  const [createVehicle] = useCreateVehicleMutation();
  const [updateVehicle] = useUpdateVehicleMutation();
  const [assignDriver] = useAssignDriverToVehicleMutation();
  const [revokeDriver] = useRevokeDriverFromVehicleMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  // Driver Assignment State
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignTargetVehicle, setAssignTargetVehicle] = useState<Vehicle | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');

  // Form State
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('TRUCK');
  const [maxWeight, setMaxWeight] = useState(1500);
  const [boxLength, setBoxLength] = useState(4.2);
  const [boxWidth, setBoxWidth] = useState(2.0);
  const [boxHeight, setBoxHeight] = useState(2.2);
  const [ownerDriverId, setOwnerDriverId] = useState('');

  const openCreateModal = () => {
    setEditingVehicle(null);
    setPlateNumber('');
    setVehicleType('TRUCK');
    setMaxWeight(1500);
    setBoxLength(4.2);
    setBoxWidth(2.0);
    setBoxHeight(2.2);
    setOwnerDriverId('');
    setIsModalOpen(true);
  };

  const openEditModal = (vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setPlateNumber(vehicle.plateNumber);
    setVehicleType(vehicle.vehicleType);
    setMaxWeight(vehicle.maxWeight);
    setBoxLength(vehicle.boxLength);
    setBoxWidth(vehicle.boxWidth);
    setBoxHeight(vehicle.boxHeight);
    setOwnerDriverId('');
    setIsModalOpen(true);
  };

  const openAssignModal = (vehicle: Vehicle) => {
    setAssignTargetVehicle(vehicle);
    setSelectedDriverId('');
    setIsAssignModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { plateNumber, vehicleType, maxWeight, boxLength, boxWidth, boxHeight };

    try {
      if (editingVehicle) {
        await updateVehicle({ id: editingVehicle.id, body: payload }).unwrap();
      } else {
        const result = await createVehicle(payload).unwrap();
        if (ownerDriverId) {
          await assignDriver({
            vehicleId: result.id,
            driverId: ownerDriverId,
          }).unwrap();
        }
      }
      setIsModalOpen(false);
    } catch (err) {
      alert('Action failed. Plate number must be unique.');
    }
  };

  const handleAssignDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTargetVehicle || !selectedDriverId) return;

    try {
      await assignDriver({
        vehicleId: assignTargetVehicle.id,
        driverId: selectedDriverId,
      }).unwrap();
      setIsAssignModalOpen(false);
    } catch (err) {
      alert('Assignment failed. Make sure the driver is AVAILABLE.');
    }
  };

  const handleRevokeDriver = async (vehicleId: string) => {
    if (confirm('Revoke driver assignment from this vehicle?')) {
      try {
        await revokeDriver({ vehicleId }).unwrap();
      } catch (err) {
        alert('Revocation failed.');
      }
    }
  };

  // Filter available drivers
  const availableDrivers = drivers.filter(
    (d) => d.status === 'AVAILABLE' && !d.currentVehicleId
  );

  // Search and client filter
  const filteredVehicles = vehicles.filter((v) => {
    const matchesSearch = v.plateNumber.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  // Calculate Truck Metrics
  const totalTrucks = vehicles.filter((v) => v.vehicleType === 'TRUCK').length;
  const activeTrucks = vehicles.filter((v) => v.vehicleType === 'TRUCK' && v.status === 'ACTIVE').length;
  const totalPayloadCapacity = vehicles
    .filter((v) => v.vehicleType === 'TRUCK')
    .reduce((sum, v) => sum + v.maxWeight, 0);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Quản Lý Đội Xe (Fleet Roster)
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Theo dõi danh sách xe tải, tải trọng (tấn), thể tích thùng (m³), và liên kết tài xế.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none self-start sm:self-auto"
        >
          <Plus size={16} weight="bold" />
          Thêm Xe Mới
        </button>
      </div>

      {/* Fleet Summary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Số Lượng Xe Tải (Trucks)
          </span>
          <div className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-1">
            {activeTrucks} <span className="text-sm font-normal text-slate-400">/ {totalTrucks} xe sẵn sàng</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Tổng Tải Trọng Đội Xe
          </span>
          <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1">
            {(totalPayloadCapacity / 1000).toFixed(1)} <span className="text-sm font-normal">Tấn ({totalPayloadCapacity.toLocaleString()} kg)</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Phân Loại Phương Tiện
          </span>
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-300 mt-2">
            Đang lọc: <span className="text-blue-500 font-bold">{selectedTypeFilter}</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white/60 dark:bg-slate-900/60 p-4 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl">
        {/* Type Tabs */}
        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {(['TRUCK', 'VAN', 'MOTORBIKE', 'ALL'] as const).map((type) => (
            <button
              key={type}
              onClick={() => setSelectedTypeFilter(type)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all select-none ${
                selectedTypeFilter === type
                  ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {type === 'TRUCK' ? '🚛 XE TẢI' : type === 'VAN' ? '🚐 XE VAN' : type === 'MOTORBIKE' ? '🛵 XE MÁY' : 'TẤT CẢ'}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="w-full sm:w-72">
          <input
            type="text"
            placeholder="Tìm theo biển số xe (VD: 51F-123.45)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2 text-xs outline-none focus:border-blue-500 transition-colors font-mono"
          />
        </div>
      </div>

      {/* Main Grid/List */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : filteredVehicles.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          Chưa có xe nào khớp với điều kiện lọc ({selectedTypeFilter}). Thêm xe mới để bắt đầu.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredVehicles.map((v) => {
            const linkedDriver = drivers.find((d) => d.id === v.currentDriverId);
            const boxVolumeCbm = (v.boxLength * v.boxWidth * v.boxHeight).toFixed(2);
            const weightInTonnes = (v.maxWeight / 1000).toFixed(1);

            return (
              <div
                key={v.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="px-3 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
                      {v.vehicleType === 'TRUCK' ? '🚛 XE TẢI' : v.vehicleType}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditModal(v)}
                        className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Chỉnh sửa thông số xe"
                      >
                        <PencilSimple size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Vehicle Plate Badge */}
                  <div className="inline-block bg-amber-400 dark:bg-amber-300 text-slate-900 px-4 py-1.5 rounded-lg border-2 border-slate-800 font-extrabold font-mono text-lg tracking-widest shadow-inner mb-4">
                    {v.plateNumber}
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs border-b border-slate-100 dark:border-slate-800/60 pb-4">
                    <div>
                      <span className="block text-slate-400 font-medium">Tải Trọng Tối Đa</span>
                      <span className="font-bold font-mono text-slate-800 dark:text-slate-100 text-sm">
                        {weightInTonnes} Tấn <span className="text-[10px] text-slate-400 font-normal">({v.maxWeight.toLocaleString()} kg)</span>
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-medium">Thể Tích Thùng (CBM)</span>
                      <span className="font-bold font-mono text-blue-600 dark:text-blue-400 text-sm">
                        {boxVolumeCbm} m³
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        {v.boxLength}m x {v.boxWidth}m x {v.boxHeight}m
                      </span>
                    </div>
                  </div>

                  {/* Driver Assignment Block */}
                  <div className="mt-4 pt-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      Tài xế phụ trách (Vehicle Owner)
                    </span>
                    {linkedDriver ? (
                      <div className="flex items-center justify-between bg-blue-500/5 dark:bg-blue-500/2 border border-blue-500/10 rounded-xl p-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-slate-300">
                            Số Bằng Lái: <span className="font-mono">{linkedDriver.licenseNumber}</span>
                          </p>
                          <p className="text-[10px] text-emerald-500 font-bold">
                            ● {linkedDriver.status}
                          </p>
                        </div>
                        <button
                          onClick={() => handleRevokeDriver(v.id)}
                          className="flex items-center gap-1 text-rose-500 hover:text-rose-600 font-semibold"
                        >
                          <UserMinus size={16} />
                          Hủy gán
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-900 rounded-xl p-3 text-xs">
                        <span className="text-slate-400">Chưa gán tài xế</span>
                        <button
                          onClick={() => openAssignModal(v)}
                          className="flex items-center gap-1 text-blue-500 hover:text-blue-600 font-semibold"
                        >
                          <UserPlus size={16} />
                          Gán Tài Xế
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-mono">ID: {v.id.substring(0, 8)}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      v.status === 'ACTIVE'
                        ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500'
                        : 'bg-rose-500/10 border border-rose-500/20 text-rose-500'
                    }`}
                  >
                    {v.status === 'ACTIVE' ? 'SẴN SÀNG' : v.status}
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

                {!editingVehicle && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Owner Driver (Đăng ký cho tài xế)
                    </label>
                    <select
                      value={ownerDriverId}
                      onChange={(e) => setOwnerDriverId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    >
                      <option value="">Leave unassigned (Đăng ký không gán chủ)</option>
                      {availableDrivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          License: {d.licenseNumber} (ID: {d.id.substring(0, 8)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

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
                    className="px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none"
                  >
                    {editingVehicle ? 'Save Details' : 'Register'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Driver Assignment Modal */}
      <AnimatePresence>
        {isAssignModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAssignModalOpen(false)}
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
                  Assign Driver
                </h3>
                <button
                  onClick={() => setIsAssignModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-250 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAssignDriver} className="space-y-5">
                <div>
                  <p className="text-xs text-slate-450 dark:text-slate-400 mb-4">
                    Select an active available driver to associate with vehicle{' '}
                    <span className="font-bold font-mono text-slate-700 dark:text-slate-200">
                      {assignTargetVehicle?.plateNumber}
                    </span>
                    .
                  </p>

                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Available Drivers List
                  </label>
                  {availableDrivers.length === 0 ? (
                    <p className="text-xs text-rose-500 font-semibold py-2">
                      No drivers are currently AVAILABLE. Onboard or release a driver first.
                    </p>
                  ) : (
                    <select
                      value={selectedDriverId}
                      onChange={(e) => setSelectedDriverId(e.target.value)}
                      required
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    >
                      <option value="">Select a driver...</option>
                      {availableDrivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          License: {d.licenseNumber} (ID: {d.id.substring(0, 8)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="pt-4 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsAssignModalOpen(false)}
                    className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold select-none transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!selectedDriverId}
                    className="px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none disabled:opacity-50"
                  >
                    Confirm Assign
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
