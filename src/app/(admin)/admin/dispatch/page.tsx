'use client';

import { assertManualOfferResponse, manualDispatchErrorMessage } from '@/lib/manualDispatch';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import { m } from 'framer-motion';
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
  ArrowClockwise,
  CheckCircle,
  Clock,
  MapPin,
  CaretRight,
  MagnifyingGlass,
  SlidersHorizontal,
  Buildings,
  NavigationArrow,
  GasPump,
  Scales,
  ArrowsClockwise,
  MapTrifold,
  Cube,
  Hourglass,
  WarningCircle,
  DotsSixVertical,
  Truck,
  Lightning,
} from '@phosphor-icons/react';

import {
  useGetManifestsQuery,
  useManualAssignOrderMutation,
  useTriggerAutoDispatchMutation,
} from '@/store/api/dispatchApi';
import { useGetOrdersQuery } from '@/store/api/orderApi';
import { useGetVehiclesQuery, useGetDriversQuery } from '@/store/api/fleetApi';
import { useFleetLocations } from '@/hooks/useFleetLocations';
import { useDispatchRoute } from '@/hooks/useDispatchRoute';
import { Manifest, ManifestStop, StructuredFailure } from '@/types/dispatch';

const FAILURE_REASON_LABELS: Record<string, string> = {
  INVALID_PICKUP_COORDINATES: tr('adminDispatch.failure.INVALID_PICKUP_COORDINATES'),
  INVALID_DELIVERY_COORDINATES: tr('adminDispatch.failure.INVALID_DELIVERY_COORDINATES'),
  NO_DRIVER_IN_RADIUS: tr('adminDispatch.failure.NO_DRIVER_IN_RADIUS'),
  NO_AVAILABLE_DRIVER: tr('adminDispatch.failure.NO_AVAILABLE_DRIVER'),
  NO_FRESH_LOCATION: tr('adminDispatch.failure.NO_FRESH_LOCATION'),
  DEPENDENCY_UNAVAILABLE: tr('adminDispatch.failure.DEPENDENCY_UNAVAILABLE'),
  NO_CAPACITY: tr('adminDispatch.failure.NO_CAPACITY'),
  RETRY_EXHAUSTED: tr('adminDispatch.failure.RETRY_EXHAUSTED'),
};
import { Order, OrderItem } from '@/types/order';
import { Vehicle } from '@/types/fleet';
import { ManifestEtaTimeline } from '@/components/ui/ManifestEtaTimeline';
import { usePrefersDark } from '@/hooks/usePrefersDark';
import { DispatcherAgentPanel } from '@/features/agent/components/DispatcherAgentPanel';
import { useAgentUiMockScenario } from '@/hooks/useDispatcherAgent';
import { agentUiMockBlocksWrite } from '@/lib/agentUiMock';
import { AwaitingHandoffPanel } from '../../../../features/dispatch/components/AwaitingHandoffPanel';
import { RejectionWarningPanel } from '../../../../features/dispatch/components/RejectionWarningPanel';
import { tr, trValue } from '@/i18n/runtime';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

const ZONES = [
  { id: 'HCM-ALL', name: tr('adminDispatch.zones.all') },
  { id: 'HCM-NORTH', name: tr('adminDispatch.zones.north') },
  { id: 'HCM-CENTRAL', name: tr('adminDispatch.zones.central') },
  { id: 'HCM-EAST', name: tr('adminDispatch.zones.east') },
  { id: 'HCM-WEST', name: tr('adminDispatch.zones.west') },
];

// Xe đã khai báo đủ tải trọng + 3 cạnh thùng (số dương) — điều kiện để được điều phối.
const hasDeclaredCapacity = (vehicle: Vehicle) =>
  [vehicle.maxWeight, vehicle.boxLength, vehicle.boxWidth, vehicle.boxHeight].every(
    (value) => Number.isFinite(Number(value)) && Number(value) > 0,
  );

// Vật thể đang kéo: cả đơn, hoặc một kiện (shipment unit) lẻ trong đơn.
type DragPayload = { kind: 'order' | 'unit'; order: Order; unitId?: string };
// Đích thả: một xe (tạo chuyến mới) hoặc một chuyến đang chạy (chèn add-on).
type DropPayload = { kind: 'vehicle'; vehicle: Vehicle } | { kind: 'manifest'; manifest: Manifest };

function Draggable({
  id,
  data,
  className,
  children,
}: {
  id: string;
  data: DragPayload;
  className?: string;
  children: React.ReactNode;
}) {
  const mockScenario = useAgentUiMockScenario();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, data, disabled: mockScenario !== null });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`${className || ''} cursor-grab active:cursor-grabbing ${isDragging ? 'opacity-40' : ''}`}
    >
      {children}
    </div>
  );
}

function Droppable({
  id,
  data,
  disabled,
  className,
  children,
}: {
  id: string;
  data: DropPayload;
  disabled?: boolean;
  className?: string;
  children: (state: { isOver: boolean }) => React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, data, disabled });
  return (
    <div ref={setNodeRef} className={className}>
      {children({ isOver: isOver && !disabled })}
    </div>
  );
}

