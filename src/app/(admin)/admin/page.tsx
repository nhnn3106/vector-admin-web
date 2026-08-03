'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  useGetVehiclesQuery,
  useGetDriversQuery,
  useGetTasksQuery,
  useGetIncidentsQuery,
  useGetBookingsQuery,
  useLazyGetAvailableVehiclesQuery,
} from '@/store/api/fleetApi';
import {
  Car,
  Users,
  Calendar,
  WarningOctagon,
  ListChecks,
  Clock,
  CheckCircle,
  XCircle,
  MagnifyingGlass,
} from '@phosphor-icons/react';

// Container Variants for stagger loading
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
  const { data: tasks = [] } = useGetTasksQuery();
  const { data: incidents = [] } = useGetIncidentsQuery();
  const { data: bookings = [] } = useGetBookingsQuery();

  // Availability Checker State
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [triggerCheck, { data: availableVehicleIds, isFetching: isChecking }] =
    useLazyGetAvailableVehiclesQuery();

  const handleCheckAvailability = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startAt || !endAt) return;
    // Format to ISO if necessary or format as ISO string
    triggerCheck({
      plannedStartAt: new Date(startAt).toISOString(),
      plannedEndAt: new Date(endAt).toISOString(),
    });
  };

  // Compute Metrics
  const activeVehicles = vehicles.filter((v) => v.status === 'ACTIVE').length;
  const busyDrivers = drivers.filter((d) => d.status === 'BUSY').length;
  const pendingTasks = tasks.filter((t) => ['ASSIGNED', 'EN_ROUTE', 'ARRIVED'].includes(t.status)).length;
  const activeIncidents = incidents.filter((i) => i.status !== 'RESOLVED').length;
  const activeBookings = bookings.filter((b) => ['BOOKED', 'IN_PROGRESS'].includes(b.status)).length;

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-8"
    >
      {/* Welcome Banner */}
      <motion.div variants={itemVariants} className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
          Dashboard Overview
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm max-w-[65ch]">
          Real-time metrics, live vehicle allocations, active booking schedules, and operational incident streams.
        </p>
      </motion.div>

      {/* Metrics Row */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5"
      >
        {/* Vehicles */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Active Vehicles
            </span>
            <div className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-2">
              {activeVehicles} <span className="text-sm font-normal text-slate-400">/ {vehicles.length}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <Car size={24} weight="duotone" />
          </div>
        </div>

        {/* Drivers */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Busy Drivers
            </span>
            <div className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-2">
              {busyDrivers} <span className="text-sm font-normal text-slate-400">/ {drivers.length}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
            <Users size={24} weight="duotone" />
          </div>
        </div>

        {/* Bookings */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Active Bookings
            </span>
            <div className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-2">
              {activeBookings}
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <Calendar size={24} weight="duotone" />
          </div>
        </div>

        {/* Tasks */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Ongoing Tasks
            </span>
            <div className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-2">
              {pendingTasks}
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-teal-500/10 text-teal-500 flex items-center justify-center">
            <ListChecks size={24} weight="duotone" />
          </div>
        </div>

        {/* Incidents */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Unresolved Incidents
            </span>
            <div className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-2">
              {activeIncidents}
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
            <WarningOctagon size={24} weight="duotone" />
          </div>
        </div>
      </motion.div>

      {/* Grid Content */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 lg:grid-cols-3 gap-8"
      >
        {/* Availability Checker Slot Widget */}
        <div className="lg:col-span-1 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-2">
              Quick Availability Checker
            </h3>
            <p className="text-slate-400 text-xs mb-6">
              Enter schedule windows to query unoccupied and eligible vehicles across active booking databases.
            </p>

            <form onSubmit={handleCheckAvailability} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Start Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  End Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={isChecking}
                className="w-full flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl py-3 shadow-md shadow-blue-500/10 transition-all select-none disabled:opacity-50"
              >
                <MagnifyingGlass size={16} />
                {isChecking ? 'Checking...' : 'Find Available Vehicles'}
              </button>
            </form>
          </div>

          {/* Results Area */}
          <div className="mt-8 pt-6 border-t border-slate-200/60 dark:border-slate-800/60">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
              Search Results
            </h4>
            {availableVehicleIds === undefined ? (
              <div className="text-slate-400 text-xs text-center py-4">
                Configure times above and press check
              </div>
            ) : availableVehicleIds.length === 0 ? (
              <div className="text-rose-500 text-xs text-center py-4 font-semibold">
                No vehicles available during this slot
              </div>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {availableVehicleIds.map((vId) => {
                  const details = vehicles.find((veh) => veh.id === vId);
                  return (
                    <div
                      key={vId}
                      className="flex items-center justify-between bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-900 rounded-xl p-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Car size={16} className="text-blue-500" />
                        <div>
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {details?.plateNumber || 'Unknown vehicle'}
                          </p>
                          <p className="text-[10px] text-slate-400 uppercase">
                            {details?.vehicleType || 'Unknown Type'}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">
                        {vId.substring(0, 8)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Live Tasks & Progress Stream */}
        <div className="lg:col-span-2 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-2">
              Ongoing Task Progress
            </h3>
            <p className="text-slate-400 text-xs mb-6">
              Listing active deliveries and collections currently en route or executing.
            </p>

            <div className="space-y-4 max-h-[460px] overflow-y-auto pr-2">
              {tasks.filter((t) => t.status !== 'SUCCESS' && t.status !== 'FAILED' && t.status !== 'CANCELLED').length === 0 ? (
                <div className="text-slate-400 text-sm text-center py-12">
                  No active tasks en route currently.
                </div>
              ) : (
                tasks
                  .filter((t) => t.status !== 'SUCCESS' && t.status !== 'FAILED' && t.status !== 'CANCELLED')
                  .slice(0, 5)
                  .map((task) => (
                    <div
                      key={task.id}
                      className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-900/60 rounded-xl p-4 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold uppercase">
                            {task.taskType}
                          </span>
                          <span className="font-mono text-slate-400 text-[10px]">
                            ORDER: {task.orderId.substring(0, 8)}
                          </span>
                        </div>
                        <p className="font-medium text-slate-700 dark:text-slate-300">
                          {task.address}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                            task.status === 'ASSIGNED'
                              ? 'bg-blue-500/10 border-blue-500/25 text-blue-500'
                              : task.status === 'EN_ROUTE'
                              ? 'bg-amber-500/10 border-amber-500/25 text-amber-500'
                              : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-500'
                          }`}
                        >
                          {task.status}
                        </span>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/60 flex justify-between items-center text-xs">
            <span className="text-slate-400">Showing last 5 active tasks</span>
            <Link href="/admin/tasks" className="text-blue-500 hover:underline font-semibold">
              Manage Tasks
            </Link>
          </div>
        </div>
      </motion.div>

      {/* Second Row: Incidents stream & Bookings overview */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 lg:grid-cols-3 gap-8"
      >
        {/* Recent Incidents Feed */}
        <div className="lg:col-span-1 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-2">
            Active Incidents Stream
          </h3>
          <p className="text-slate-400 text-xs mb-6">
            Immediate dispatch notifications regarding delays, route blocks, or vehicle damage.
          </p>

          <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
            {incidents.filter((inc) => inc.status !== 'RESOLVED').length === 0 ? (
              <div className="text-slate-400 text-xs text-center py-12">
                No open incident tickets logged.
              </div>
            ) : (
              incidents
                .filter((inc) => inc.status !== 'RESOLVED')
                .slice(0, 3)
                .map((inc) => (
                  <div
                    key={inc.id}
                    className="border-l-2 border-rose-500 bg-rose-500/5 dark:bg-rose-500/2 p-3 text-xs space-y-2 rounded-r-xl"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-rose-600 dark:text-rose-400 uppercase text-[10px]">
                        {inc.incidentType}
                      </span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                          inc.severity === 'CRITICAL'
                            ? 'bg-rose-600 text-white animate-pulse'
                            : inc.severity === 'HIGH'
                            ? 'bg-orange-500/20 text-orange-500'
                            : 'bg-yellow-500/20 text-yellow-500'
                        }`}
                      >
                        {inc.severity}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-350 italic">
                      "{inc.description}"
                    </p>
                    <div className="flex justify-between items-center text-[10px] text-slate-400">
                      <span>STATUS: {inc.status}</span>
                      <span>{new Date(inc.createdAt).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>

        {/* Bookings Overview Schedule */}
        <div className="lg:col-span-2 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-2">
              Shift Bookings Stream
            </h3>
            <p className="text-slate-400 text-xs mb-6">
              Assigned reservation slots for drivers, vehicles, and active delivery manifests.
            </p>

            <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
              {bookings.length === 0 ? (
                <div className="text-slate-400 text-sm text-center py-12">
                  No reservations configured in database.
                </div>
              ) : (
                bookings.slice(0, 4).map((b) => (
                  <div
                    key={b.id}
                    className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-xl p-4 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center">
                        <Clock size={18} />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {b.bookingCode}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Planned: {new Date(b.plannedStartAt).toLocaleDateString()} {new Date(b.plannedStartAt).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      {b.status === 'COMPLETED' ? (
                        <span className="flex items-center gap-1 text-emerald-500 text-[10px] font-bold">
                          <CheckCircle size={14} /> Completed
                        </span>
                      ) : b.status === 'CANCELLED' ? (
                        <span className="flex items-center gap-1 text-slate-400 text-[10px] font-bold">
                          <XCircle size={14} /> Cancelled
                        </span>
                      ) : b.status === 'IN_PROGRESS' ? (
                        <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500 border border-blue-500/20 text-[9px] font-bold uppercase animate-pulse">
                          Running
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 text-[9px] font-bold uppercase">
                          Scheduled
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/60 flex justify-between items-center text-xs">
            <span className="text-slate-400">Showing last bookings</span>
            <Link href="/admin/bookings" className="text-blue-500 hover:underline font-semibold">
              Manage Bookings
            </Link>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
