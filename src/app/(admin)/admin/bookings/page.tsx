'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetBookingsQuery,
  useGetVehiclesQuery,
  useGetDriversQuery,
  useCreateBookingMutation,
  useStartBookingMutation,
  useCompleteBookingMutation,
  useCancelBookingMutation,
} from '@/store/api/fleetApi';
import { VehicleBooking, VehicleBookingStatus } from '@/types/fleet';
import { Plus, X, Play, CheckCircle, XCircle } from '@phosphor-icons/react';

export default function BookingsPage() {
  const [filterStatus, setFilterStatus] = useState<string>('');
  const { data: bookings = [], isLoading } = useGetBookingsQuery({
    status: filterStatus ? (filterStatus as VehicleBookingStatus) : undefined,
  });
  const { data: vehicles = [] } = useGetVehiclesQuery();
  const { data: drivers = [] } = useGetDriversQuery();

  const [createBooking] = useCreateBookingMutation();
  const [startBooking] = useStartBookingMutation();
  const [completeBooking] = useCompleteBookingMutation();
  const [cancelBooking] = useCancelBookingMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form State
  const [driverId, setDriverId] = useState('');
  const [plannedStartAt, setPlannedStartAt] = useState('');
  const [plannedEndAt, setPlannedEndAt] = useState('');
  const [note, setNote] = useState('');

  // Selected driver's assigned vehicle ID
  const selectedDriver = drivers.find((d) => d.id === driverId);
  const matchedVehicleId = selectedDriver?.currentVehicleId || '';
  const matchedVehicle = vehicles.find((v) => v.id === matchedVehicleId);

  const openCreateModal = () => {
    setDriverId('');
    setPlannedStartAt('');
    setPlannedEndAt('');
    setNote('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverId || !matchedVehicleId) {
      alert('The selected driver must have an active vehicle assignment before booking.');
      return;
    }

    try {
      await createBooking({
        driverId,
        vehicleId: matchedVehicleId,
        plannedStartAt: new Date(plannedStartAt).toISOString(),
        plannedEndAt: new Date(plannedEndAt).toISOString(),
        note: note || undefined,
      }).unwrap();
      setIsModalOpen(false);
    } catch (err) {
      alert('Booking slot conflicts or validation failed.');
    }
  };

  const handleStart = async (id: string) => {
    try {
      await startBooking(id).unwrap();
    } catch (err) {
      alert('Failed to start booking.');
    }
  };

  const handleComplete = async (id: string) => {
    try {
      await completeBooking(id).unwrap();
    } catch (err) {
      alert('Failed to complete booking.');
    }
  };

  const handleCancel = async (id: string) => {
    if (confirm('Cancel this shift booking?')) {
      try {
        await cancelBooking(id).unwrap();
      } catch (err) {
        alert('Failed to cancel booking.');
      }
    }
  };

  // Drivers who are active/BUSY and have an assigned vehicle
  const eligibleDrivers = drivers.filter(
    (d) => d.status === 'BUSY' && d.currentVehicleId
  );

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Shift Bookings
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Reserve operating hours for paired drivers and vehicles to execute logistics routes.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
        >
          <Plus size={16} weight="bold" />
          Reserve Slot
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-5 shadow-sm max-w-xs">
        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
          Status Filter
        </label>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-blue-500"
        >
          <option value="">All Statuses</option>
          <option value="BOOKED">BOOKED</option>
          <option value="IN_PROGRESS">IN_PROGRESS</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
      </div>

      {/* Main Grid/List */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          No bookings logged. Click Reserve Slot to create a booking schedule.
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const linkedDriver = drivers.find((d) => d.id === b.driverId);
            const linkedVehicle = vehicles.find((v) => v.id === b.vehicleId);

            return (
              <div
                key={b.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-350 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded">
                      {b.bookingCode}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      ID: {b.id.substring(0, 8)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs mt-3">
                    <div>
                      <span className="block text-slate-400 font-medium">Driver & Vehicle</span>
                      <p className="font-semibold text-slate-700 dark:text-slate-300">
                        Plate: {linkedVehicle?.plateNumber || 'Unknown'}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        License: {linkedDriver?.licenseNumber || 'Unknown'}
                      </p>
                    </div>

                    <div>
                      <span className="block text-slate-400 font-medium">Planned Schedule</span>
                      <p className="font-semibold text-slate-700 dark:text-slate-350">
                        Start: {new Date(b.plannedStartAt).toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        End: {new Date(b.plannedEndAt).toLocaleString()}
                      </p>
                    </div>

                    {b.note && (
                      <div>
                        <span className="block text-slate-400 font-medium">Booking Notes</span>
                        <p className="text-slate-650 dark:text-slate-350 italic">
                          "{b.note}"
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Operations & Status */}
                <div className="flex items-center gap-4 self-start lg:self-auto">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold border uppercase ${
                      b.status === 'COMPLETED'
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
                        : b.status === 'CANCELLED'
                        ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                        : b.status === 'IN_PROGRESS'
                        ? 'bg-blue-500/10 border-blue-500/20 text-blue-500'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {b.status}
                  </span>

                  {b.status === 'BOOKED' && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleStart(b.id)}
                        className="flex items-center gap-1 bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                      >
                        <Play size={14} /> Start Shift
                      </button>
                      <button
                        onClick={() => handleCancel(b.id)}
                        className="flex items-center gap-1 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                      >
                        <XCircle size={14} /> Cancel
                      </button>
                    </div>
                  )}

                  {b.status === 'IN_PROGRESS' && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleComplete(b.id)}
                        className="flex items-center gap-1 bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                      >
                        <CheckCircle size={14} /> Complete Shift
                      </button>
                      <button
                        onClick={() => handleCancel(b.id)}
                        className="flex items-center gap-1 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                      >
                        <XCircle size={14} /> Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Booking Creation Modal */}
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
                  Reserve Shift Slot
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
                    Select Driver (Assigned Only)
                  </label>
                  {eligibleDrivers.length === 0 ? (
                    <p className="text-xs text-rose-500 font-semibold py-2">
                      No drivers are currently active and assigned to a vehicle. Assign a vehicle first.
                    </p>
                  ) : (
                    <select
                      value={driverId}
                      onChange={(e) => setDriverId(e.target.value)}
                      required
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    >
                      <option value="">Choose a driver...</option>
                      {eligibleDrivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          License: {d.licenseNumber} (ID: {d.id.substring(0, 8)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Auto Matched Vehicle Display */}
                {matchedVehicle && (
                  <div className="bg-blue-500/5 dark:bg-blue-500/2 border border-blue-500/10 rounded-xl p-3 text-xs">
                    <span className="block text-[10px] font-semibold text-slate-400 uppercase">
                      Auto-Matched Vehicle
                    </span>
                    <p className="font-bold text-slate-800 dark:text-slate-200 mt-1">
                      {matchedVehicle.plateNumber} ({matchedVehicle.vehicleType})
                    </p>
                    <p className="text-[10px] text-slate-400">
                      ID: {matchedVehicle.id}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Planned Start Time
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={plannedStartAt}
                      onChange={(e) => setPlannedStartAt(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Planned End Time
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={plannedEndAt}
                      onChange={(e) => setPlannedEndAt(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Shift Note
                  </label>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Route A delivery manifest slot"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors h-24 resize-none"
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
                    disabled={!driverId}
                    className="px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none disabled:opacity-50"
                  >
                    Reserve Slot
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
