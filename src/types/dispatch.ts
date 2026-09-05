export type ManifestStopType = 'PICKUP' | 'DELIVERY';
export type ManifestStopStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
export type ManifestStatus = 'DRAFT' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED';

export interface ManifestStop {
  id: string;
  manifestId: string;
  orderId: string;
  orderCode: string | null;
  sequenceOrder: number;
  stopType: ManifestStopType;
  address: string | null;
  lat: number | null;
  lng: number | null;
  status: ManifestStopStatus;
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

export interface AutoDispatchPlanResponse {
  success: boolean;
  message: string;
  totalOrdersDispatched: number;
  unassignedOrderIds: string[];
  manifests: Manifest[];
}

/** Dispatch Board drag-and-drop: assign one order directly to one chosen vehicle. */
export interface ManualAssignRequest {
  orderId: string;
  vehicleId: string;
  driverId?: string;
}
