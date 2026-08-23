'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Map, { Source, Layer, Marker, Popup } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
// @ts-ignore
import MapboxLanguage from '@mapbox/mapbox-gl-language';
import toast from 'react-hot-toast';
import {
  Path,
  Package,
  Play,
  Clock,
  MapPin,
  MagnifyingGlass,
  X,
  NavigationArrow,
  Scales,
  ArrowsClockwise,
  Cube,
  WarningCircle,
  ChartLine,
  Truck,
  Lightning,
  CaretRight,
  Globe,
  MapTrifold,
  House,
} from '@phosphor-icons/react';

import {
  useGetManifestsQuery,
  useTriggerAutoDispatchMutation,
} from '@/store/api/dispatchApi';
import { useGetOrdersQuery } from '@/store/api/orderApi';
import { useGetVehiclesQuery, useGetDriversQuery } from '@/store/api/fleetApi';
import { Manifest, ManifestStop } from '@/types/dispatch';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

const ZONES = [
  { id: 'HCM-ALL', name: 'Toàn TP. Hồ Chí Minh' },
  { id: 'HCM-NORTH', name: 'Khu Bắc (Gò Vấp, Q.12, Bình Thạnh)' },
  { id: 'HCM-CENTRAL', name: 'Khu Trung Tâm (Q.1, Q.3, Q.10, Phú Nhuận)' },
  { id: 'HCM-EAST', name: 'Khu Đông (TP. Thủ Đức)' },
  { id: 'HCM-WEST', name: 'Khu Tây (Tân Bình, Bình Tân, Q.6)' },
];

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  PENDING:   { label: 'Chờ',       color: 'text-amber-700 dark:text-amber-300',   bg: 'bg-amber-50 dark:bg-amber-950/50',   dot: 'bg-amber-500' },
  PLANNED:   { label: 'Đã lên kế hoạch', color: 'text-blue-700 dark:text-blue-300',    bg: 'bg-blue-50 dark:bg-blue-950/50',    dot: 'bg-blue-500' },
  ACTIVE:    { label: 'Đang chạy', color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-950/50', dot: 'bg-emerald-500' },
  COMPLETED: { label: 'Hoàn tất',  color: 'text-slate-700 dark:text-slate-300',   bg: 'bg-slate-100 dark:bg-slate-800',     dot: 'bg-slate-400' },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, color: 'text-slate-600', bg: 'bg-slate-100', dot: 'bg-slate-400' };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${cfg.bg} ${cfg.color}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

function UtilBar({ value }: { value: number }) {
  const clamp = Math.min(100, Math.max(0, value));
  const color =
    clamp >= 80 ? 'from-emerald-500 to-teal-500' :
    clamp >= 50 ? 'from-blue-500 to-indigo-500' :
                  'from-amber-400 to-orange-400';
  return (
    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700/80 rounded-full overflow-hidden">
      <div
        className={`h-full bg-gradient-to-r ${color} rounded-full transition-all duration-500`}
        style={{ width: `${clamp}%` }}
      />
    </div>
  );
}