export default function DispatchBoardPage() {
  const agentMockReadOnly = useAgentUiMockScenario() !== null;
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

  // Đơn cần điều phối lại nhanh: DELAYED (bị kẹt/thất bại giữa chừng) và
  // CANCELED (đã huỷ nhưng có thể còn kịp gán sang chuyến khác).
  const { data: delayedOrdersData, refetch: refetchDelayedOrders } = useGetOrdersQuery({
    status: 'DELAYED',
    size: 50,
  });
  const { data: canceledOrdersData, refetch: refetchCanceledOrders } = useGetOrdersQuery({
    status: 'CANCELED',
    size: 50,
  });

  const { data: vehicles = [], refetch: refetchVehicles } = useGetVehiclesQuery();
  const { data: drivers = [], refetch: refetchDrivers } = useGetDriversQuery();

  // Mutations
  const [manualAssignOrder, { isLoading: isManualAssigning }] = useManualAssignOrderMutation();
  const manualSubmitInFlight = useRef(false);
  const [triggerAutoDispatch, { isLoading: isAutoDispatching }] = useTriggerAutoDispatchMutation();

  // State
  const [activeTab, setActiveTab] = useState<'manifests' | 'orders' | 'fleet'>('orders');
  const [selectedZone, setSelectedZone] = useState<string>('HCM-ALL');
  const [selectedManifestId, setSelectedManifestId] = useState<string | null>(null);
  const [unassignedOrdersList, setUnassignedOrdersList] = useState<string[]>([]);
  const [dispatchFailures, setDispatchFailures] = useState<StructuredFailure[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [popupInfo, setPopupInfo] = useState<ManifestStop | null>(null);
  const [mapStyle, setMapStyle] = useState<'streets' | 'satellite'>('streets');
  // Máy đang ở chế độ tối: bản đồ đường phố cũng dùng nền tối cho khớp với vỏ admin.
  const prefersDark = usePrefersDark();
  const [routeGeoJson, setRouteGeoJson] = useState<any>(null);
  const [redispatchPanelOpen, setRedispatchPanelOpen] = useState<boolean>(false);
  const [routeDetailsOpen, setRouteDetailsOpen] = useState<boolean>(false);
  const [draggedItem, setDraggedItem] = useState<DragPayload | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Kéo đủ 6px mới bắt đầu drag để click bung danh sách kiện không bị nuốt.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const [viewState, setViewState] = useState({
    longitude: 106.6881,
    latitude: 10.8225,
    zoom: 12,
  });

  const pendingOrders = ordersData?.content || [];
  const availableDrivers = drivers.filter((d) => d.status === 'AVAILABLE');
  const availableVehicles = vehicles.filter((v) => v.status === 'ACTIVE');

  // Xe đã được duyệt & đang hoạt động (ACTIVE) và đã có tài xế gán mới có vị
  // trí GPS để hiển thị — xe chưa gán tài xế thì chưa có ai phát toạ độ.
  const activeVehiclesWithDriver = useMemo(
    () => availableVehicles.filter((v) => !!v.currentDriverId),
    [availableVehicles],
  );
  const fleetDriverIds = useMemo(
    () => activeVehiclesWithDriver.map((v) => v.currentDriverId as string),
    [activeVehiclesWithDriver],
  );
  const fleetLocations = useFleetLocations(fleetDriverIds);
  const [vehiclePopupInfo, setVehiclePopupInfo] = useState<{ vehicle: Vehicle; longitude: number; latitude: number } | null>(null);

  // Đơn chờ điều phối lại: mới nhất trước, DELAYED ưu tiên hiển thị trước CANCELED
  // vì thường cấp bách hơn (đơn đã lấy hàng nhưng kẹt giữa đường).
  const redispatchOrders = useMemo(
    () => [...(delayedOrdersData?.content || []), ...(canceledOrdersData?.content || [])],
    [delayedOrdersData, canceledOrdersData],
  );

  const refetchRedispatchOrders = () => {
    refetchDelayedOrders();
    refetchCanceledOrders();
  };

  // Nhu cầu tải/thể tích/kích thước lớn nhất của một đơn, hoặc chỉ của một kiện
  // (shipment unit) khi kéo kiện lẻ — cơ sở so khớp với thùng xe.
  const getOrderDemand = (order: Order, unitId?: string) => {
    let items = order.items || [];
    if (unitId) {
      // Một kiện = một parcel của một orderItem (quantity 1). Chỉ tính đúng item đó.
      const unit = (order.shipmentUnits || []).find((u) => u.id === unitId);
      const item = items.find((i) => i.id === unit?.orderItemId);
      items = item ? [{ ...item, quantity: 1 }] : [];
    }
    // order-service trả length/width/height/weight (đọc cả tên cũ *Cm/*Kg) — trước đây
    // chỉ đọc tên cũ nên mọi kiện bị tính 0 kg / 0 cm và UI luôn báo "vừa".
    const dimsOf = (item: OrderItem) => ({
      length: item.lengthCm ?? item.length ?? 0,
      width: item.widthCm ?? item.width ?? 0,
      height: item.heightCm ?? item.height ?? 0,
      weight: item.weightKg ?? item.weight ?? 0,
    });
    const weightKg = items.reduce((sum, item) => sum + dimsOf(item).weight * (item.quantity || 1), 0);
    const volumeCbm = items.reduce((sum, item) => {
      const d = dimsOf(item);
      return sum + ((d.length * d.width * d.height) / 1_000_000) * (item.quantity || 1);
    }, 0);
    const maxDims = items.reduce((max, item) => {
      const d = dimsOf(item);
      return {
        length: Math.max(max.length, d.length),
        width: Math.max(max.width, d.width),
        height: Math.max(max.height, d.height),
      };
    }, { length: 0, width: 0, height: 0 });
    return { weightKg, volumeCbm, maxDims };
  };

  // Tải/thể tích một xe đang chở trên chuyến đang chạy (các stop PICKUP đã lấy
  // trừ DELIVERY đã giao) — để kiểm "còn chỗ" khi thả vào manifest đang chạy.
  const getManifestLoad = (manifest: Manifest) => {
    let weightKg = 0;
    let volumeCbm = 0;
    for (const stop of manifest.stops || []) {
      if (['SUCCESS', 'COMPLETED'].includes(stop.status)) {
        if (stop.stopType === 'PICKUP') {
          weightKg += stop.weightKg || 0;
          volumeCbm += stop.volumeCbm || 0;
        } else if (stop.stopType === 'DELIVERY') {
          weightKg -= stop.weightKg || 0;
          volumeCbm -= stop.volumeCbm || 0;
        }
      }
    }
    return { weightKg: Math.max(0, weightKg), volumeCbm: Math.max(0, volumeCbm) };
  };

  // Kiểm tra "vừa" xe: tải trọng, thể tích thùng, và kích thước từng kiện (xoay
  // chiều tự do) so với 3 cạnh thùng. `currentLoad` để trừ phần xe đang chở khi
  // thả vào chuyến đang chạy. Xe chưa khai báo đủ tải trọng/thùng thì không
  // vừa (luồng tự động cũng bỏ qua). Đây là phép kiểm nhanh trên UI —
  // dispatcher-service vẫn chặn cứng lại khi thả, kể cả xếp 3D nhiều kiện chung một thùng.
  const checkVehicleFit = (order: Order, vehicle: Vehicle, unitId?: string, currentLoad?: { weightKg: number; volumeCbm: number }) => {
    const demand = getOrderDemand(order, unitId);
    const capacityDeclared = hasDeclaredCapacity(vehicle);
    const usedWeight = currentLoad?.weightKg || 0;
    const usedVolume = currentLoad?.volumeCbm || 0;
    const maxWeightKg = capacityDeclared ? Number(vehicle.maxWeight) : 0;
    const maxVolumeCbm = capacityDeclared
      ? (Number(vehicle.boxLength) * Number(vehicle.boxWidth) * Number(vehicle.boxHeight)) / 1_000_000
      : 0;
    const weightOk = capacityDeclared && demand.weightKg <= maxWeightKg - usedWeight;
    const volumeOk = capacityDeclared && demand.volumeCbm <= maxVolumeCbm - usedVolume;
    let dimsOk = false;
    if (capacityDeclared) {
      const box = [Number(vehicle.boxLength), Number(vehicle.boxWidth), Number(vehicle.boxHeight)].sort((a, b) => a - b);
      const dims = [demand.maxDims.length, demand.maxDims.width, demand.maxDims.height].sort((a, b) => a - b);
      dimsOk = dims[0] <= box[0] && dims[1] <= box[1] && dims[2] <= box[2];
    }
    const hasDriver = !!vehicle.currentDriverId;
    const isActive = vehicle.status === 'ACTIVE';
    return {
      demand,
      capacityDeclared,
      maxWeightKg,
      maxVolumeCbm,
      weightOk,
      volumeOk,
      dimsOk,
      hasDriver,
      isActive,
      fits: capacityDeclared && weightOk && volumeOk && dimsOk && hasDriver && isActive,
    };
  };

  const refetchAllDispatch = () => {
    refetchManifests();
    refetchOrders();
    refetchVehicles();
    refetchDrivers();
    refetchRedispatchOrders();
  };

  const handleDragStart = (event: DragStartEvent) => {
    if (agentUiMockBlocksWrite('POST')) return;
    const data = event.active.data.current as DragPayload | undefined;
    if (data) setDraggedItem(data);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (agentUiMockBlocksWrite('POST')) { setDraggedItem(null); return; }
    const drag = event.active.data.current as DragPayload | undefined;
    const drop = event.over?.data.current as DropPayload | undefined;
    setDraggedItem(null);
    if (!drag || !drop) return;
    if (isManualAssigning || manualSubmitInFlight.current) {
      toast(tr('adminDispatch.busy'));
      return;
    }
    const shipmentUnitIds = drag.kind === 'unit' && drag.unitId ? [drag.unitId] : undefined;
    if (drop.kind === 'vehicle') {
      void handleAssignToVehicle(drag.order, drop.vehicle, shipmentUnitIds);
    } else {
      void handleAppendToManifest(drag.order, drop.manifest, shipmentUnitIds);
    }
  };

  // Nhãn cho toast/thông báo: "đơn ORD-1" hoặc "kiện Uxx của đơn ORD-1".
  const dragLabel = (order: Order, shipmentUnitIds?: string[]) => {
    if (shipmentUnitIds?.length) {
      const unit = (order.shipmentUnits || []).find((u) => u.id === shipmentUnitIds[0]);
      return tr('adminDispatch.parcelLabel', { unit: unit?.unitCode || shipmentUnitIds[0], order: order.orderCode });
    }
    return tr('adminDispatch.orderLabel', { order: order.orderCode });
  };

  const handleAssignToVehicle = async (order: Order, vehicle: Vehicle, shipmentUnitIds?: string[]) => {
    if (agentUiMockBlocksWrite('POST')) return;
    const label = dragLabel(order, shipmentUnitIds);
    const fit = checkVehicleFit(order, vehicle, shipmentUnitIds?.[0]);
    if (!fit.isActive) {
      toast.error(tr('adminDispatch.vehicleInactive', { plate: vehicle.plateNumber, status: trValue('enums.vehicleStatus', vehicle.status) }));
      return;
    }
    if (!fit.hasDriver) {
      toast.error(tr('adminDispatch.vehicleNoDriver', { plate: vehicle.plateNumber }));
      return;
    }
    if (!fit.capacityDeclared) {
      toast.error(tr('adminDispatch.vehicleNoSpecs', { plate: vehicle.plateNumber }));
      return;
    }
    if (!fit.fits) {
      toast.error(tr('adminDispatch.doesNotFit', { label, plate: vehicle.plateNumber }));
      return;
    }

    if (manualSubmitInFlight.current) return;
    manualSubmitInFlight.current = true;
    try {
      toast.loading(tr('adminDispatch.assigning', { label, plate: vehicle.plateNumber }), { id: 'manual-assign' });
      const request = { orderId: order.id, vehicleId: vehicle.id, shipmentUnitIds };
      const result = await manualAssignOrder(request).unwrap();
      assertManualOfferResponse(result, request);
      toast.dismiss('manual-assign');
      toast.success(tr('adminDispatch.offerSent', { label, plate: vehicle.plateNumber }));
      refetchAllDispatch();
    } catch (error: any) {
      toast.dismiss('manual-assign');
      toast.error(manualDispatchErrorMessage(error));
    } finally {
      manualSubmitInFlight.current = false;
    }
  };

  const handleAppendToManifest = async (order: Order, manifest: Manifest, shipmentUnitIds?: string[]) => {
    if (agentUiMockBlocksWrite('POST')) return;
    const label = dragLabel(order, shipmentUnitIds);
    if (manualSubmitInFlight.current) return;
    manualSubmitInFlight.current = true;
    try {
      toast.loading(tr('adminDispatch.addingOn', { label, trip: manifest.manifestCode }), { id: 'manual-assign' });
      const request = { orderId: order.id, targetManifestId: manifest.id, shipmentUnitIds };
      const result = await manualAssignOrder(request).unwrap();
      assertManualOfferResponse(result, request);
      toast.dismiss('manual-assign');
      toast.success(tr('adminDispatch.addOnSent', { label, trip: manifest.manifestCode }));
      refetchAllDispatch();
    } catch (error: any) {
      toast.dismiss('manual-assign');
      toast.error(manualDispatchErrorMessage(error));
    } finally {
      manualSubmitInFlight.current = false;
    }
  };

  const handleAutoDispatch = async () => {
    if (agentUiMockBlocksWrite('POST')) return;
    try {
      toast.loading(tr('adminDispatch.optimizing'), { id: 'auto-dispatch' });
      const result = await triggerAutoDispatch({
        zoneId: selectedZone === 'HCM-ALL' ? undefined : selectedZone,
        maxOrders: 50,
      }).unwrap();

      toast.dismiss('auto-dispatch');
      const createdCount = result.manifests?.length || result.totalOrdersDispatched || 0;
      toast.success(tr('adminDispatch.autoDone', { count: createdCount }));

      if (result.unassignedOrderIds && result.unassignedOrderIds.length > 0) {
        setUnassignedOrdersList(result.unassignedOrderIds);
        setDispatchFailures(result.failures || []);
        toast(
          tr('adminDispatch.unassigned', { count: result.unassignedOrderIds.length }),
          { icon: <WarningCircle size={20} weight="fill" className="text-amber-500" />, duration: 6000 },
        );
      } else {
        setUnassignedOrdersList([]);
        setDispatchFailures([]);
      }

      await Promise.all([refetchOrders(), refetchManifests()]);

      if (result.manifests && result.manifests.length > 0) {
        setSelectedManifestId(result.manifests[0].id);
        setActiveTab('manifests');
      }
    } catch (err: any) {
      toast.dismiss('auto-dispatch');
      console.error('Auto dispatch error:', err);
      toast.error(err?.data?.message || err?.message || tr('adminDispatch.autoFailed'));
    }
  };

  // Selected Manifest object
  const selectedManifest = useMemo(() => {
    if (!selectedManifestId && manifests.length > 0) {
      return manifests[0];
    }
    return manifests.find((m) => m.id === selectedManifestId) || manifests[0] || null;
  }, [manifests, selectedManifestId]);
  const { route: safeRouteGeoJson } = useDispatchRoute(selectedManifest, MAPBOX_TOKEN);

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

    const controller = new AbortController();

    // Try fetching driving directions from Mapbox if token available
    if (MAPBOX_TOKEN && coordinates.length >= 2) {
      const coordString = coordinates.map((c) => `${c[0]},${c[1]}`).join(';');
      fetch(
        `https://api.mapbox.com/directions/v5/mapbox/driving/${coordString}?geometries=geojson&overview=full&access_token=${MAPBOX_TOKEN}`,
        { signal: controller.signal },
      )
        .then((res) => {
          if (!res.ok) throw new Error('Unable to load route');
          return res.json();
        })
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
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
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
    return () => controller.abort();
  }, [selectedManifest]);

  const handleRefreshAll = () => {
    refetchManifests();
    refetchOrders();
    refetchVehicles();
    refetchDrivers();
    refetchRedispatchOrders();
    toast.success(tr('adminDispatch.refreshed'));
  };

  const avgUtilization = useMemo(() => {
    if (manifests.length === 0) return 0;
    const total = manifests.reduce((sum, m) => sum + (m.weightUtilizationPercent || 0), 0);
    return Math.round(total / manifests.length);
  }, [manifests]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggedItem(null)}
    >
    <>
    <style jsx global>{`
      .dispatch-board [class*='emerald'], .dispatch-board [class*='teal'] {
        color: #2563eb !important;
        border-color: #bfdbfe !important;
        background-color: #eff6ff !important;
        background-image: none !important;
      }
      .dispatch-board [class*='orange'], .dispatch-board [class*='red'] {
        color: #a16207 !important;
        border-color: #fde68a !important;
        background-color: #fffbeb !important;
        background-image: none !important;
      }
    `}</style>
    <div className="dispatch-board admin-themed flex flex-col md:flex-row min-w-0 h-[calc(100dvh-4rem)] -m-4 md:-m-8 bg-surface-paper overflow-hidden">
      {/* Left Panel — dashboard-style fixed width */}
      <div className="w-full md:w-[340px] flex-1 md:flex-none min-h-0 flex-shrink-0 flex flex-col md:h-full bg-surface-paper border-b md:border-b-0 md:border-r border-border-strong/60 shadow-[4px_0_24px_rgba(0,0,0,0.02)]">
        {/* Navy header block, matching /dashboard */}
        <div className="bg-brand-navy text-white p-6 rounded-br-3xl flex-shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold flex items-center gap-2">
                <Path size={22} />
                {tr('adminDispatch.title')}
              </h1>
              <p className="text-xs text-blue-200/80 mt-1">
                {tr('adminDispatch.subtitle')}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/15 border border-white/20 flex-shrink-0">
              AI VRP
            </span>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <select
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="flex-1 min-w-0 bg-white/10 border border-white/20 text-white text-xs font-medium rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-white/40 cursor-pointer"
            >
              {ZONES.map((z) => (
                <option key={z.id} value={z.id} className="text-slate-heading">
                  {z.name}
                </option>
              ))}
            </select>
            <button
              onClick={handleRefreshAll}
              disabled={isManifestsLoading || isOrdersLoading}
              title={tr('adminDispatch.refresh')}
              className="p-2 rounded-lg bg-white/10 border border-white/20 text-white hover:bg-white/20 transition-colors flex-shrink-0"
            >
              <ArrowClockwise size={16} />
            </button>
          </div>

          <div className="mt-3">
            <button
              type="button"
              onClick={handleAutoDispatch}
              disabled={agentMockReadOnly || isAutoDispatching || isOrdersLoading || pendingOrders.length === 0}
              className={`w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition shadow-md ${
                isAutoDispatching || pendingOrders.length === 0
                  ? 'bg-white/10 text-white/40 cursor-not-allowed border border-white/10'
                  : 'bg-blue-600 hover:bg-blue-700 text-white border border-transparent active:scale-[0.98]'
              }`}
            >
              {isAutoDispatching ? (
                <>
                  <ArrowsClockwise size={15} className="animate-spin text-white" />
                  <span>{tr('adminDispatch.optimizingShort')}</span>
                </>
              ) : (
                <>
                  <Lightning size={15} weight="fill" className="text-amber-300" />
                  <span>{tr('adminDispatch.autoButton', { count: pendingOrders.length })}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Compact KPI strip */}
        <div className="hidden">
          <div className="flex-shrink-0 min-w-[92px] bg-surface-main rounded-lg border border-border-strong/50 px-3 py-2">
            <p className="text-xs text-slate-muted flex items-center gap-1"><Package size={11} /> {tr('adminDispatch.stat.pending')}</p>
            <p className="text-base font-bold text-slate-heading">{pendingOrders.length}</p>
          </div>
          <div className="flex-shrink-0 min-w-[92px] bg-surface-main rounded-lg border border-border-strong/50 px-3 py-2">
            <p className="text-xs text-slate-muted flex items-center gap-1"><Car size={11} /> {tr('adminDispatch.stat.vehicles')}</p>
            <p className="text-base font-bold text-slate-heading">{availableVehicles.length}<span className="text-xs font-normal text-slate-muted">/{vehicles.length}</span></p>
          </div>
          <div className="flex-shrink-0 min-w-[92px] bg-surface-main rounded-lg border border-border-strong/50 px-3 py-2">
            <p className="text-xs text-slate-muted flex items-center gap-1"><Path size={11} /> {tr('adminDispatch.stat.trips')}</p>
            <p className="text-base font-bold text-slate-heading">{manifests.length}</p>
          </div>
          <div className="flex-shrink-0 min-w-[92px] bg-surface-main rounded-lg border border-border-strong/50 px-3 py-2">
            <p className="text-xs text-slate-muted flex items-center gap-1"><Scales size={11} /> {tr('adminDispatch.stat.avgLoad')}</p>
            <p className="text-base font-bold text-slate-heading">{avgUtilization}%</p>
          </div>
          <button
            type="button"
            onClick={() => setRedispatchPanelOpen(true)}
            className="flex-shrink-0 min-w-[92px] bg-surface-main rounded-lg border border-border-strong px-3 py-2 text-left hover:border-amber-400 transition-colors"
          >
            <p className="text-xs text-amber-700 flex items-center gap-1"><WarningCircle size={11} /> {tr('adminDispatch.stat.redispatch')}</p>
            <p className="text-base font-bold text-amber-800">{redispatchOrders.length}</p>
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center border-b border-border-strong/40 px-4 pt-3 gap-2 flex-shrink-0">
          <button
            onClick={() => setActiveTab('manifests')}
            className={`pb-3 px-3 text-xs font-bold transition relative ${
              activeTab === 'manifests' ? 'text-primary-blue' : 'text-slate-muted hover:text-slate-body'
            }`}
          >
            {tr('adminDispatch.tabTrips', { count: manifests.length })}
            {activeTab === 'manifests' && (
              <m.div layoutId="tabIndicator" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-blue rounded-full" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`pb-3 px-3 text-xs font-bold transition relative ${
              activeTab === 'orders' ? 'text-primary-blue' : 'text-slate-muted hover:text-slate-body'
            }`}
          >
            {tr('adminDispatch.tabOrders', { count: pendingOrders.length })}
            {activeTab === 'orders' && (
              <m.div layoutId="tabIndicator" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-blue rounded-full" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('fleet')}
            className={`pb-3 px-3 text-xs font-bold transition relative ${
              activeTab === 'fleet' ? 'text-primary-blue' : 'text-slate-muted hover:text-slate-body'
            }`}
          >
            {tr('adminDispatch.tabFleet', { count: availableVehicles.length })}
            {activeTab === 'fleet' && (
              <m.div layoutId="tabIndicator" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-blue rounded-full" />
            )}
          </button>
        </div>

        {/* Search bar inside panel */}
        <div className="p-3 border-b border-border-strong/30 flex-shrink-0">
          <a href="#dispatcher-agent" onClick={() => { document.getElementById('dispatcher-agent')?.scrollIntoView({ block: 'nearest' }); }} className="mb-2 block text-xs font-semibold text-primary-blue">{tr('adminDispatch.viewProposals')}</a>
          <div className="relative">
            <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-muted" />
            <input
              type="text"
              placeholder={
                activeTab === 'manifests'
                  ? tr('adminDispatch.searchTrips')
                  : activeTab === 'orders'
                  ? tr('adminDispatch.searchOrders')
                  : tr('adminDispatch.searchFleet')
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-surface-main border border-border-strong/60 rounded-xl text-xs outline-none focus:ring-1 focus:ring-primary-blue text-slate-heading"
            />
          </div>
        </div>

        {/* Content List Area */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 no-scrollbar">
            <AwaitingHandoffPanel />
            <RejectionWarningPanel
              orderCodes={Object.fromEntries(
                [...pendingOrders, ...(delayedOrdersData?.content ?? [])].map((order) => [order.id, order.orderCode]),
              )}
            />
            <DispatcherAgentPanel context={{ drivers, vehicles, manifests, orders: [...pendingOrders, ...(delayedOrdersData?.content ?? []), ...(canceledOrdersData?.content ?? [])] }} />
            {/* Tab 1: Manifest List */}
            {activeTab === 'manifests' && (
              <>
                {filteredManifests.length === 0 ? (
                  <div className="py-12 text-center text-slate-muted text-xs">
                    <Path size={36} className="mx-auto mb-2 opacity-40" />
                    {tr('adminDispatch.noTrips')}
                  </div>
                ) : (
                  filteredManifests.map((manifest) => {
                    const isSelected = selectedManifest?.id === manifest.id;
                    const stopCount = manifest.stops ? manifest.stops.length : 0;
                    const isAppendable = manifest.status === 'ASSIGNED' || manifest.status === 'IN_PROGRESS';
                    return (
                      <Droppable
                        key={manifest.id}
                        id={`manifest:${manifest.id}`}
                        data={{ kind: 'manifest', manifest }}
                        disabled={!isAppendable || !draggedItem}
                      >
                        {({ isOver }) => (
                      <div
                        onClick={() => setSelectedManifestId(manifest.id)}
                        className={`p-3.5 rounded-xl border transition cursor-pointer ${
                          isOver
                            ? 'border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-400/40'
                            : isSelected
                            ? 'bg-surface-main border-blue-500/80 shadow-sm ring-1 ring-blue-500/30'
                            : 'bg-surface-main border-border-strong/70 hover:border-slate-300'
                        } ${isAppendable && draggedItem ? 'outline-dashed outline-1 outline-emerald-300 outline-offset-2' : ''}`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-heading">
                                {manifest.manifestCode}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface-main text-blue-700 border border-border-strong">
                                {manifest.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-muted mt-0.5 flex items-center gap-1">
                              <span>{tr('adminDispatch.zone')} <strong>{manifest.zoneId || 'HCM-ALL'}</strong></span>
                              <span>•</span>
                              <span>{manifest.createdAt ? new Date(manifest.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-bold text-blue-600">
                              {tr('adminDispatch.orders', { count: manifest.totalOrders })}
                            </span>
                            <p className="text-xs text-slate-muted">{tr('adminDispatch.stops', { count: stopCount })}</p>
                          </div>
                        </div>

                        {/* Metrics Badges */}
                        <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-border-strong/60 text-[11px]">
                          <div className="flex items-center gap-1 text-slate-600">
                            <Scales size={14} className="text-slate-muted" />
                            <span>{manifest.totalWeight?.toFixed(1) || 0} kg</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-600">
                            <NavigationArrow size={14} className="text-slate-muted" />
                            <span>{manifest.totalDistanceKm?.toFixed(1) || 0} km</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-600">
                            <Clock size={14} className="text-slate-muted" />
                            <span>{tr('adminDispatch.minutes', { count: Math.round(manifest.estimatedDurationMinutes || 0) })}</span>
                          </div>
                        </div>

                        {/* Utilization Bar */}
                        <div className="mt-2.5">
                          <div className="flex justify-between text-[11px] text-slate-muted mb-1">
                            <span>{tr('adminDispatch.loadUsed')}</span>
                            <span className="font-semibold text-slate-body">
                              {Math.round(manifest.weightUtilizationPercent || 0)}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full"
                              style={{ width: `${Math.min(100, manifest.weightUtilizationPercent || 0)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                        )}
                      </Droppable>
                    );
                  })
                )}
              </>
            )}

            {/* Tab 2: Orders List */}
            {activeTab === 'orders' && (
              <>
                {unassignedOrdersList.length > 0 && (
                  <div className="p-3 mb-2 rounded-xl bg-surface-main border border-border-strong text-amber-900 text-xs">
                    <div className="flex items-center justify-between font-bold mb-1">
                      <span className="flex items-center gap-1.5 text-amber-800">
                        <WarningCircle size={15} weight="fill" className="text-amber-600" />
                        {tr('adminDispatch.cannotPlan', { count: unassignedOrdersList.length })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setUnassignedOrdersList([])}
                        className="text-[11px] text-amber-700 hover:text-amber-900 font-semibold underline"
                      >
                        {tr('adminDispatch.dismiss')}
                      </button>
                    </div>
                    <p className="text-xs text-amber-700 leading-relaxed">
                      {tr('adminDispatch.cannotPlanNote')}
                    </p>
                  </div>
                )}
                {filteredOrders.length === 0 ? (
                  <div className="py-12 text-center text-slate-muted text-xs">
                    <Package size={36} className="mx-auto mb-2 opacity-40" />
                    {tr('adminDispatch.noOrders')}
                  </div>
                ) : (
                  filteredOrders.map((order) => {
                    const createdUnits = (order.shipmentUnits || []).filter((u) => u.status === 'CREATED');
                    const isExpanded = expandedOrderId === order.id;
                    const isUnassigned = unassignedOrdersList.includes(order.id);
                    const failure = dispatchFailures.find(f => f.orderId === order.id);
                    return (
                    <div key={order.id} className="rounded-xl border border-border-strong/70 bg-surface-main">
                      <Draggable id={`order:${order.id}`} data={{ kind: 'order', order }} className="p-3.5 text-xs space-y-2 transition hover:shadow-md rounded-t-xl">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-heading flex items-center gap-1">
                            <DotsSixVertical size={14} className="text-slate-300" />
                            {order.orderCode}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isUnassigned && (
                              <span
                                className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface-main text-rose-700 border border-border-strong max-w-[120px] truncate"
                                title={failure ? (FAILURE_REASON_LABELS[failure.code] || failure.code) : tr('adminDispatch.notPlanned')}
                              >
                                {failure ? (FAILURE_REASON_LABELS[failure.code] || failure.code) : tr('adminDispatch.notPlanned')}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface-main text-amber-700 border border-border-strong">
                              {order.status}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface-main text-blue-700 border border-border-strong">
                              {order.serviceType}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1 text-[11px] text-slate-600">
                          <div className="flex items-start gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-blue-500 mt-1 flex-shrink-0" />
                            <span className="truncate"><strong>{tr('adminDispatch.pickupShort')}</strong> {order.contact?.senderAddress || tr('adminDispatch.noAddress')}</span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-orange-500 mt-1 flex-shrink-0" />
                            <span className="truncate"><strong>{tr('adminDispatch.deliveryShort')}</strong> {order.contact?.receiverAddress || tr('adminDispatch.noAddress')}</span>
                          </div>
                        </div>
                      </Draggable>

                      {createdUnits.length > 0 && (
                        <div className="px-3.5 pb-2">
                          <button
                            type="button"
                            onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                            className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-muted hover:text-slate-body py-1"
                          >
                            <span className="flex items-center gap-1"><Cube size={12} /> {tr('adminDispatch.parcelsDrag', { count: createdUnits.length })}</span>
                            <CaretRight size={11} className={`transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                          </button>
                          {isExpanded && (
                            <div className="mt-1 space-y-1">
                              {createdUnits.map((unit) => (
                                <Draggable
                                  key={unit.id}
                                  id={`unit:${order.id}:${unit.id}`}
                                  data={{ kind: 'unit', order, unitId: unit.id }}
                                  className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-border-strong bg-slate-50 hover:border-blue-300 hover:bg-blue-50/50 text-[11px] text-slate-600 transition"
                                >
                                  <DotsSixVertical size={11} className="text-slate-300 flex-shrink-0" />
                                  <Cube size={11} className="text-blue-500 flex-shrink-0" />
                                  <span className="font-semibold text-slate-body">{unit.unitCode}</span>
                                  <span className="text-slate-muted ml-auto truncate">
                                    {(order.items || []).find((item) => item.id === unit.orderItemId)?.itemName || tr('adminDispatch.parcelN', { n: unit.unitNumber })}
                                  </span>
                                </Draggable>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    );
                  })
                )}
              </>
            )}

            {/* Tab 3: Fleet List */}
            {activeTab === 'fleet' && (
              <>
                {vehicles.length === 0 ? (
                  <div className="py-12 text-center text-slate-muted text-xs">
                    <Car size={36} className="mx-auto mb-2 opacity-40" />
                    {tr('adminDispatch.noVehicles')}
                  </div>
                ) : (
                  vehicles.map((v) => {
                    const driver = drivers.find((d) => d.id === v.currentDriverId);
                    return (
                      <Droppable key={v.id} id={`vehicle-card:${v.id}`} data={{ kind: 'vehicle', vehicle: v }} disabled={!draggedItem}>
                        {({ isOver }) => {
                          const fit = draggedItem && isOver ? checkVehicleFit(draggedItem.order, v, draggedItem.unitId) : null;
                          const showRed = !!fit && !fit.fits;
                          return (
                      <div
                        className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition ${
                          showRed
                            ? 'border-red-400 bg-red-50/80 ring-2 ring-red-400/40'
                            : isOver
                            ? 'border-emerald-400 bg-emerald-50/80 ring-2 ring-emerald-400/40'
                            : 'border-border-strong/70 bg-surface-main'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                                showRed
                                  ? 'bg-red-500 text-white'
                                  : isOver
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-slate-100 text-slate-muted'
                              }`}
                            >
                              <Car size={14} weight={isOver ? 'fill' : 'regular'} />
                            </span>
                            <span className="font-bold text-slate-heading">
                              {v.plateNumber}
                            </span>
                            <span className="text-[11px] text-slate-muted">({v.vehicleType || tr('adminIncidents.vehicle.TRUCK')})</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              v.status === 'ACTIVE'
                                ? 'bg-surface-main text-emerald-700 border border-border-strong'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {v.status}
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-muted">
                          <span>{tr('adminDispatch.maxPayload')} <strong>{v.maxWeight ? `${v.maxWeight} kg` : tr('adminDispatch.notDeclared')}</strong></span>
                          <span>{tr('adminDispatch.boxVolume')} <strong>{v.boxLength && v.boxWidth && v.boxHeight ? `${((v.boxLength * v.boxWidth * v.boxHeight) / 1000000).toFixed(1)} m³` : tr('adminDispatch.notDeclared')}</strong></span>
                        </div>
                        <p className="text-xs text-slate-muted">
                          {tr('adminDispatch.driver')} <strong>{driver?.fullName || tr('adminDispatch.unassignedDriver')}</strong>
                        </p>

                        {isOver && fit && (
                          <div
                            className={`mt-2 pt-2 border-t text-[11px] space-y-1 ${
                              showRed
                                ? 'border-red-200 text-red-700'
                                : 'border-emerald-200 text-emerald-700'
                            }`}
                          >
                            <div className="flex justify-between">
                              <span>{tr('adminDispatch.boxAvailable')}</span>
                              <strong>{v.boxLength || 0}×{v.boxWidth || 0}×{v.boxHeight || 0} cm</strong>
                            </div>
                            <div className="flex justify-between">
                              <span>{tr('adminDispatch.payloadNeed')}</span>
                              <strong>{fit.demand.weightKg.toFixed(1)}kg / {fit.maxWeightKg}kg</strong>
                            </div>
                            <div className="flex justify-between">
                              <span>{tr('adminDispatch.volumeNeed')}</span>
                              <strong>{fit.demand.volumeCbm.toFixed(2)}m³ / {fit.maxVolumeCbm.toFixed(2)}m³</strong>
                            </div>
                            {draggedItem?.kind === 'unit' && (
                              <p className="text-slate-muted">{tr('adminDispatch.splitting', { order: draggedItem.order.orderCode })}</p>
                            )}
                            {!fit.hasDriver ? (
                              <p className="font-bold">{tr('adminDispatch.dropNoDriver')}</p>
                            ) : !fit.isActive ? (
                              <p className="font-bold">{tr('adminDispatch.dropInactive')}</p>
                            ) : !fit.capacityDeclared ? (
                              <p className="font-bold">{tr('adminDispatch.dropNoSpecs')}</p>
                            ) : showRed ? (
                              <p className="font-bold">{tr('adminDispatch.dropNoRoom')}</p>
                            ) : (
                              <p className="font-bold">{tr('adminDispatch.dropOk')}</p>
                            )}
                          </div>
                        )}
                      </div>
                          );
                        }}
                      </Droppable>
                    );
                  })
                )}
              </>
            )}
          </div>
      </div>

      {/* Right: Map, full bleed — dashboard-style */}
      <div className="h-[45dvh] md:h-full flex-none md:flex-1 min-w-0 flex flex-col bg-surface-main overflow-hidden relative">
          {/* Map Top Bar */}
          <div className="h-14 border-b border-border-strong/50 px-4 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar bg-surface-paper/80 backdrop-blur flex-shrink-0 z-10">
            {selectedManifest ? (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-surface-main text-blue-700 flex items-center justify-center font-bold text-xs">
                  MNF
                </div>
                <div>
                  <h3 className="font-bold text-xs text-slate-heading flex items-center gap-2">
                    {selectedManifest.manifestCode}
                    <span className="font-normal text-slate-muted text-[11px]">
                      {tr('adminDispatch.stops', { count: selectedManifest.stops?.length || 0 })}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-muted">
                    {tr('adminDispatch.routeMeta', { km: selectedManifest.totalDistanceKm?.toFixed(1) ?? '—', minutes: Math.round(selectedManifest.estimatedDurationMinutes) })}
                  </p>
                </div>
              </div>
            ) : (
              <span className="min-w-0 truncate text-xs text-slate-muted">{tr('adminDispatch.pickTrip')}</span>
            )}

            {/* Map Style Controls */}
            <div className="flex flex-shrink-0 items-center gap-2">
              <span
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-main border border-border-strong text-[11px] font-semibold text-blue-700"
                title={tr('adminDispatch.vehiclesShownHint')}
              >
                <Truck size={13} weight="fill" />
                {tr('adminDispatch.vehiclesShown', { shown: Object.keys(fleetLocations).length, total: activeVehiclesWithDriver.length })}
              </span>
              <button
                type="button"
                onClick={() => setRouteDetailsOpen((open) => !open)}
                className="px-3 py-1.5 rounded-lg bg-brand-navy text-[11px] font-semibold text-white hover:bg-brand-navy-hover transition-colors"
              >
                {tr('adminDispatch.route')}
              </button>
              <button
                type="button"
                onClick={() => setRedispatchPanelOpen((open) => !open)}
                className="px-3 py-1.5 rounded-lg border border-border-strong bg-surface-main text-[11px] font-semibold text-amber-800 hover:bg-slate-50 transition-colors"
              >
                {tr('adminDispatch.needsAction', { count: redispatchOrders.length })}
              </button>
              <button
                onClick={() => setMapStyle(mapStyle === 'streets' ? 'satellite' : 'streets')}
                className="px-3 py-1.5 rounded-lg border border-border-strong bg-surface-main text-[11px] font-medium text-slate-body hover:bg-slate-50 transition-colors"
              >
                {mapStyle === 'streets' ? tr('adminDispatch.satellite') : tr('adminDispatch.streets')}
              </button>
            </div>
          </div>

          {/* Floating Redispatch/Cancelled Panel — top-right corner */}
          {redispatchPanelOpen && (
          <div className="absolute top-16 right-3 z-20 w-72 max-h-[calc(100%-4.5rem)] flex flex-col bg-surface-main/95 backdrop-blur border border-amber-300/70 rounded-2xl shadow-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setRedispatchPanelOpen((open) => !open)}
              className="px-3.5 py-2.5 border-b border-border-strong bg-surface-main flex items-center justify-between flex-shrink-0"
            >
              <div className="flex items-center gap-2">
                <WarningCircle size={16} weight="fill" className="text-amber-500" />
                <span className="text-xs font-bold text-amber-800">{tr('adminDispatch.redispatch')}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-bold min-w-[18px] text-center">
                  {redispatchOrders.length}
                </span>
              </div>
              <CaretRight
                size={14}
                className={`text-amber-600 transition-transform ${redispatchPanelOpen ? 'rotate-90' : ''}`}
              />
            </button>

            {redispatchPanelOpen && (
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2 no-scrollbar">
                {redispatchOrders.length === 0 ? (
                  <p className="text-center text-xs text-slate-muted py-6 px-2">
                    {tr('adminDispatch.noRedispatch')}
                  </p>
                ) : (
                  redispatchOrders.map((order) => (
                    <Draggable
                      key={order.id}
                      id={`redispatch:${order.id}`}
                      data={{ kind: 'order', order }}
                      className={`p-2.5 rounded-xl border text-[11px] bg-surface-main transition hover:shadow-md hover:-translate-y-0.5 ${
                        order.status === 'CANCELED' ? 'border-red-200' : 'border-orange-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-slate-heading flex items-center gap-1">
                          <DotsSixVertical size={13} className="text-slate-300" />
                          {order.orderCode}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                            order.status === 'CANCELED'
                              ? 'bg-surface-main text-red-700 border border-border-strong'
                              : 'bg-surface-main text-orange-700 border border-border-strong'
                          }`}
                        >
                          {order.status === 'CANCELED' ? tr('adminFees.status.CANCELED') : tr('adminDispatch.redispatch')}
                        </span>
                      </div>
                      <p className="truncate text-slate-muted">
                        {order.contact?.receiverAddress || tr('adminDispatch.noDeliveryAddress')}
                      </p>
                      <p className="mt-1 text-xs text-slate-muted">{tr('adminDispatch.redispatchHint')}</p>
                    </Draggable>
                  ))
                )}
              </div>
            )}
          </div>
          )}

          {/* Map Container */}
          <div className="flex-1 relative bg-slate-100 overflow-hidden">
            {MAPBOX_TOKEN ? (
              <Map
                ref={mapRef}
                {...viewState}
                onMove={(evt: any) => setViewState(evt.viewState)}
                mapStyle={
                  mapStyle === 'streets'
                    ? prefersDark
                      ? 'mapbox://styles/mapbox/dark-v11'
                      : 'mapbox://styles/mapbox/streets-v12'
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
                {(safeRouteGeoJson || routeGeoJson) && (
                  <Source id="route-source" type="geojson" data={safeRouteGeoJson || routeGeoJson}>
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
                  <div className="w-8 h-8 rounded-full bg-slate-900 border-2 border-white text-white flex items-center justify-center shadow-lg text-xs" title={tr('adminDispatch.depot')}>
                    <Buildings size={16} weight="fill" aria-hidden="true" />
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
                            ? 'bg-emerald-600 ring-2 ring-emerald-400/40'
                            : 'bg-orange-500 ring-2 ring-orange-400/40'
                        }`}
                        title={`${stop.sequenceOrder}. [${stop.stopType}] ${stop.address || ''}`}
                      >
                        {stop.sequenceOrder}
                      </div>
                    </Marker>
                  );
                })}

                {/* Fleet Markers — toàn bộ xe đã duyệt (ACTIVE) đang có tài xế & vị trí GPS */}
                {activeVehiclesWithDriver.map((v) => {
                  const loc = v.currentDriverId ? fleetLocations[v.currentDriverId] : undefined;
                  if (!loc) return null;
                  return (
                    <Marker
                      key={`vehicle-${v.id}`}
                      longitude={loc.longitude}
                      latitude={loc.latitude}
                      anchor="center"
                      onClick={(e: any) => {
                        e.originalEvent?.stopPropagation?.();
                        setVehiclePopupInfo({ vehicle: v, longitude: loc.longitude, latitude: loc.latitude });
                      }}
                    >
                      <Droppable id={`vehicle-marker:${v.id}`} data={{ kind: 'vehicle', vehicle: v }} disabled={!draggedItem}>
                        {({ isOver }) => {
                          const fit = draggedItem && isOver ? checkVehicleFit(draggedItem.order, v, draggedItem.unitId) : null;
                          const showRed = !!fit && !fit.fits;
                          return (
                          <div
                            className={`relative cursor-pointer rounded-full border-2 border-white p-1.5 text-white shadow-lg transition-transform hover:scale-110 ${
                              showRed
                                ? 'bg-red-500 scale-125 ring-4 ring-red-300/50'
                                : isOver
                                ? 'bg-amber-500 scale-125 ring-4 ring-amber-300/50'
                                : 'bg-emerald-600'
                            }`}
                            title={`${v.plateNumber} (${v.status})`}
                          >
                            <Truck size={14} weight="fill" />
                            {!isOver && (
                              <span className="absolute inset-0 rounded-full border-2 border-emerald-500 animate-ping opacity-60" />
                            )}
                          </div>
                          );
                        }}
                      </Droppable>
                    </Marker>
                  );
                })}

                {/* Popup for Selected Vehicle */}
                {vehiclePopupInfo && (
                  <Popup
                    longitude={vehiclePopupInfo.longitude}
                    latitude={vehiclePopupInfo.latitude}
                    anchor="bottom"
                    onClose={() => setVehiclePopupInfo(null)}
                    closeOnClick={false}
                    className="z-50 text-xs"
                  >
                    <div className="p-2 space-y-1 min-w-[180px]">
                      <div className="flex items-center justify-between gap-2 border-b pb-1">
                        <span className="font-bold text-slate-heading">{vehiclePopupInfo.vehicle.plateNumber}</span>
                        <span className="px-1.5 py-0.2 rounded text-[11px] font-bold text-white bg-emerald-600">
                          {vehiclePopupInfo.vehicle.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {tr('adminDispatch.driver')}{' '}
                        <strong>
                          {drivers.find((d) => d.id === vehiclePopupInfo.vehicle.currentDriverId)?.fullName || tr('lib.rejection.source.UNKNOWN')}
                        </strong>
                      </p>
                      <p className="text-xs text-slate-muted">{tr('adminDispatch.vehicleType', { type: vehiclePopupInfo.vehicle.vehicleType || 'N/A' })}</p>
                    </div>
                  </Popup>
                )}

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
                        <span className="font-bold text-slate-heading">
                          {tr('adminDispatch.stopN', { n: popupInfo.sequenceOrder })}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[11px] font-bold text-white ${
                            popupInfo.stopType === 'PICKUP' ? 'bg-emerald-600' : 'bg-orange-500'
                          }`}
                        >
                          {popupInfo.stopType === 'PICKUP' ? tr('ui.eta.stop.PICKUP') : tr('ui.eta.stop.DELIVERY')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-tight">
                        {popupInfo.address || tr('adminDispatch.noAddressShort')}
                      </p>
                      {popupInfo.orderCode && (
                        <p className="text-xs text-slate-muted">
                          {tr('adminDispatch.orderCode')} <strong>{popupInfo.orderCode}</strong>
                        </p>
                      )}
                    </div>
                  </Popup>
                )}
              </Map>
            ) : (
              <div className="flex items-center justify-center h-full text-xs text-slate-muted">
                {tr('adminDispatch.missingToken')}
              </div>
            )}
          </div>

          {/* Bottom Stop Sequence Timeline (When Manifest is Selected) */}
          {routeDetailsOpen && selectedManifest && selectedManifest.stops && selectedManifest.stops.length > 0 && (
            <div className="h-72 min-w-0 border-t border-border-strong/80 bg-surface-main/95 backdrop-blur p-3 flex flex-col flex-shrink-0 z-10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-heading flex items-center gap-1.5">
                  <Clock size={16} className="text-blue-500" />
                  {tr('adminDispatch.stopOrder')}
                </span>
                <span className="text-[11px] text-slate-muted">
                  {tr('adminDispatch.constraint')}
                </span>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto custom-scrollbar lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.7fr)] lg:overflow-hidden">
                <div className="min-w-0 overflow-x-auto flex items-center gap-3 pb-1 custom-scrollbar">
                  {selectedManifest.stops
                    .slice()
                    .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
                    .map((stop) => {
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
                          className="flex-shrink-0 w-64 p-2.5 rounded-xl border border-border-strong bg-slate-50 hover:border-blue-400 transition cursor-pointer text-xs group relative"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold text-white ${
                                isPickup ? 'bg-emerald-500' : 'bg-orange-500'
                              }`}
                            >
                              {stop.sequenceOrder}
                            </span>
                            <span
                              className={`text-[11px] font-bold ${
                                isPickup ? 'text-emerald-600' : 'text-orange-500'
                              }`}
                            >
                              {isPickup ? tr('adminDispatch.pickupStop') : tr('adminDispatch.deliveryStop')}
                            </span>
                          </div>
                          <p className="text-xs text-slate-body line-clamp-2 leading-tight">
                            {stop.address || tr('adminDispatch.stopAddress')}
                          </p>
                          {stop.orderCode && (
                            <span className="text-[11px] text-slate-muted block mt-1">
                              {stop.orderCode}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
                <div className="min-h-0 overflow-y-auto rounded-xl border border-border-strong bg-surface-main p-3 custom-scrollbar">
                  <ManifestEtaTimeline
                    manifestId={selectedManifest.id}
                    title={tr('adminDispatch.etaTitle')}
                    compact
                  />
                </div>
              </div>
            </div>
          )}
        </div>
    </div>
    </>

    <DragOverlay dropAnimation={null}>
      {draggedItem ? (
        <div className="px-3 py-2 rounded-xl bg-primary-blue text-white text-xs font-bold shadow-2xl flex items-center gap-1.5">
          <DotsSixVertical size={14} />
          {draggedItem.kind === 'unit'
            ? tr('adminDispatch.dragParcel', { code: (draggedItem.order.shipmentUnits || []).find((u) => u.id === draggedItem.unitId)?.unitCode || '' })
            : tr('adminDispatch.dragOrder', { code: draggedItem.order.orderCode })}
        </div>
      ) : null}
    </DragOverlay>
    </DndContext>
  );
}
