'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetDriversQuery,
  useCreateDriverMutation,
  useUpdateDriverMutation,
  useUpdateDriverStatusMutation,
} from '@/store/api/fleetApi';
import { Driver, DriverStatus } from '@/types/fleet';
import { Plus, PencilSimple, X, Shield, SteeringWheel } from '@phosphor-icons/react';

export default function DriversPage() {
  const { data: drivers = [], isLoading } = useGetDriversQuery();
  const [createDriver] = useCreateDriverMutation();
  const [updateDriver] = useUpdateDriverMutation();
  const [updateDriverStatus] = useUpdateDriverStatusMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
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

  const openEditModal = (driver: Driver) => {
    setEditingDriver(driver);
    setUserId(driver.userId);
    setLicenseNumber(driver.licenseNumber);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (editingDriver) {
        await updateDriver({ id: editingDriver.id, body: { licenseNumber } }).unwrap();
      } else {
        await createDriver({ userId, licenseNumber }).unwrap();
      }
      setIsModalOpen(false);
    } catch (err) {
      alert('Action failed. Make sure user ID is unique and valid.');
    }
  };

  const handleStatusChange = async (id: string, currentStatus: DriverStatus) => {
    let nextStatus: DriverStatus = 'AVAILABLE';
    if (currentStatus === 'AVAILABLE') nextStatus = 'OFFLINE';
    else if (currentStatus === 'OFFLINE') nextStatus = 'AVAILABLE';
    else {
      alert('Driver is currently BUSY on an assignment. Revoke vehicle assignment first.');
      return;
    }

    try {
      await updateDriverStatus({ id, status: nextStatus }).unwrap();
    } catch (err) {
      alert('Failed to update driver status.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Drivers Register
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Manage active driver personnel, check license status, and control roster states.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
        >
          <Plus size={16} weight="bold" />
          Onboard Driver
        </button>
      </div>

      {/* Main Grid/List */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : drivers.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          No driver profiles found. Onboard a new driver to get started.
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
                  <th className="px-6 py-4">Driver Profile</th>
                  <th className="px-6 py-4">License Number</th>
                  <th className="px-6 py-4">Assigned Vehicle</th>
                  <th className="px-6 py-4">Duty Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {drivers.map((driver) => (
                  <tr key={driver.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/20 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
                          <SteeringWheel size={18} />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-slate-350">
                            Driver Profile
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            ID: {driver.id.substring(0, 8)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono font-medium text-slate-600 dark:text-slate-400">
                      {driver.licenseNumber}
                    </td>
                    <td className="px-6 py-4 font-mono text-slate-400">
                      {driver.currentVehicleId ? (
                        <span className="text-blue-500 dark:text-blue-400 font-semibold">
                          {driver.currentVehicleId.substring(0, 8)}
                        </span>
                      ) : (
                        'Unassigned'
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => handleStatusChange(driver.id, driver.status)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all ${
                          driver.status === 'AVAILABLE'
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-450 hover:bg-emerald-500/20'
                            : driver.status === 'BUSY'
                            ? 'bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-450 cursor-not-allowed'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {driver.status}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => openEditModal(driver)}
                        className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <PencilSimple size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {editingDriver ? 'Edit Driver Details' : 'Onboard Driver'}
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
                    User IAM Link UUID
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!!editingDriver}
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    License Number
                  </label>
                  <input
                    type="text"
                    required
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    placeholder="e.g. DL-98342749"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                  />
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
                    className="px-5 py-3 rounded-xl bg-blue-50 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none"
                  >
                    {editingDriver ? 'Save Details' : 'Onboard'}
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