export default function DispatchBoardPage() {
  const mapRef = useRef<any>(null);

  // ── Queries ──────────────────────────────────────────────────────────────
  const {
    data: manifests = [],
    isLoading: isManifestsLoading,
    refetch: refetchManifests,
  } = useGetManifestsQuery();

  const {
    data: ordersData,
    isLoading: isOrdersLoading,
    refetch: refetchOrders,
  } = useGetOrdersQuery({ status: 'CREATED', size: 100 });

  const { data: vehicles = [], refetch: refetchVehicles } = useGetVehiclesQuery();
  const { data: drivers = [], refetch: refetchDrivers } = useGetDriversQuery();

  // ── Mutations ─────────────────────────────────────────────────────────────
  const [triggerAutoDispatch, { isLoading: isDispatching }] = useTriggerAutoDispatchMutation();

  // ── State ─────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<'manifests' | 'orders' | 'fleet'>('manifests');
  const [selectedZone, setSelectedZone] = useState<string>('HCM-ALL');
  const [selectedManifestId, setSelectedManifestId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [popupInfo, setPopupInfo] = useState<ManifestStop | null>(null);
  const [mapStyle, setMapStyle] = useState<'streets' | 'satellite'>('streets');
  const [routeGeoJson, setRouteGeoJson] = useState<any>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [viewState, setViewState] = useState({
    longitude: 106.6881,
    latitude: 10.8225,
    zoom: 12,
  });

  // ── Derived data ──────────────────────────────────────────────────────────
  const pendingOrders = ordersData?.content || [];
  const availableDrivers = drivers.filter((d) => d.status === 'AVAILABLE');
  const availableVehicles = vehicles.filter((v) => v.status === 'ACTIVE');

  const selectedManifest = useMemo(() => {
    if (!selectedManifestId && manifests.length > 0) return manifests[0];
    return manifests.find((m) => m.id === selectedManifestId) || manifests[0] || null;
  }, [manifests, selectedManifestId]);

  useEffect(() => {
    if (manifests.length > 0 && !selectedManifestId) {
      setSelectedManifestId(manifests[0].id);
    }
  }, [manifests, selectedManifestId]);

  const filteredManifests = useMemo(() => {
    return manifests.filter((m) => {
      const matchSearch =
        m.manifestCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (m.zoneId && m.zoneId.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchZone = selectedZone === 'HCM-ALL' || m.zoneId === selectedZone;
      return matchSearch && matchZone;
    });
  }, [manifests, searchQuery, selectedZone]);

  const filteredOrders = useMemo(() => {
    return pendingOrders.filter((o) => {
      const matchSearch =
        o.orderCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (o.contact?.senderAddress && o.contact.senderAddress.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (o.contact?.receiverAddress && o.contact.receiverAddress.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchSearch;
    });
  }, [pendingOrders, searchQuery]);

  const avgUtilization = useMemo(() => {
    if (manifests.length === 0) return 0;
    const total = manifests.reduce((sum, m) => sum + (m.weightUtilizationPercent || 0), 0);
    return Math.round(total / manifests.length);
  }, [manifests]);

  // ── Route geometry ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!selectedManifest?.stops?.length) { setRouteGeoJson(null); return; }

    const stopsWithCoords = selectedManifest.stops.filter((s) => s.lat && s.lng);
    if (stopsWithCoords.length === 0) { setRouteGeoJson(null); return; }

    const sortedStops = [...stopsWithCoords].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
    const coordinates = sortedStops.map((s) => [s.lng!, s.lat!]);

    const fallback = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } };

    if (MAPBOX_TOKEN && coordinates.length >= 2) {
      const coordString = coordinates.map((c) => `${c[0]},${c[1]}`).join(';');
      fetch(
        `https://api.mapbox.com/directions/v5/mapbox/driving/${coordString}?geometries=geojson&overview=full&access_token=${MAPBOX_TOKEN}`,
      )
        .then((res) => res.json())
        .then((data) => {
          if (data.routes?.[0]) {
            setRouteGeoJson({ type: 'Feature', properties: {}, geometry: data.routes[0].geometry });
          } else {
            setRouteGeoJson(fallback);
          }
        })
        .catch(() => setRouteGeoJson(fallback));
    } else {
      setRouteGeoJson(fallback);
    }

    if (mapRef.current && coordinates.length > 0) {
      const lngs = coordinates.map((c) => c[0]);
      const lats = coordinates.map((c) => c[1]);
      mapRef.current.fitBounds(
        [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
        { padding: 70, duration: 1200 },
      );
    }
  }, [selectedManifest]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleAutoDispatch = async () => {
    try {
      toast.loading('Đang kích hoạt AI VRP Engine & tính toán gom chuyến...', { id: 'dispatch-loading' });
      const res = await triggerAutoDispatch({ zoneId: selectedZone }).unwrap();

      toast.dismiss('dispatch-loading');
      toast.success(res.message || `Đã phân bổ thành công ${res.totalOrdersDispatched} đơn hàng!`, { duration: 5000 });

      setIsModalOpen(false);
      refetchManifests();
      refetchOrders();
      refetchVehicles();
      refetchDrivers();

      if (res.manifests?.length > 0) {
        setSelectedManifestId(res.manifests[0].id);
        setActiveTab('manifests');
      }
    } catch (error: any) {
      toast.dismiss('dispatch-loading');
      toast.error(error?.data?.message || error?.message || 'Có lỗi xảy ra khi gom chuyến.');
    }
  };

  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    await Promise.all([refetchManifests(), refetchOrders(), refetchVehicles(), refetchDrivers()]);
    setIsRefreshing(false);
    toast.success('Dữ liệu điều phối đã được làm mới!');
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5 h-[calc(100vh-6rem)]">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-shrink-0">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-md shadow-blue-500/30">
              <Path size={20} weight="bold" className="text-white" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-800 dark:text-slate-100 leading-tight">
                Trung Tâm Điều Phối &amp; Gom Chuyến
              </h1>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                Tối ưu hóa tuyến đường đa điểm dừng (VRP) với ràng buộc tải trọng &amp; thời gian thực tế
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* AI Badge */}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/50 dark:to-indigo-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
            <Lightning size={12} weight="fill" className="text-amber-500" />
            AI VRP Engine
          </span>

          {/* Zone Selector */}
          <div className="relative">
            <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl pl-8 pr-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 shadow-sm cursor-pointer"
            >
              {ZONES.map((z) => (
                <option key={z.id} value={z.id}>{z.name}</option>
              ))}
            </select>
          </div>

          {/* Refresh */}
          <button
            onClick={handleRefreshAll}
            title="Làm mới dữ liệu"
            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-blue-600 hover:border-blue-300 dark:hover:border-blue-700 transition-all shadow-sm"
          >
            <ArrowsClockwise size={17} className={isRefreshing ? 'animate-spin' : ''} />
          </button>

          {/* Auto-Dispatch */}
          <button
            onClick={() => setIsModalOpen(true)}
            disabled={isDispatching}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isDispatching ? (
              <>
                <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin flex-shrink-0" />
                AI đang tính toán...
              </>
            ) : (
              <>
                <Play size={14} weight="fill" />
                Tự Động Gom Chuyến
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── KPI Cards ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 flex-shrink-0">
        {/* Đơn chờ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm overflow-hidden relative group">
          <div className="absolute -right-4 -bottom-4 w-20 h-20 rounded-full bg-amber-400/10 dark:bg-amber-500/10 group-hover:scale-150 transition-transform duration-500" />
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Đơn Chờ Điều Phối</p>
          <div className="flex items-end justify-between mt-2">
            <h3 className="text-3xl font-black text-slate-800 dark:text-slate-100">{pendingOrders.length}</h3>
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Package size={20} weight="duotone" />
            </div>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">{isOrdersLoading ? 'Đang tải...' : 'Trạng thái CREATED'}</p>
        </div>

        {/* Đội xe */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm overflow-hidden relative group">
          <div className="absolute -right-4 -bottom-4 w-20 h-20 rounded-full bg-blue-400/10 dark:bg-blue-500/10 group-hover:scale-150 transition-transform duration-500" />
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Đội Xe Sẵn Sàng</p>
          <div className="flex items-end justify-between mt-2">
            <h3 className="text-3xl font-black text-slate-800 dark:text-slate-100">
              {availableVehicles.length}
              <span className="text-sm font-normal text-slate-400 ml-1">/ {vehicles.length}</span>
            </h3>
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Truck size={20} weight="duotone" />
            </div>
          </div>
          <div className="mt-2">
            <UtilBar value={vehicles.length > 0 ? (availableVehicles.length / vehicles.length) * 100 : 0} />
          </div>
        </div>

        {/* Chuyến hàng */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm overflow-hidden relative group">
          <div className="absolute -right-4 -bottom-4 w-20 h-20 rounded-full bg-emerald-400/10 dark:bg-emerald-500/10 group-hover:scale-150 transition-transform duration-500" />
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Chuyến Đã Phân</p>
          <div className="flex items-end justify-between mt-2">
            <h3 className="text-3xl font-black text-slate-800 dark:text-slate-100">{manifests.length}</h3>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Path size={20} weight="duotone" />
            </div>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">{isManifestsLoading ? 'Đang tải...' : 'Manifests hoạt động'}</p>
        </div>

        {/* Hiệu suất tải */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm overflow-hidden relative group">
          <div className="absolute -right-4 -bottom-4 w-20 h-20 rounded-full bg-indigo-400/10 dark:bg-indigo-500/10 group-hover:scale-150 transition-transform duration-500" />
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Hiệu Suất Tải TB</p>
          <div className="flex items-end justify-between mt-2">
            <h3 className={`text-3xl font-black ${avgUtilization >= 75 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-100'}`}>
              {avgUtilization}%
            </h3>
            <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ChartLine size={20} weight="duotone" />
            </div>
          </div>
          <div className="mt-2">
            <UtilBar value={avgUtilization} />
          </div>
        </div>
      </div>

      {/* ── Main Workspace ───────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* ── Left Panel ────────────────────────────────────────────────── */}
        <div className="lg:col-span-5 flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">

          {/* Tab bar */}
          <div className="flex items-stretch border-b border-slate-100 dark:border-slate-800/80 px-2 pt-2 gap-1 flex-shrink-0 bg-slate-50/60 dark:bg-slate-900/60">
            {([
              { key: 'manifests', label: 'Chuyến Hàng', count: manifests.length, icon: Path },
              { key: 'orders',    label: 'Đơn Chờ Gom', count: pendingOrders.length, icon: Package },
              { key: 'fleet',     label: 'Đội Xe',       count: availableVehicles.length, icon: Truck },
            ] as const).map(({ key, label, count, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`relative flex items-center gap-1.5 pb-2.5 px-3 text-xs font-semibold transition-all rounded-t-lg ${
                  activeTab === key
                    ? 'text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900'
                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
              >
                <Icon size={14} weight={activeTab === key ? 'bold' : 'regular'} />
                {label}
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === key
                    ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}>
                  {count}
                </span>
                {activeTab === key && (
                  <motion.div
                    layoutId="tabUnderline"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t-full"
                  />
                )}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800/60 flex-shrink-0">
            <div className="relative flex items-center">
              <MagnifyingGlass size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder={
                  activeTab === 'manifests' ? 'Tìm mã chuyến, khu vực...' :
                  activeTab === 'orders'    ? 'Tìm mã đơn, địa chỉ...' :
                                             'Tìm biển số xe...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-8 py-1.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400 text-slate-700 dark:text-slate-200 placeholder:text-slate-400 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* List area */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">

            {/* ── Tab: Manifests ── */}
            <AnimatePresence mode="wait">
            {activeTab === 'manifests' && (
              <motion.div key="manifests" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="space-y-2">
                {filteredManifests.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 text-xs">
                    <Path size={40} className="mx-auto mb-3 opacity-30" />
                    <p className="font-medium">Chưa có chuyến hàng nào.</p>
                    <p className="mt-1 text-slate-300 dark:text-slate-600">Bấm &quot;Tự Động Gom Chuyến&quot; để AI phân bổ.</p>
                  </div>
                ) : (
                  filteredManifests.map((manifest) => {
                    const isSelected = selectedManifest?.id === manifest.id;
                    const stopCount = manifest.stops?.length ?? 0;
                    return (
                      <div
                        key={manifest.id}
                        onClick={() => setSelectedManifestId(manifest.id)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-400/80 ring-1 ring-blue-400/30 shadow-sm'
                            : 'bg-white dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60 hover:border-blue-300 dark:hover:border-blue-700/60 hover:shadow-sm'
                        }`}
                      >
                        {/* Top row */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-xs text-slate-900 dark:text-slate-100 font-mono tracking-wide">
                                {manifest.manifestCode}
                              </span>
                              <StatusBadge status={manifest.status} />
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {manifest.zoneId || 'HCM-ALL'} &bull;{' '}
                              {manifest.createdAt
                                ? new Date(manifest.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                                : '—'}
                            </p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <span className="text-sm font-black text-blue-600 dark:text-blue-400">{manifest.totalOrders}</span>
                            <span className="text-[10px] text-slate-400 ml-0.5">đơn</span>
                            <p className="text-[10px] text-slate-400">{stopCount} điểm dừng</p>
                          </div>
                        </div>

                        {/* Metrics */}
                        <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700/50">
                          {[
                            { 
                              icon: Scales, 
                              val: manifest.totalWeight && manifest.totalWeight > 0 ? (
                                `${manifest.totalWeight.toFixed(1)} kg`
                              ) : (
                                <span className="flex items-center gap-1 text-amber-500" title="Đơn hàng thiếu thông tin khối lượng">
                                  <WarningCircle size={13} weight="fill" /> 0.0 kg
                                </span>
                              ), 
                              label: 'Tải' 
                            },
                            { icon: NavigationArrow, val: `${manifest.totalDistanceKm?.toFixed(1) ?? 0} km`, label: 'KM' },
                            { icon: Clock,           val: `${Math.round(manifest.estimatedDurationMinutes ?? 0)} ph`, label: 'Thời gian' },
                          ].map(({ icon: Icon, val, label }) => (
                            <div key={label} className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                              <Icon size={13} className="text-slate-400 flex-shrink-0" />
                              <span>{val}</span>
                            </div>
                          ))}
                        </div>

                        {/* Utilization bar */}
                        <div className="mt-2.5">
                          <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                            <span>Sử dụng tải trọng</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {manifest.weightUtilizationPercent ? Math.round(manifest.weightUtilizationPercent) : 0}%
                            </span>
                          </div>
                          <UtilBar value={manifest.weightUtilizationPercent ? manifest.weightUtilizationPercent : 0} />
                        </div>
                      </div>
                    );
                  })
                )}
              </motion.div>
            )}

            {/* ── Tab: Orders ── */}
            {activeTab === 'orders' && (
              <motion.div key="orders" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="space-y-2">
                {filteredOrders.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 text-xs">
                    <Package size={40} className="mx-auto mb-3 opacity-30" />
                    <p className="font-medium">Không có đơn hàng chờ gom.</p>
                  </div>
                ) : (
                  filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60 bg-white dark:bg-slate-800/40 text-xs space-y-2 hover:border-slate-300 dark:hover:border-slate-600 transition-all"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200 font-mono text-[11px] tracking-wide">{order.orderCode}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/40">
                            {order.status}
                          </span>
                          {order.serviceType && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                              {order.serviceType}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-start gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1 flex-shrink-0" />
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                            <strong className="text-slate-700 dark:text-slate-300">Lấy: </strong>
                            {order.contact?.senderAddress || '—'}
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <span className="w-2 h-2 rounded-full bg-orange-500 mt-1 flex-shrink-0" />
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                            <strong className="text-slate-700 dark:text-slate-300">Giao: </strong>
                            {order.contact?.receiverAddress || '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </motion.div>
            )}

            {/* ── Tab: Fleet ── */}
            {activeTab === 'fleet' && (
              <motion.div key="fleet" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="space-y-2">
                {vehicles.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 text-xs">
                    <Truck size={40} className="mx-auto mb-3 opacity-30" />
                    <p className="font-medium">Không tìm thấy xe nào.</p>
                  </div>
                ) : (
                  vehicles.map((v) => {
                    const isActive = v.status === 'ACTIVE';
                    return (
                      <div
                        key={v.id}
                        className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60 bg-white dark:bg-slate-800/40 text-xs hover:border-slate-300 dark:hover:border-slate-600 transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isActive ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                              <Truck size={16} weight="duotone" />
                            </div>
                            <div>
                              <p className="font-bold text-slate-800 dark:text-slate-200 font-mono">{v.plateNumber}</p>
                              <p className="text-[10px] text-slate-400">{v.vehicleType || 'Xe tải'}</p>
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/40'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}>
                            {isActive ? 'Sẵn sàng' : v.status}
                          </span>
                        </div>
                        <div className="flex gap-4 mt-2 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-700/40">
                          <span><Scales size={11} className="inline mr-1" />{v.maxWeight ?? 1000} kg</span>
                          <span><Cube size={11} className="inline mr-1" />
                            {v.boxLength && v.boxWidth && v.boxHeight
                              ? ((v.boxLength * v.boxWidth * v.boxHeight) / 1_000_000).toFixed(1)
                              : '8.0'} m³
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </motion.div>
            )}
            </AnimatePresence>
          </div>
        </div>

        {/* ── Right Panel: Map ──────────────────────────────────────────── */}
        <div className="lg:col-span-7 flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden relative">

          {/* Map toolbar */}
          <div className="h-13 border-b border-slate-100 dark:border-slate-800/80 px-4 py-2.5 flex items-center justify-between bg-slate-50/80 dark:bg-slate-900/50 backdrop-blur flex-shrink-0 z-10">
            {selectedManifest ? (
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-500/15 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center font-black text-[11px] flex-shrink-0">
                  {selectedManifest.manifestCode.slice(-3)}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                    {selectedManifest.manifestCode}
                    <span className="font-normal text-slate-400 ml-1.5 text-[11px]">
                      • {selectedManifest.stops?.length ?? 0} điểm dừng
                    </span>
                  </h3>
                  <p className="text-[10px] text-slate-400 truncate">
                    {selectedManifest.totalDistanceKm?.toFixed(1)} km
                    &nbsp;·&nbsp;~{Math.round(selectedManifest.estimatedDurationMinutes ?? 0)} phút
                  </p>
                </div>
              </div>
            ) : (
              <span className="text-xs text-slate-400 italic">Chọn một chuyến hàng để xem lộ trình</span>
            )}

            <button
              onClick={() => setMapStyle(mapStyle === 'streets' ? 'satellite' : 'streets')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex-shrink-0"
            >
              {mapStyle === 'streets'
                ? <><Globe size={13} /> Vệ tinh</>
                : <><MapTrifold size={13} /> Đường phố</>
              }
            </button>
          </div>

          {/* Map */}
          <div className="flex-1 relative bg-slate-100 dark:bg-slate-950 overflow-hidden">
            {MAPBOX_TOKEN ? (
              <Map
                ref={mapRef}
                {...viewState}
                onMove={(evt: any) => setViewState(evt.viewState)}
                mapStyle={
                  mapStyle === 'streets'
                    ? 'mapbox://styles/mapbox/streets-v12'
                    : 'mapbox://styles/mapbox/satellite-streets-v12'
                }
                mapboxAccessToken={MAPBOX_TOKEN}
                style={{ width: '100%', height: '100%' }}
                onLoad={(evt: any) => {
                  try { evt.target.addControl(new MapboxLanguage({ defaultLanguage: 'vi' })); } catch {}
                }}
              >
                {/* Route line */}
                {routeGeoJson && (
                  <Source id="route-source" type="geojson" data={routeGeoJson}>
                    <Layer id="route-line-bg" type="line" paint={{ 'line-color': '#1d4ed8', 'line-width': 8, 'line-opacity': 0.15 }} />
                    <Layer id="route-line-glow" type="line" paint={{ 'line-color': '#3b82f6', 'line-width': 5, 'line-opacity': 0.4, 'line-blur': 4 }} />
                    <Layer id="route-line" type="line" paint={{ 'line-color': '#2563eb', 'line-width': 3, 'line-opacity': 0.95, 'line-dasharray': [2, 0] }} />
                  </Source>
                )}

                {/* Depot marker */}
                <Marker longitude={106.6881} latitude={10.8225} anchor="center">
                  <div
                    className="w-9 h-9 rounded-full bg-slate-900 border-2 border-white text-white flex items-center justify-center shadow-xl text-sm"
                    title="Kho Xuất Phát (Depot)"
                  >
                    🏢
                  </div>
                </Marker>

                {/* Stop markers */}
                {selectedManifest?.stops?.map((stop) => {
                  if (!stop.lat || !stop.lng) return null;
                  const isPickup = stop.stopType === 'PICKUP';
                  return (
                    <Marker
                      key={stop.id}
                      longitude={stop.lng}
                      latitude={stop.lat}
                      anchor="center"
                      onClick={(e: any) => {
                        e.originalEvent?.stopPropagation?.();
                        setPopupInfo(stop);
                      }}
                    >
                      <div
                        className={`w-auto h-7 px-2 rounded-full flex items-center justify-center gap-1 text-white font-black text-[11px] shadow-lg border-2 border-white cursor-pointer transition-transform hover:scale-125 hover:shadow-xl ${
                          isPickup
                            ? 'bg-gradient-to-br from-emerald-500 to-teal-600 ring-2 ring-emerald-400/30'
                            : 'bg-gradient-to-br from-orange-500 to-amber-500 ring-2 ring-orange-400/30'
                        }`}
                        title={`${stop.sequenceOrder}. [${stop.stopType}] ${stop.address || ''}`}
                      >
                        {isPickup ? <Package size={12} weight="fill" /> : <House size={12} weight="fill" />}
                        {stop.sequenceOrder}
                      </div>
                    </Marker>
                  );
                })}

                {/* Popup */}
                {popupInfo?.lat && popupInfo?.lng && (
                  <Popup
                    longitude={popupInfo.lng}
                    latitude={popupInfo.lat}
                    anchor="bottom"
                    onClose={() => setPopupInfo(null)}
                    closeOnClick={false}
                    className="z-50"
                  >
                    <div className="p-2.5 space-y-2 min-w-[210px]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-bold text-xs text-slate-800">Điểm #{popupInfo.sequenceOrder}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold text-white ${
                          popupInfo.stopType === 'PICKUP' ? 'bg-emerald-600' : 'bg-orange-500'
                        }`}>
                          {popupInfo.stopType === 'PICKUP' ? '📦 Lấy hàng' : '🏠 Giao hàng'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug border-t pt-1.5">
                        {popupInfo.address || 'Không có địa chỉ'}
                      </p>
                      {popupInfo.orderCode && (
                        <p className="text-[10px] text-slate-400">Mã đơn: <strong className="text-slate-600">{popupInfo.orderCode}</strong></p>
                      )}
                    </div>
                  </Popup>
                )}
              </Map>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-xs text-slate-400 gap-2">
                <WarningCircle size={32} className="opacity-40" />
                <span>Thiếu <code className="font-mono bg-slate-200 dark:bg-slate-800 px-1 rounded">NEXT_PUBLIC_MAPBOX_TOKEN</code> để hiển thị bản đồ.</span>
              </div>
            )}
          </div>

          {/* ── Stop Timeline ── */}
          {selectedManifest?.stops && selectedManifest.stops.length > 0 && (
            <div className="h-44 border-t border-slate-100 dark:border-slate-800/80 bg-white/98 dark:bg-slate-900/98 p-3 flex flex-col flex-shrink-0 z-10">
              <div className="flex items-center justify-between mb-2.5 flex-shrink-0">
                <div className="flex items-center gap-1.5">
                  <Clock size={14} className="text-blue-500" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Lộ Trình Tối Ưu</span>
                  <span className="text-[10px] text-slate-400 ml-1">
                    ({selectedManifest.stops.length} điểm)
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-slate-400">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Lấy hàng</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-500 inline-block" /> Giao hàng</span>
                </div>
              </div>

              <div className="flex-1 overflow-x-auto flex items-center gap-0 pb-1 custom-scrollbar">
                {selectedManifest.stops
                  .slice()
                  .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
                  .map((stop, idx, arr) => {
                    const isPickup = stop.stopType === 'PICKUP';
                    const isLast = idx === arr.length - 1;
                    return (
                      <div key={stop.id} className="flex items-center flex-shrink-0">
                        {/* Stop card */}
                        <div
                          onClick={() => {
                            if (stop.lat && stop.lng && mapRef.current) {
                              mapRef.current.flyTo({ center: [stop.lng, stop.lat], zoom: 15, duration: 800 });
                              setPopupInfo(stop);
                            }
                          }}
                          className="w-48 p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-all cursor-pointer text-xs group"
                        >
                          <div className="flex items-center gap-1.5 mb-1.5">
                            <span className={`w-auto h-5 px-1.5 rounded-full flex items-center justify-center gap-1 text-[10px] font-black text-white flex-shrink-0 ${
                              isPickup ? 'bg-emerald-500' : 'bg-orange-500'
                            }`}>
                              {isPickup ? <Package size={10} weight="fill" /> : <House size={10} weight="fill" />}
                              {stop.sequenceOrder}
                            </span>
                            <span className={`text-[10px] font-bold truncate ${isPickup ? 'text-emerald-600 dark:text-emerald-400' : 'text-orange-600 dark:text-orange-400'}`}>
                              {isPickup ? 'Lấy hàng' : 'Giao hàng'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors">
                            {stop.address || 'Điểm dừng'}
                          </p>
                          {stop.orderCode && (
                            <p className="text-[10px] text-slate-400 mt-1 truncate font-mono">{stop.orderCode}</p>
                          )}
                        </div>

                        {/* Connector arrow */}
                        {!isLast && (
                          <div className="flex items-center mx-1 text-slate-300 dark:text-slate-600 flex-shrink-0">
                            <div className="w-4 h-px bg-slate-300 dark:bg-slate-600" />
                            <CaretRight size={10} />
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Modal: Auto Dispatch ─────────────────────────────────────────── */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 10 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-0 max-w-md w-full shadow-2xl overflow-hidden"
            >
              {/* Modal header */}
              <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-5 text-white relative overflow-hidden">
                <div className="absolute inset-0 opacity-20">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="absolute w-20 h-20 rounded-full border border-white/40"
                      style={{ top: `${Math.random() * 100}%`, left: `${Math.random() * 100}%` }} />
                  ))}
                </div>
                <div className="relative flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Lightning size={18} weight="fill" className="text-amber-300" />
                      <span className="text-xs font-bold text-blue-200 uppercase tracking-wider">AI VRP Engine</span>
                    </div>
                    <h3 className="text-lg font-extrabold">Kích Hoạt Gom Chuyến Tự Động</h3>
                    <p className="text-xs text-blue-200 mt-0.5">Vehicle Routing Problem Optimization</p>
                  </div>
                  <button
                    onClick={() => setIsModalOpen(false)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Modal body */}
              <div className="p-5 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Hệ thống sẽ tự động quét toàn bộ đơn hàng <strong className="text-slate-800 dark:text-slate-200">CREATED</strong> và
                  gọi <strong className="text-slate-800 dark:text-slate-200">AI Routing Service</strong> để tối ưu hóa:
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { icon: '🗺️', label: 'Gom đơn cùng hướng', sub: 'Geo-clustering' },
                    { icon: '⚡', label: 'Tối ưu thứ tự điểm dừng', sub: 'Precedence VRP' },
                    { icon: '⚖️', label: 'Kiểm tra tải trọng & thể tích', sub: 'Capacity Check' },
                    { icon: '📡', label: 'Phát sự kiện cho tài xế', sub: 'RabbitMQ Tasks' },
                  ].map(({ icon, label, sub }) => (
                    <div key={sub} className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                      <span className="text-base">{icon}</span>
                      <div>
                        <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 leading-tight">{label}</p>
                        <p className="text-[10px] text-slate-400">{sub}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Summary */}
                <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60">
                  <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-2">Thông tin phiên chạy</p>
                  <div className="space-y-1.5 text-xs">
                    {[
                      { label: 'Đơn hàng khả dụng', val: `${pendingOrders.length} đơn` },
                      { label: 'Xe sẵn sàng',        val: `${availableVehicles.length} / ${vehicles.length} xe` },
                      { label: 'Khu vực áp dụng',    val: ZONES.find((z) => z.id === selectedZone)?.name ?? selectedZone },
                    ].map(({ label, val }) => (
                      <div key={label} className="flex justify-between items-center text-blue-800 dark:text-blue-200">
                        <span className="text-blue-600/80 dark:text-blue-400">{label}</span>
                        <strong>{val}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                {pendingOrders.length === 0 && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-700 dark:text-amber-300">
                    <WarningCircle size={16} className="flex-shrink-0" />
                    Không có đơn hàng nào đang chờ điều phối.
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    onClick={handleAutoDispatch}
                    disabled={isDispatching || pendingOrders.length === 0}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                  >
                    {isDispatching ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        AI đang tính toán...
                      </>
                    ) : (
                      <>
                        <Play size={14} weight="fill" />
                        Bắt Đầu Gom Chuyến
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
