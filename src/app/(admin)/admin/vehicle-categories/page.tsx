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
import { Plus, PencilSimple, Trash, X } from '@phosphor-icons/react';

export default function VehicleCategoriesPage() {
  const { data: categories = [], isLoading } = useGetVehicleCategoriesQuery();
  const [createCategory] = useCreateVehicleCategoryMutation();
  const [updateCategory] = useUpdateVehicleCategoryMutation();
  const [deleteCategory] = useDeleteVehicleCategoryMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<VehicleCategory | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('TRUCK');
  const [maxWeight, setMaxWeight] = useState(1000);
  const [boxLength, setBoxLength] = useState(3.5);
  const [boxWidth, setBoxWidth] = useState(1.8);
  const [boxHeight, setBoxHeight] = useState(2.0);

  const openCreateModal = () => {
    setEditingCategory(null);
    setName('');
    setVehicleType('TRUCK');
    setMaxWeight(1000);
    setBoxLength(3.5);
    setBoxWidth(1.8);
    setBoxHeight(2.0);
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
      } else {
        await createCategory(payload).unwrap();
      }
      setIsModalOpen(false);
    } catch (err) {
      alert('Action failed. Please check validation rules.');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this category?')) {
      try {
        await deleteCategory(id).unwrap();
      } catch (err) {
        alert('Could not delete category. Make sure it is not assigned to active vehicles.');
      }
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Vehicle Categories
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Standardize cargo capacities, load profiles, and dimensional constraints.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
        >
          <Plus size={16} weight="bold" />
          Create Category
        </button>
      </div>

      {/* Main Grid/List */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : categories.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          No categories found. Create a new category to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                    {cat.vehicleType}
                  </span>
                  <div className="flex items-center gap-1.5">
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
                </div>

                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 leading-tight">
                  {cat.name}
                </h3>

                <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="block text-slate-400 font-medium">Max Cargo Load</span>
                    <span className="font-semibold font-mono text-slate-700 dark:text-slate-350">
                      {cat.maxWeight.toLocaleString()} kg
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-400 font-medium">Box Dimensions</span>
                    <span className="font-semibold font-mono text-slate-700 dark:text-slate-350">
                      {cat.boxLength} x {cat.boxWidth} x {cat.boxHeight} m
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Dialog */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            {/* Modal Box */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {editingCategory ? 'Edit Category' : 'Create New Category'}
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
                    Category Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Medium Box Truck"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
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
                      Max Weight (kg)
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
                      min={0.1}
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
                      min={0.1}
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
                      min={0.1}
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
                    className="px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none"
                  >
                    {editingCategory ? 'Save Changes' : 'Create'}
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
