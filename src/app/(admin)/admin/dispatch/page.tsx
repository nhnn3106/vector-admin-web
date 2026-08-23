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
  Car,
  Users,
  Play,
  ArrowClockwise,
  CheckCircle,
  Clock,
  MapPin,
  CaretRight,
  MagnifyingGlass,
  SlidersHorizontal,
  X,
  Buildings,
  NavigationArrow,
  GasPump,
  Scales,
  ArrowsClockwise,
  MapTrifold,
  Cube,
  Hourglass,
  WarningCircle,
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

export default function DispatchBoardPage() {
  const mapRef = useRef<any>(null);

  // Queries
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

  // Mutations
  const [triggerAutoDispatch, { isLoading: isDispatching }] = useTriggerAutoDispatchMutation();

  // State
  const [activeTab, setActiveTab] = useState<'manifests' | 'orders' | 'fleet'>('manifests');
  const [selectedZone, setSelectedZone] = useState<string>('HCM-ALL');
  const [selectedManifestId, setSelectedManifestId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [popupInfo, setPopupInfo] = useState<ManifestStop | null>(null);
  const [mapStyle, setMapStyle] = useState<'streets' | 'satellite'>('streets');
  const [routeGeoJson, setRouteGeoJson] = useState<any>(null);

  const [viewState, setViewState] = useState({
    longitude: 106.6881,
    latitude: 10.8225,
    zoom: 12,
  });

  const pendingOrders = ordersData?.content || [];
  const availableDrivers = drivers.filter((d) => d.status === 'AVAILABLE');
  const availableVehicles = vehicles.filter((v) => v.status === 'ACTIVE');

  // Selected Manifest object
  const selectedManifest = useMemo(() => {
    if (!selectedManifestId && manifests.length > 0) {
      return manifests[0];
    }
    return manifests.find((m) => m.id === selectedManifestId) || manifests[0] || null;
  }, [manifests, selectedManifestId]);

  // Set initial selected manifest
  useEffect(() => {
    if (manifests.length > 0 && !selectedManifestId) {
      setSelectedManifestId(manifests[0].id);
    }
  }, [manifests, selectedManifestId]);

  // Filtered lists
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

  // Generate / Fetch Route geometry for selected manifest
  useEffect(() => {
    if (!selectedManifest || !selectedManifest.stops || selectedManifest.stops.length === 0) {
      setRouteGeoJson(null);
      return;
    }

    const stopsWithCoords = selectedManifest.stops.filter((s) => s.lat && s.lng);
    if (stopsWithCoords.length === 0) {
      setRouteGeoJson(null);
      return;
    }

    const sortedStops = [...stopsWithCoords].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
    const coordinates = sortedStops.map((s) => [s.lng!, s.lat!]);

    // Try fetching driving directions from Mapbox if token available
    if (MAPBOX_TOKEN && coordinates.length >= 2) {
      const coordString = coordinates.map((c) => `${c[0]},${c[1]}`).join(';');
      fetch(
        `https://api.mapbox.com/directions/v5/mapbox/driving/${coordString}?geometries=geojson&overview=full&access_token=${MAPBOX_TOKEN}`,
      )
        .then((res) => res.json())
        .then((data) => {
          if (data.routes && data.routes[0]) {
            setRouteGeoJson({
              type: 'Feature',
              properties: {},
              geometry: data.routes[0].geometry,
            });
          } else {
            // Fallback to straight line
            setRouteGeoJson({
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: coordinates,
              },
            });
          }
        })
        .catch(() => {
          // Fallback to straight line
          setRouteGeoJson({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: coordinates,
            },
          });
        });
    } else {
      setRouteGeoJson({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: coordinates,
        },
      });
    }

    // Auto fit bounds
    if (mapRef.current && coordinates.length > 0) {
      const lngs = coordinates.map((c) => c[0]);
      const lats = coordinates.map((c) => c[1]);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);

      mapRef.current.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding: 70, duration: 1200 },
      );
    }
  }, [selectedManifest]);

  // Handle Trigger Auto Dispatch
  const handleAutoDispatch = async () => {
    try {
      toast.loading('Đang kích hoạt AI VRP Engine & tính toán gom chuyến...', { id: 'dispatch-loading' });
      const res = await triggerAutoDispatch({
        zoneId: selectedZone,
      }).unwrap();

      toast.dismiss('dispatch-loading');
      toast.success(res.message || `Đã phân bổ thành công ${res.totalOrdersDispatched} đơn hàng!`, {
        duration: 5000,
      });

      setIsModalOpen(false);
      refetchManifests();
      refetchOrders();
      refetchVehicles();
      refetchDrivers();

      if (res.manifests && res.manifests.length > 0) {
        setSelectedManifestId(res.manifests[0].id);
        setActiveTab('manifests');
      }
    } catch (error: any) {
      toast.dismiss('dispatch-loading');
      toast.error(error?.data?.message || error?.message || 'Có lỗi xảy ra khi gom chuyến.');
    }
  };

  const handleRefreshAll = () => {
    refetchManifests();
    refetchOrders();
    refetchVehicles();
    refetchDrivers();
    toast.success('Dữ liệu điều phối đã được làm mới!');
  };

  const avgUtilization = useMemo(() => {
    if (manifests.length === 0) return 0;
    const total = manifests.reduce((sum, m) => sum + (m.weightUtilizationPercent || 0), 0);
    return Math.round(total / manifests.length);
  }, [manifests]);

  return (
    <div className="space-y-6 flex flex-col h-[calc(100vh-6rem)]">
      {/* Top Header & Global Actions */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 flex-shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Path size={28} className="text-blue-600 dark:text-blue-400" />
              Trung Tâm Điều Phối & Gom Chuyến
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              AI VRP Engine
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-1">
            Tối ưu hóa tuyến đường đa điểm dừng (Pickup & Delivery) với ràng buộc tải trọng và thời gian thực tế.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Zone Selector */}
          <div className="relative">
            <select
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-blue-500 shadow-sm cursor-pointer"
            >
              {ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  📍 {z.name}
                </option>
              ))}
            </select>
          </div>

          {/* Refresh Button */}
          <button
            onClick={handleRefreshAll}
            title="Làm mới dữ liệu"
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-sm"
          >
            <ArrowClockwise size={18} />
          </button>

          {/* Auto-Dispatch Trigger Button */}
          <button
            onClick={() => setIsModalOpen(true)}
            disabled={isDispatching}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all duration-200 active:scale-95 disabled:opacity-50"
          >
            <Play size={16} weight="fill" />
            Tự Động Gom Chuyến (AI Auto-Dispatch)
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 flex-shrink-0">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Đơn Chờ Điều Phối</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
              {pendingOrders.length}
            </h3>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Package size={22} weight="duotone" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Đội Xe Sẵn Sàng</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
              {availableVehicles.length}{' '}
              <span className="text-xs font-normal text-slate-400">/ {vehicles.length} xe</span>
            </h3>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Car size={22} weight="duotone" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Chuyến Đã Phân (Manifests)</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
              {manifests.length}
            </h3>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Path size={22} weight="duotone" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Hiệu Suất Tải TB</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
              {avgUtilization}%
            </h3>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Scales size={22} weight="duotone" />
          </div>
        </div>
      </div>

      {/* Main Workspace (Split View) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Side: Candidates & Manifests Panel (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
          {/* Tab Navigation */}
          <div className="flex items-center border-b border-slate-200/80 dark:border-slate-800/80 px-4 pt-3 gap-2 flex-shrink-0">
            <button
              onClick={() => setActiveTab('manifests')}
              className={`pb-3 px-3 text-xs font-bold transition-all relative ${
                activeTab === 'manifests'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              Chuyến Hàng ({manifests.length})
              {activeTab === 'manifests' && (
                <motion.div
                  layoutId="tabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full"
                />
              )}
            </button>
            <button
              onClick={() => setActiveTab('orders')}
              className={`pb-3 px-3 text-xs font-bold transition-all relative ${
                activeTab === 'orders'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              Đơn Chờ Gom ({pendingOrders.length})
              {activeTab === 'orders' && (
                <motion.div
                  layoutId="tabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full"
                />
              )}
            </button>
            <button
              onClick={() => setActiveTab('fleet')}
              className={`pb-3 px-3 text-xs font-bold transition-all relative ${
                activeTab === 'fleet'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              Đội Xe ({availableVehicles.length})
              {activeTab === 'fleet' && (
                <motion.div
                  layoutId="tabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full"
                />
              )}
            </button>
          </div>

          {/* Search bar inside panel */}
          <div className="p-3 border-b border-slate-100 dark:border-slate-800/60 flex-shrink-0">
            <div className="relative">
              <MagnifyingGlass
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder={
                  activeTab === 'manifests'
                    ? 'Tìm mã chuyến, khu vực...'
                    : activeTab === 'orders'
                    ? 'Tìm mã đơn, địa chỉ...'
                    : 'Tìm biển số xe, tài xế...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-200"
              />
            </div>
          </div>

          {/* Content List Area */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
            {/* Tab 1: Manifest List */}
            {activeTab === 'manifests' && (
              <>
                {filteredManifests.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    <Path size={36} className="mx-auto mb-2 opacity-40" />
                    Chưa có chuyến hàng nào được tạo trong khu vực này.
                    <br />
                    Hãy bấm nút &quot;Tự Động Gom Chuyến&quot; để AI phân bổ.
                  </div>
                ) : (
                  filteredManifests.map((manifest) => {
                    const isSelected = selectedManifest?.id === manifest.id;
                    const stopCount = manifest.stops ? manifest.stops.length : 0;
                    return (
                      <div
                        key={manifest.id}
                        onClick={() => setSelectedManifestId(manifest.id)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-500/80 shadow-sm ring-1 ring-blue-500/30'
                            : 'bg-white dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
                                {manifest.manifestCode}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 uppercase">
                                {manifest.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                              <span>Khu vực: <strong>{manifest.zoneId || 'HCM-ALL'}</strong></span>
                              <span>•</span>
                              <span>{manifest.createdAt ? new Date(manifest.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                              {manifest.totalOrders} đơn
                            </span>
                            <p className="text-[10px] text-slate-400">({stopCount} điểm dừng)</p>
                          </div>
                        </div>

                        {/* Metrics Badges */}
                        <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700/40 text-[11px]">
                          <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <Scales size={14} className="text-slate-400" />
                            <span>{manifest.totalWeight?.toFixed(1) || 0} kg</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <NavigationArrow size={14} className="text-slate-400" />
                            <span>{manifest.totalDistanceKm?.toFixed(1) || 0} km</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <Clock size={14} className="text-slate-400" />
                            <span>{Math.round(manifest.estimatedDurationMinutes || 0)} phút</span>
                          </div>
                        </div>

                        {/* Utilization Bar */}
                        <div className="mt-2.5">
                          <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                            <span>Tải trọng sử dụng</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {Math.round(manifest.weightUtilizationPercent || 0)}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full"
                              style={{ width: `${Math.min(100, manifest.weightUtilizationPercent || 0)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {/* Tab 2: Orders List */}
            {activeTab === 'orders' && (
              <>
                {filteredOrders.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    <Package size={36} className="mx-auto mb-2 opacity-40" />
                    Không có đơn hàng nào chờ gom.
                  </div>
                ) : (
                  filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70 bg-white dark:bg-slate-800/40 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {order.orderCode}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            {order.status}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                            {order.serviceType}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <div className="flex items-start gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-blue-500 mt-1 flex-shrink-0" />
                          <span className="truncate"><strong>Lấy:</strong> {order.contact?.senderAddress || 'Chưa có địa chỉ'}</span>
                        </div>
                        <div className="flex items-start gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-orange-500 mt-1 flex-shrink-0" />
                          <span className="truncate"><strong>Giao:</strong> {order.contact?.receiverAddress || 'Chưa có địa chỉ'}</span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {/* Tab 3: Fleet List */}
            {activeTab === 'fleet' && (
              <>
                {vehicles.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    <Car size={36} className="mx-auto mb-2 opacity-40" />
                    Không tìm thấy xe nào trong hệ thống.
                  </div>
                ) : (
                  vehicles.map((v) => (
                    <div
                      key={v.id}
                      className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70 bg-white dark:bg-slate-800/40 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {v.plateNumber}
                          </span>
                          <span className="text-[10px] text-slate-400">({v.vehicleType || 'Xe tải'})</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            v.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {v.status}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>Tải trọng tối đa: <strong>{v.maxWeight || 1000} kg</strong></span>
                        <span>Thể tích thùng: <strong>{v.boxLength && v.boxWidth && v.boxHeight ? ((v.boxLength * v.boxWidth * v.boxHeight) / 1000000).toFixed(1) : '8.0'} m³</strong></span>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        </div>

        {/* Right Side: Map & Route Inspection Panel (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden relative">
          {/* Map Top Bar */}
          <div className="h-14 border-b border-slate-200/80 dark:border-slate-800/80 px-4 flex items-center justify-between bg-slate-50/80 dark:bg-slate-850/80 backdrop-blur flex-shrink-0 z-10">
            {selectedManifest ? (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs">
                  MNF
                </div>
                <div>
                  <h3 className="font-bold text-xs text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    {selectedManifest.manifestCode}
                    <span className="font-normal text-slate-500 text-[11px]">
                      ({selectedManifest.stops?.length || 0} điểm dừng)
                    </span>
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Khoảng cách: {selectedManifest.totalDistanceKm?.toFixed(1)} km • Ước tính: {Math.round(selectedManifest.estimatedDurationMinutes)} phút
                  </p>
                </div>
              </div>
            ) : (
              <span className="text-xs text-slate-400">Chọn một chuyến hàng để xem chi tiết lộ trình</span>
            )}

            {/* Map Style Controls */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setMapStyle(mapStyle === 'streets' ? 'satellite' : 'streets')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                {mapStyle === 'streets' ? '🛰️ Vệ tinh' : '🗺️ Đường phố'}
              </button>
            </div>
          </div>

          {/* Map Container */}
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
                  try {
                    evt.target.addControl(new MapboxLanguage({ defaultLanguage: 'vi' }));
                  } catch (e) {
                    // ignore if already added
                  }
                }}
              >
                {/* Route Line Layer */}
                {routeGeoJson && (
                  <Source id="route-source" type="geojson" data={routeGeoJson}>
                    <Layer
                      id="route-line-bg"
                      type="line"
                      paint={{
                        'line-color': '#1d4ed8',
                        'line-width': 7,
                        'line-opacity': 0.3,
                      }}
                    />
                    <Layer
                      id="route-line"
                      type="line"
                      paint={{
                        'line-color': '#2563eb',
                        'line-width': 4,
                        'line-opacity': 0.9,
                      }}
                    />
                  </Source>
                )}

                {/* Central Depot Marker */}
                <Marker longitude={106.6881} latitude={10.8225} anchor="center">
                  <div className="w-8 h-8 rounded-full bg-slate-900 border-2 border-white text-white flex items-center justify-center shadow-lg text-xs" title="Kho Xuất Phát (Depot)">
                    🏢
                  </div>
                </Marker>

                {/* Sequential Stop Markers */}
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
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-md border-2 border-white cursor-pointer transition-transform hover:scale-125 ${
                          isPickup
                            ? 'bg-gradient-to-tr from-emerald-600 to-teal-500 ring-2 ring-emerald-400/40'
                            : 'bg-gradient-to-tr from-orange-500 to-amber-500 ring-2 ring-orange-400/40'
                        }`}
                        title={`${stop.sequenceOrder}. [${stop.stopType}] ${stop.address || ''}`}
                      >
                        {stop.sequenceOrder}
                      </div>
                    </Marker>
                  );
                })}

                {/* Popup for Selected Stop */}
                {popupInfo && popupInfo.lat && popupInfo.lng && (
                  <Popup
                    longitude={popupInfo.lng}
                    latitude={popupInfo.lat}
                    anchor="bottom"
                    onClose={() => setPopupInfo(null)}
                    closeOnClick={false}
                    className="z-50 text-xs"
                  >
                    <div className="p-2 space-y-1.5 min-w-[200px]">
                      <div className="flex items-center justify-between gap-2 border-b pb-1">
                        <span className="font-bold text-slate-800">
                          Điểm dừng #{popupInfo.sequenceOrder}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-bold text-white ${
                            popupInfo.stopType === 'PICKUP' ? 'bg-emerald-600' : 'bg-orange-500'
                          }`}
                        >
                          {popupInfo.stopType === 'PICKUP' ? '📦 Lấy Hàng' : '🏠 Giao Hàng'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-tight">
                        {popupInfo.address || 'Không có địa chỉ'}
                      </p>
                      {popupInfo.orderCode && (
                        <p className="text-[10px] text-slate-400">
                          Mã đơn: <strong>{popupInfo.orderCode}</strong>
                        </p>
                      )}
                    </div>
                  </Popup>
                )}
              </Map>
            ) : (
              <div className="flex items-center justify-center h-full text-xs text-slate-400">
                Thiếu NEXT_PUBLIC_MAPBOX_TOKEN để hiển thị bản đồ.
              </div>
            )}
          </div>

          {/* Bottom Stop Sequence Timeline (When Manifest is Selected) */}
          {selectedManifest && selectedManifest.stops && selectedManifest.stops.length > 0 && (
            <div className="h-44 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur p-3 flex flex-col flex-shrink-0 z-10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Clock size={16} className="text-blue-500" />
                  Thứ Tự Các Điểm Dừng Tối Ưu (Sequential Routing Stops)
                </span>
                <span className="text-[10px] text-slate-400">
                  Ràng buộc: Lấy trước (PICKUP) ➔ Giao sau (DELIVERY)
                </span>
              </div>

              <div className="flex-1 overflow-x-auto flex items-center gap-3 pb-1 custom-scrollbar">
                {selectedManifest.stops
                  .slice()
                  .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
                  .map((stop, idx) => {
                    const isPickup = stop.stopType === 'PICKUP';
                    return (
                      <div
                        key={stop.id}
                        onClick={() => {
                          if (stop.lat && stop.lng && mapRef.current) {
                            mapRef.current.flyTo({
                              center: [stop.lng, stop.lat],
                              zoom: 14,
                              duration: 800,
                            });
                            setPopupInfo(stop);
                          }
                        }}
                        className="flex-shrink-0 w-64 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 hover:border-blue-400 transition-all cursor-pointer text-xs group relative"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${
                              isPickup ? 'bg-emerald-500' : 'bg-orange-500'
                            }`}
                          >
                            {stop.sequenceOrder}
                          </span>
                          <span
                            className={`text-[10px] font-bold ${
                              isPickup ? 'text-emerald-600' : 'text-orange-500'
                            }`}
                          >
                            {isPickup ? 'LẤY HÀNG (PICKUP)' : 'GIAO HÀNG (DELIVERY)'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2 leading-tight">
                          {stop.address || 'Địa chỉ điểm dừng'}
                        </p>
                        {stop.orderCode && (
                          <span className="text-[10px] text-slate-400 block mt-1">
                            {stop.orderCode}
                          </span>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Auto Dispatch Trigger Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-xl space-y-5"
            >
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Play size={20} weight="fill" className="text-blue-600" />
                  Kích Hoạt Tự Động Gom Chuyến (AI VRP)
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <p>
                  Hệ thống sẽ tự động quét toàn bộ đơn hàng ở trạng thái <strong>CREATED</strong>, kết hợp với danh sách xe & tài xế đang rảnh (<strong>AVAILABLE</strong>), và gọi <strong>AI Routing Service</strong> để:
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-slate-400">
                  <li>Gom các đơn hàng cùng hướng thành từng cụm (Clustering).</li>
                  <li>Tối ưu hóa thứ tự các điểm lấy/giao (Precedence Constraint).</li>
                  <li>Kiểm tra không vượt quá tải trọng & thể tích xe.</li>
                  <li>Phát sự kiện RabbitMQ để tự động sinh chuỗi Tasks cho tài xế.</li>
                </ul>

                <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Đơn hàng khả dụng:</span>
                    <span>{pendingOrders.length} đơn</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Đội xe khả dụng:</span>
                    <span>{availableVehicles.length} xe</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Khu vực áp dụng:</span>
                    <span>{ZONES.find((z) => z.id === selectedZone)?.name}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Hủy bỏ
                </button>
                <button
                  onClick={handleAutoDispatch}
                  disabled={isDispatching}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
                >
                  {isDispatching ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                      Đang xử lý thuật toán...
                    </>
                  ) : (
                    <>
                      <Play size={16} weight="fill" />
                      Bắt Đầu Gom Chuyến Ngay
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
