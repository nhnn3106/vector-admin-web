'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetTasksQuery,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useUpdateTaskStatusMutation,
} from '@/store/api/fleetApi';
import { Task, TaskStatus, TaskType } from '@/types/fleet';
import { Plus, PencilSimple, X, ArrowRight, ShieldCheck, Prohibit } from '@phosphor-icons/react';

export default function TasksPage() {
  // Filters
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('');
  const [filterOrderId, setFilterOrderId] = useState<string>('');

  const { data: tasks = [], isLoading } = useGetTasksQuery({
    status: filterStatus ? (filterStatus as TaskStatus) : undefined,
    taskType: filterType ? (filterType as TaskType) : undefined,
    orderId: filterOrderId ? filterOrderId : undefined,
  });

  const [createTask] = useCreateTaskMutation();
  const [updateTask] = useUpdateTaskMutation();
  const [updateTaskStatus] = useUpdateTaskStatusMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  // Form State
  const [orderId, setOrderId] = useState('');
  const [manifestId, setManifestId] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('PICKUP');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(10.762622);
  const [lng, setLng] = useState(106.660172);
  const [sequenceOrder, setSequenceOrder] = useState(1);

  const openCreateModal = () => {
    setEditingTask(null);
    setOrderId('');
    setManifestId('');
    setTaskType('PICKUP');
    setAddress('');
    setLat(10.762622);
    setLng(106.660172);
    setSequenceOrder(1);
    setIsModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setOrderId(task.orderId);
    setManifestId(task.manifestId || '');
    setTaskType(task.taskType);
    setAddress(task.address);
    setLat(task.lat);
    setLng(task.lng);
    setSequenceOrder(task.sequenceOrder);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      orderId,
      manifestId: manifestId || undefined,
      taskType,
      address,
      lat,
      lng,
      sequenceOrder,
    };

    try {
      if (editingTask) {
        await updateTask({ id: editingTask.id, body: payload }).unwrap();
      } else {
        await createTask(payload).unwrap();
      }
      setIsModalOpen(false);
    } catch (err) {
      alert('Action failed. Verify UUID formats and that orderId is unique.');
    }
  };

  const handleAdvanceStatus = async (id: string, current: TaskStatus, next: TaskStatus) => {
    try {
      await updateTaskStatus({ id, status: next }).unwrap();
    } catch (err) {
      alert('Failed to advance task status: transition is prohibited.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Delivery Tasks
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Dispatch items, monitor transit steps, and record route execution milestones.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
        >
          <Plus size={16} weight="bold" />
          Create Task
        </button>
      </div>

      {/* Filters Bar */}
      <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Status
          </label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="ASSIGNED">ASSIGNED</option>
            <option value="EN_ROUTE">EN_ROUTE</option>
            <option value="ARRIVED">ARRIVED</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILED">FAILED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Type
          </label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-blue-500"
          >
            <option value="">All Types</option>
            <option value="PICKUP">PICKUP</option>
            <option value="DELIVERY">DELIVERY</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Search Order ID
          </label>
          <input
            type="text"
            value={filterOrderId}
            onChange={(e) => setFilterOrderId(e.target.value)}
            placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-blue-500 font-mono"
          />
        </div>
      </div>

      {/* Main Grid/List */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          No tasks found matching current filters.
        </div>
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <span className="px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase">
                    {task.taskType}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    ORDER: {task.orderId}
                  </span>
                  {task.manifestId && (
                    <span className="font-mono text-[10px] text-slate-400">
                      MANIFEST: {task.manifestId.substring(0, 8)}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-semibold text-slate-700 dark:text-slate-350">
                  {task.address}
                </h3>
                <p className="text-[10px] font-mono text-slate-400">
                  Coords: {task.lat.toFixed(6)}, {task.lng.toFixed(6)} | Sequence: {task.sequenceOrder}
                </p>
              </div>

              {/* Status Progression Flow & Actions */}
              <div className="flex items-center gap-4 self-start md:self-auto">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border uppercase ${
                    task.status === 'SUCCESS'
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
                      : task.status === 'FAILED'
                      ? 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                      : task.status === 'CANCELLED'
                      ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                      : task.status === 'ASSIGNED'
                      ? 'bg-blue-500/10 border-blue-500/20 text-blue-500'
                      : 'bg-amber-500/10 border-amber-500/20 text-amber-500'
                  }`}
                >
                  {task.status}
                </span>

                {/* Transition Controls */}
                {task.status === 'ASSIGNED' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAdvanceStatus(task.id, task.status, 'EN_ROUTE')}
                      className="flex items-center gap-1.5 bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                    >
                      Start Route <ArrowRight size={14} />
                    </button>
                    <button
                      onClick={() => handleAdvanceStatus(task.id, task.status, 'CANCELLED')}
                      className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {task.status === 'EN_ROUTE' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAdvanceStatus(task.id, task.status, 'ARRIVED')}
                      className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                    >
                      Arrived <ArrowRight size={14} />
                    </button>
                    <button
                      onClick={() => handleAdvanceStatus(task.id, task.status, 'CANCELLED')}
                      className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {task.status === 'ARRIVED' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAdvanceStatus(task.id, task.status, 'SUCCESS')}
                      className="flex items-center gap-1 bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                    >
                      <ShieldCheck size={14} /> Success
                    </button>
                    <button
                      onClick={() => handleAdvanceStatus(task.id, task.status, 'FAILED')}
                      className="flex items-center gap-1 bg-rose-500 hover:bg-rose-600 text-white px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                    >
                      <Prohibit size={14} /> Fail
                    </button>
                    <button
                      onClick={() => handleAdvanceStatus(task.id, task.status, 'CANCELLED')}
                      className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {/* Edit details */}
                {!['SUCCESS', 'FAILED', 'CANCELLED'].includes(task.status) && (
                  <button
                    onClick={() => openEditModal(task)}
                    className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <PencilSimple size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Dialog */}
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
                  {editingTask ? 'Edit Task Details' : 'Create Delivery Task'}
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
                    Order ID UUID
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!!editingTask}
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono disabled:opacity-50"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Manifest ID UUID (Optional)
                    </label>
                    <input
                      type="text"
                      value={manifestId}
                      onChange={(e) => setManifestId(e.target.value)}
                      placeholder="e.g. 550e8400-e29b-41d4"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Task Type
                    </label>
                    <select
                      value={taskType}
                      onChange={(e) => setTaskType(e.target.value as TaskType)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    >
                      <option value="PICKUP">PICKUP</option>
                      <option value="DELIVERY">DELIVERY</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Address
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. 123 Nguyen Trai, Q.5, HCMC"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      required
                      value={lat}
                      onChange={(e) => setLat(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      required
                      value={lng}
                      onChange={(e) => setLng(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Sequence Order
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={sequenceOrder}
                      onChange={(e) => setSequenceOrder(Number(e.target.value))}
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
                    {editingTask ? 'Save Changes' : 'Create'}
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
