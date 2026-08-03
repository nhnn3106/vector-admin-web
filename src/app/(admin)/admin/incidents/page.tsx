'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetIncidentsQuery,
  useGetDriversQuery,
  useGetTasksQuery,
  useReportIncidentMutation,
  useUpdateIncidentDetailsMutation,
  useUpdateIncidentStatusMutation,
} from '@/store/api/fleetApi';
import { Incident, IncidentType, IncidentSeverity, IncidentStatus } from '@/types/fleet';
import { Plus, X, PencilSimple, Wrench, ShieldWarning, TrafficCone, CloudRain, WarningCircle } from '@phosphor-icons/react';

export default function IncidentsPage() {
  const [filterType, setFilterType] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  const { data: incidents = [], isLoading } = useGetIncidentsQuery({
    incidentType: filterType ? (filterType as IncidentType) : undefined,
    status: filterStatus ? (filterStatus as IncidentStatus) : undefined,
  });
  const { data: drivers = [] } = useGetDriversQuery();
  const { data: tasks = [] } = useGetTasksQuery();

  const [reportIncident] = useReportIncidentMutation();
  const [updateIncidentDetails] = useUpdateIncidentDetailsMutation();
  const [updateIncidentStatus] = useUpdateIncidentStatusMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIncident, setEditingIncident] = useState<Incident | null>(null);

  // Form State
  const [driverId, setDriverId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [incidentType, setIncidentType] = useState<IncidentType>('BREAKDOWN');
  const [severity, setSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [description, setDescription] = useState('');
  const [lat, setLat] = useState(10.762622);
  const [lng, setLng] = useState(106.660172);
  const [evidenceImages, setEvidenceImages] = useState('');

  const selectedDriver = drivers.find((d) => d.id === driverId);
  const matchedVehicleId = selectedDriver?.currentVehicleId || '';

  const openCreateModal = () => {
    setEditingIncident(null);
    setDriverId('');
    setTaskId('');
    setIncidentType('BREAKDOWN');
    setSeverity('MEDIUM');
    setDescription('');
    setLat(10.762622);
    setLng(106.660172);
    setEvidenceImages('');
    setIsModalOpen(true);
  };

  const openEditModal = (inc: Incident) => {
    setEditingIncident(inc);
    setSeverity(inc.severity);
    setDescription(inc.description);
    setEvidenceImages(inc.evidenceImages);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (editingIncident) {
        await updateIncidentDetails({
          id: editingIncident.id,
          body: { severity, description, evidenceImages },
        }).unwrap();
      } else {
        await reportIncident({
          driverId,
          taskId,
          vehicleId: matchedVehicleId || undefined,
          incidentType,
          severity,
          description,
          lat,
          lng,
          evidenceImages,
        }).unwrap();
      }
      setIsModalOpen(false);
    } catch (err) {
      alert('Action failed. Verify coordinates are valid and driver matches incident constraints.');
    }
  };

  const handleStatusChange = async (id: string, currentStatus: IncidentStatus) => {
    let nextStatus: IncidentStatus = 'REPORTED';
    if (currentStatus === 'REPORTED') nextStatus = 'PROCESSING';
    else if (currentStatus === 'PROCESSING') nextStatus = 'RESOLVED';
    else return;

    try {
      await updateIncidentStatus({ id, incidentStatus: nextStatus }).unwrap();
    } catch (err) {
      alert('Failed to update incident status.');
    }
  };

  const getIncidentIcon = (type: IncidentType) => {
    switch (type) {
      case 'BREAKDOWN':
        return <Wrench size={18} />;
      case 'ACCIDENT':
        return <ShieldWarning size={18} />;
      case 'TRAFFIC_JAM':
        return <TrafficCone size={18} />;
      case 'WEATHER':
        return <CloudRain size={18} />;
      default:
        return <WarningCircle size={18} />;
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Incidents Center
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Track route blocks, breakdown reports, accidents, and update coordination status.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm rounded-xl px-5 py-3 shadow-md shadow-blue-500/10 transition-all select-none"
        >
          <Plus size={16} weight="bold" />
          Report Incident
        </button>
      </div>

      {/* Filters Bar */}
      <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4 max-w-lg">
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
            <option value="BREAKDOWN">BREAKDOWN</option>
            <option value="ACCIDENT">ACCIDENT</option>
            <option value="WEATHER">WEATHER</option>
            <option value="TRAFFIC_JAM">TRAFFIC_JAM</option>
          </select>
        </div>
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
            <option value="REPORTED">REPORTED</option>
            <option value="PROCESSING">PROCESSING</option>
            <option value="RESOLVED">RESOLVED</option>
          </select>
        </div>
      </div>

      {/* Main Listing */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          No incident logs registered.
        </div>
      ) : (
        <div className="space-y-4">
          {incidents.map((inc) => (
            <div
              key={inc.id}
              className={`bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 border-l-4 ${
                inc.status === 'RESOLVED'
                  ? 'border-l-emerald-500'
                  : inc.severity === 'CRITICAL' || inc.severity === 'HIGH'
                  ? 'border-l-rose-500'
                  : 'border-l-yellow-500'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 font-semibold text-[10px] text-slate-500 uppercase">
                    {getIncidentIcon(inc.incidentType)}
                    {inc.incidentType}
                  </span>
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                      inc.severity === 'CRITICAL'
                        ? 'bg-rose-500 text-white animate-pulse'
                        : inc.severity === 'HIGH'
                        ? 'bg-orange-500/20 text-orange-500'
                        : 'bg-yellow-500/20 text-yellow-500'
                    }`}
                  >
                    {inc.severity}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    ID: {inc.id.substring(0, 8)}
                  </span>
                </div>
                <p className="font-semibold text-slate-700 dark:text-slate-350">
                  "{inc.description}"
                </p>
                <div className="text-[10px] text-slate-400 flex items-center gap-4">
                  <span>Task: {inc.taskId.substring(0, 8)}</span>
                  <span>Driver: {inc.driverId.substring(0, 8)}</span>
                  {inc.resolvedAt && (
                    <span className="text-emerald-500">
                      Resolved at: {new Date(inc.resolvedAt).toLocaleString()}
                    </span>
                  )}
                </div>
              </div>

              {/* Operations & Status */}
              <div className="flex items-center gap-4 self-start md:self-auto">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border uppercase ${
                    inc.status === 'RESOLVED'
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
                      : inc.status === 'PROCESSING'
                      ? 'bg-yellow-500/10 border-yellow-500/20 text-yellow-600 dark:text-yellow-450'
                      : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                  }`}
                >
                  {inc.status}
                </span>

                {inc.status !== 'RESOLVED' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleStatusChange(inc.id, inc.status)}
                      className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                    >
                      {inc.status === 'REPORTED' ? 'Process Ticket' : 'Resolve Ticket'}
                    </button>
                    <button
                      onClick={() => openEditModal(inc)}
                      className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <PencilSimple size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Incident Modal Dialog */}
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
                  {editingIncident ? 'Update Incident Details' : 'Report Logged Incident'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-250 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                {!editingIncident && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                        Active Driver
                      </label>
                      <select
                        value={driverId}
                        onChange={(e) => setDriverId(e.target.value)}
                        required
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                      >
                        <option value="">Select a driver...</option>
                        {drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            License: {d.licenseNumber} (ID: {d.id.substring(0, 8)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                        Assigned Task
                      </label>
                      <select
                        value={taskId}
                        onChange={(e) => setTaskId(e.target.value)}
                        required
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                      >
                        <option value="">Select task address...</option>
                        {tasks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.address.substring(0, 20)}... (ID: {t.id.substring(0, 8)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  {!editingIncident && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                        Incident Type
                      </label>
                      <select
                        value={incidentType}
                        onChange={(e) => setIncidentType(e.target.value as IncidentType)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                      >
                        <option value="BREAKDOWN">BREAKDOWN</option>
                        <option value="ACCIDENT">ACCIDENT</option>
                        <option value="WEATHER">WEATHER</option>
                        <option value="TRAFFIC_JAM">TRAFFIC_JAM</option>
                      </select>
                    </div>
                  )}

                  <div className={editingIncident ? 'col-span-2' : ''}>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Severity Level
                    </label>
                    <select
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                    >
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="CRITICAL">CRITICAL</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Description Notes
                  </label>
                  <textarea
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe vehicle issues, roadblocks, or accident details..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors h-24 resize-none"
                  />
                </div>

                {!editingIncident && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                        GPS Latitude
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
                        GPS Longitude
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
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Evidence Image URLs (Comma Separated)
                  </label>
                  <input
                    type="text"
                    value={evidenceImages}
                    onChange={(e) => setEvidenceImages(e.target.value)}
                    placeholder="e.g. https://storage.vector.com/incidents/img1.jpg"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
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
                    className="px-5 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 active:scale-[0.98] text-white font-semibold text-sm shadow-md shadow-blue-500/10 transition-all select-none"
                  >
                    {editingIncident ? 'Update details' : 'Submit Log'}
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
