'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetDriversQuery,
  useCreateDriverMutation,
  useUpdateDriverMutation,
  useUpdateDriverStatusMutation,
  useLazyGetDriverByIdQuery,
} from '@/store/api/fleetApi';
import { Driver, DriverStatus } from '@/types/fleet';
import {
  Plus,
  PencilSimple,
  X,
  SteeringWheel,
  Eye,
  LockKey,
  ArrowsClockwise,
  CircleNotch,
  Wallet,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';

export default function DriversPage() {
  const router = useRouter();
  const { data: drivers = [], isLoading } = useGetDriversQuery();
  const [createDriver, { isLoading: isCreating }] = useCreateDriverMutation();
  const [updateDriver, { isLoading: isUpdating }] = useUpdateDriverMutation();
  const [updateDriverStatus, { isLoading: isUpdatingStatus }] = useUpdateDriverStatusMutation();

  const isSaving = isCreating || isUpdating;

  // Lazy Query for Detail Modal
  const [fetchDriverDetail, { data: selectedDriver, isFetching: isFetchingDetail }] =
    useLazyGetDriverByIdQuery();

  // State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);

  // Form State
  const [userId, setUserId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');

  const openCreateModal = () => {
    setEditingDriver(null);
    setUserId('');
    setLicenseNumber('');
    setIsModalOpen(true);
  };

  const openEditModal = (driver: Driver, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingDriver(driver);
    setUserId(driver.userId);
    setLicenseNumber(driver.licenseNumber);
    setIsModalOpen(true);
  };

  const handleRowClick = (driverId: string) => {
    setIsDetailModalOpen(true);
    fetchDriverDetail(driverId);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDriver) {
        await updateDriver({ id: editingDriver.id, body: { licenseNumber } }).unwrap();
        toast.success('Cập nhật bằng lái thành công!');
      } else {
        await createDriver({ userId, licenseNumber }).unwrap();
        toast.success('Đăng ký tài xế mới thành công!');
      }
      setIsModalOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Thao tác thất bại. Mã người dùng (User ID) phải là duy nhất.');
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
            Quản Lý Nhân Sự Tài Xế (Drivers Roster)
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Quản lý danh sách tài xế đang hoạt động, cập nhật bằng lái và phân quyền khả dụng.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
        >
          <Plus size={16} weight="bold" />
          Thêm Tài Xế Mới
        </button>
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
                  <th className="px-6 py-4">Số Bằng Lái</th>
                  <th className="px-6 py-4">Xe Đang Phụ Trách</th>
                  <th className="px-6 py-4">Trạng Thái Hoạt Động</th>
                  <th className="px-6 py-4 text-right">Thao Tác Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {drivers.map((driver) => (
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
                            Tài Xế #{driver.id.substring(0, 6)}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            ID: {driver.id.substring(0, 8)}
                          </p>
                        </div>
                      </div>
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
                      {driver.currentVehicleId ? (
                        <span className="px-2 py-1 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold">
                          XE: {driver.currentVehicleId.substring(0, 8)}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Chưa gán xe</span>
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
                          onClick={(e) => openEditModal(driver, e)}
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <PencilSimple size={16} />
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

      {/* Lazy Loading Modal Detail */}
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
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <SteeringWheel size={22} className="text-blue-500" />
                  Hồ Sơ Chi Tiết Tài Xế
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
                  Đang tải dữ liệu tài xế từ API...
                </div>
              ) : selectedDriver ? (
                <div className="space-y-4 text-xs">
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

                  <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                    <span className="text-slate-400 font-semibold">XE ĐANG ĐƯỢC GÁN:</span>
                    <p className="font-mono text-slate-700 dark:text-slate-300 font-bold mt-1">
                      {selectedDriver.currentVehicleId || 'Chưa gán xe tải nào.'}
                    </p>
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

      {/* Create/Edit Modal */}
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
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {editingDriver ? 'Cập Nhật Hồ Sơ Tài Xế' : 'Thêm Tài Xế Mới'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-250"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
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
                    onClick={() => setIsModalOpen(false)}
                    className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-850 text-sm font-semibold"
                  >
                    Hủy
                  </button>
                  <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none"
                >
                  {isSaving && <CircleNotch size={16} className="animate-spin" />}
                  {editingDriver ? 'Lưu Thay Đổi' : 'Tạo Tài Xế'}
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
