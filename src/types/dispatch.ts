// RETURN xuất hiện khi đơn bị huỷ giữa chừng và hàng phải quay về điểm lấy.
export type ManifestStopType = 'PICKUP' | 'DELIVERY' | 'RETURN';

export type ArrivalExceptionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ArrivalExceptionReason = 'PIN_LOCATION_INACCURATE' | 'ACCESS_RESTRICTED' | 'LARGE_BUILDING_OR_COMPLEX' | 'SAFE_STOPPING_POINT' | 'GPS_DRIFT' | 'ROAD_ACCESS_BLOCKED' | 'OTHER';

export interface ArrivalExceptionRequest {
  id: string;
  manifestId: string;
  stopId: string;
  driverId: string;
  reasonCode: ArrivalExceptionReason | string;
  reasonNote?: string | null;
  requestLatitude: number;
  requestLongitude: number;
  requestDistanceMeters: number;
  requestedAt: string;
  status: ArrivalExceptionStatus;
  decisionBy?: string | null;
  decisionAt?: string | null;
  decisionNote?: string | null;
  createdAt: string;
  updatedAt: string;
}
// Khớp `manifest-stop.entity.ts`: PENDING -> IN_PROGRESS -> ARRIVED -> SUCCESS là
// vòng đời vận hành; COMPLETED còn đọc được cho bản ghi từ client mobile cũ.
export type ManifestStopStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'ARRIVED'
  | 'SUCCESS'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELED';
// Khớp `manifest.entity.ts`: OFFERED là giữ chỗ độc quyền chờ tài xế nhận.
export type ManifestStatus =
  | 'OFFERED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELED';

export interface ManifestStop {
  id: string;
  manifestId: string;
  orderId: string;
  /** Id các kiện (shipment unit) xử lý tại điểm dừng này; null = stop cấp đơn kiểu cũ. */
  shipmentUnitIds: string[] | null;
  orderCode: string | null;
  sequenceOrder: number;
  stopType: ManifestStopType;
  address: string | null;
  lat: number | null;
  lng: number | null;
  weightKg: number;
  volumeCbm: number;
  shippingFee: number | null;
  paymentMethod: string | null;
  declaredValue: number | null;
  businessUserId: string | null;
  status: ManifestStopStatus;
  evidenceImageUrl: string | null;
  completionNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Manifest {
  id: string;
  manifestCode: string;
  driverId: string | null;
  vehicleId: string | null;
  zoneId: string | null;
  status: ManifestStatus;
  totalWeight: number;
  totalVolume: number;
  totalOrders: number;
  totalDistanceKm: number;
  estimatedDurationMinutes: number;
  weightUtilizationPercent: number;
  volumeUtilizationPercent: number;
  stops: ManifestStop[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export type EtaSource =
  | 'CURRENT_GPS'
  | 'ROUTE_PLAN'
  | 'FALLBACK'
  | 'UNAVAILABLE';

export type EtaRoutingProvider = 'OSRM' | 'HAVERSINE' | 'NONE';

export interface ManifestStopEta {
  stopId: string;
  sequence: number;
  type: ManifestStopType;
  status: ManifestStopStatus;
  estimatedArrivalAt: string | null;
  estimatedDurationRemainingSeconds: number | null;
  actualArrivalAt: string | null;
}

export interface ManifestEta {
  manifestId: string;
  routeVersion: number;
  etaCalculatedAt: string;
  etaSource: EtaSource;
  etaStale: boolean;
  routingProvider: EtaRoutingProvider;
  gpsLastSeenAt: string | null;
  stops: ManifestStopEta[];
}

/** Compact manifest identity used by order tracking. */
export interface ManifestSummary {
  id: string;
  manifestCode: string;
  status: string;
  totalOrders: number;
  createdAt: string;
}

export interface LocationDto {
  lat: number;
  lng: number;
  address?: string;
}

export interface OrderInputDto {
  orderId: string;
  orderCode?: string;
  weightKg?: number;
  volumeCbm?: number;
  pickup: LocationDto;
  delivery: LocationDto;
}

export interface VehicleInputDto {
  vehicleId: string;
  driverId: string;
  plateNumber?: string;
  maxWeightKg?: number;
  maxVolumeCbm?: number;
  currentLocation?: LocationDto;
}

export interface AutoDispatchPlanRequest {
  zoneId?: string;
  maxOrders?: number;
  orderIds?: string[];
  orders?: OrderInputDto[];
  vehicles?: VehicleInputDto[];
}

export interface StructuredFailure {
  orderId: string;
  shipmentUnitId?: string;
  code: string;
  stage: string;
  retryable: boolean;
  radiusReachedKm?: number;
  details?: Record<string, any>;
}

export interface AutoDispatchPlanResponse {
  success: boolean;
  message: string;
  totalOrdersDispatched: number;
  unassignedOrderIds: string[];
  manifests: Manifest[];
  failures?: StructuredFailure[];
}

/**
 * Dispatch Board kéo-thả gán thủ công. Đúng MỘT trong hai đích:
 * - `vehicleId`: thả (đơn hoặc kiện) lên một xe → tạo chuyến mới (OFFERED).
 * - `targetManifestId`: thả vào một chuyến đang chạy → tạo add-on offer thủ công.
 */
export interface ManualAssignRequest {
  orderId: string;
  vehicleId?: string;
  targetManifestId?: string;
  /** Must match the vehicle's current Fleet pairing; only valid for vehicle targets. */
  driverId?: string;
  /** Omitted or empty = remaining CREATED units; legacy orders use item quantities. */
  shipmentUnitIds?: string[];
}

export interface ManualAddonOffer {
  id: string;
  manifestId: string;
  driverId: string;
  vehicleId: string;
  status: 'PENDING';
  baseManifestVersion: number;
  newOrderIds: string[];
  expiresAt: string;
}

export type ManualAssignResponse =
  | { success: true; kind: 'manifest'; data: Manifest }
  | { success: true; kind: 'addon-offer'; data: ManualAddonOffer };

/** An item that can be dragged from the dispatch queues. */
export interface DispatchDragItem {
  kind: 'order' | 'unit';
  orderId: string;
  unitId?: string;
}

/** A normalized result used to explain why a vehicle cannot accept an order. */
export type VehicleFitReason = 'inactive_vehicle' | 'missing_driver' | 'weight' | 'volume' | 'dimensions';

export interface VehicleFitResult {
  fits: boolean;
  reasons: VehicleFitReason[];
  isActive: boolean;
  hasDriver: boolean;
  maxWeightKg: number;
  maxVolumeCbm: number;
  demand: {
    weightKg: number;
    volumeCbm: number;
    maxDimensions: { length: number; width: number; height: number };
    maxDims: { length: number; width: number; height: number };
  };
  remaining: {
    weightKg: number | null;
    volumeCbm: number | null;
  };
}

/**
 * Đơn có hàng đã lấy đang nằm ở chỗ tài xế gặp tai nạn / hỏng xe mà không có
 * vị trí GPS — chờ điều phối viên nhập điểm bàn giao (dispatcher AWAITING_HANDOFF).
 */
export interface AwaitingHandoff {
  orderId: string;
  orderCode: string | null;
  crashedDriverId: string | null;
  manifestCode: string | null;
  /** "Tài xế cũ: <tên> — Xe <biển số>" */
  contactName: string | null;
  contactPhone: string | null;
  since: string;
}
