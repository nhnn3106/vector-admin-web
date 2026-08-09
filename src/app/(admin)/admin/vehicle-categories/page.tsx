'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetVehicleCategoriesQuery,
  useCreateVehicleCategoryMutation,
  useUpdateVehicleCategoryMutation,
  useDeleteVehicleCategoryMutation,
} from '@/store/api/fleetApi';
import { VehicleCategory, VehicleType } from '@/types/fleet';
import { Plus, PencilSimple, Trash, X, Tag as TagIcon, CircleNotch } from '@phosphor-icons/react';
import toast from 'react-hot-toast';

export default function VehicleCategoriesPage() {
  const { data: categories = [], isLoading } = useGetVehicleCategoriesQuery();
  const [createCategory, { isLoading: isCreating }] = useCreateVehicleCategoryMutation();
  const [updateCategory, { isLoading: isUpdating }] = useUpdateVehicleCategoryMutation();

  const isSaving = isCreating || isUpdating;
  const [deleteCategory] = useDeleteVehicleCategoryMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<VehicleCategory | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('TRUCK');
  const [maxWeight, setMaxWeight] = useState(1500);
  const [boxLength, setBoxLength] = useState(4.2);
  const [boxWidth, setBoxWidth] = useState(2.0);
  const [boxHeight, setBoxHeight] = useState(2.2);

  const openCreateModal = () => {
    setEditingCategory(null);
    setName('');
    setVehicleType('TRUCK');
    setMaxWeight(1500);
    setBoxLength(4.2);
    setBoxWidth(2.0);
    setBoxHeight(2.2);
    setIsModalOpen(true);
  };

  const openEditModal = (cat: VehicleCategory) => {
    setEditingCategory(cat);
    setName(cat.name);
    setVehicleType(cat.vehicleType);
    setMaxWeight(cat.maxWeight);
    setBoxLength(cat.boxLength);
    setBoxWidth(cat.boxWidth);
    setBoxHeight(cat.boxHeight);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { name, vehicleType, maxWeight, boxLength, boxWidth, boxHeight };

    try {
      if (editingCategory) {
        await updateCategory({ id: editingCategory.id, body: payload }).unwrap();
        toast.success('Cập nhật danh mục thành công!');
      } else {
        await createCategory(payload).unwrap();
        toast.success('Thêm danh mục thành công!');
      }
      setIsModalOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Thao tác thất bại. Vui lòng kiểm tra lại thông tin nhập.');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Bạn có chắc chắn muốn xóa danh mục này khỏi Master Data?')) {
      try {
        // Assume you have a delete mutation if needed. For now just placeholder
        toast.error('Chức năng xóa đang được hoàn thiện!');
      } catch (err: any) {
        toast.error(err?.data?.message || 'Không thể xóa danh mục đang được gán cho phương tiện active.');
      }
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-3">
            <TagIcon size={30} className="text-blue-500" />
            Thiết Lập Danh Mục Xe (Master Data)
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Định nghĩa thông số tiêu chuẩn cho từng loại xe tải: kích thước thùng (Dài x Rộng x Cao) và tải trọng tối đa.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
        >
          <Plus size={16} weight="bold" />
          Tạo Danh Mục Mới
        </button>
      </div>

      {/* Main Data Table */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : categories.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          Chưa có danh mục xe nào. Tạo danh mục xe mới để làm chuẩn Master Data.
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">Tên Danh Mục</th>
                  <th className="px-6 py-4">Loại Phương Tiện</th>
                  <th className="px-6 py-4">Tải Trọng Tối Đa</th>
                  <th className="px-6 py-4">Kích Thước Thùng (D x R x C)</th>
                  <th className="px-6 py-4">Thể Tích Thùng (CBM)</th>
                  <th className="px-6 py-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {categories.map((cat) => {
                  const cbm = (cat.boxLength * cat.boxWidth * cat.boxHeight).toFixed(2);
                  const tonnes = (cat.maxWeight / 1000).toFixed(1);

                  return (
                    <tr key={cat.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors">
                      <td className="px-6 py-4 font-bold text-slate-800 dark:text-slate-100">
                        {cat.name}
                      </td>
                      <td className="px-6 py-4 font-semibold text-blue-500 uppercase">
                        {cat.vehicleType === 'TRUCK' ? '🚛 XE TẢI' : cat.vehicleType}
                      </td>
                      <td className="px-6 py-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                        {tonnes} Tấn <span className="text-[10px] text-slate-400 font-normal">({cat.maxWeight.toLocaleString()} kg)</span>
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-600 dark:text-slate-400">
                        {cat.boxLength}m x {cat.boxWidth}m x {cat.boxHeight}m
                      </td>
                      <td className="px-6 py-4 font-mono font-bold text-blue-600 dark:text-blue-400">
                        {cbm} m³
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(cat)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <PencilSimple size={16} />
                          </button>
                          <button
                            onClick={() => handleDelete(cat.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Trash size={16} />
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

      {/* Modal CRUD Dialog */}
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
              className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {editingCategory ? 'Chỉnh Sửa Danh Mục Master' : 'Tạo Danh Mục Master Data Mới'}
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
                    Tên Loại Xe Tải
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Xe tải thùng bạt 5 tấn dài"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Phân Loại Phương Tiện
                    </label>
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    >
                      <option value="TRUCK">TRUCK (Xe tải)</option>
                      <option value="VAN">VAN (Xe van)</option>
                      <option value="MOTORBIKE">MOTORBIKE (Xe máy)</option>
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
                      Chiều Dài (m)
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
                      Chiều Rộng (m)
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
                      Chiều Cao (m)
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
                    {editingCategory ? 'Lưu Thay Đổi' : 'Tạo Danh Mục'}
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
