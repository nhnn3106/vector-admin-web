import { tr } from '@/i18n/runtime';
// Fleet Management Types

export type VehicleType = 'TRUCK' | 'VAN';
export type DriverStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE' | 'INCIDENT';
export type VehicleStatus = 'ACTIVE' | 'MAINTENANCE' | 'BROKEN';
export type TaskType = 'PICKUP' | 'DELIVERY';
export type TaskStatus = 'ASSIGNED' | 'EN_ROUTE' | 'ARRIVED' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
export type VehicleBookingStatus = 'BOOKED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type IncidentType = 'ACCIDENT' | 'BREAKDOWN' | 'NETWORK_ISSUE';
/** Sự cố tài xế tự báo làm xe dừng chạy (cùng luồng huỷ chuyến + bàn giao hàng). */
export const VEHICLE_STOPPING_INCIDENT_TYPES: IncidentType[] = ['ACCIDENT', 'BREAKDOWN'];
export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  ACCIDENT: tr('enums.incidentType.ACCIDENT'),
  BREAKDOWN: tr('enums.incidentType.BREAKDOWN'),
  NETWORK_ISSUE: tr('enums.incidentType.NETWORK_ISSUE'),
};
export type IncidentStatus = 'REPORTED' | 'PROCESSING' | 'RESOLVED';
/** Null on the row = reported directly by the driver, no confirmation window applied. */
export type DriverConfirmationStatus = 'PENDING' | 'CONFIRMED_OK' | 'CONFIRMED_ACCIDENT';

// -------------------------------------------------------------
// Vehicle Category: maxWeight is kg; boxLength/boxWidth/boxHeight are cm.
// Convert cubic centimetres to m³ by dividing their product by 1_000_000.
// -------------------------------------------------------------
export interface VehicleCategory {
  id: string;
  name: string;
  vehicleType: VehicleType;
  maxWeight: number;
  boxLength: number;
  boxWidth: number;
  boxHeight: number;
}

export interface VehicleCategoryCreateRequest {
  name: string;
  vehicleType: VehicleType;
  maxWeight: number;
  boxLength: number;
  boxWidth: number;
  boxHeight: number;
}

export interface VehicleCategoryUpdateRequest {
  name?: string;
  vehicleType?: VehicleType;
  maxWeight?: number;
  boxLength?: number;
  boxWidth?: number;
  boxHeight?: number;
}

// -------------------------------------------------------------
// Driver
// -------------------------------------------------------------
export interface Driver {
  id: string;
  userId: string;
  /** Fleet DriverResponse có trả về, nhưng có thể rỗng khi hồ sơ chưa được đồng bộ từ IAM. */
  fullName?: string | null;
  phoneNumber?: string | null;
  licenseNumber: string;
  /** Alias mirrored from iam-service (driver.document_submitted); có thể rỗng khi tài xế chưa nộp giấy tờ. */
  licenseClass?: string | null;
  licenseIssueDate?: string | null;
  licenseExpiryDate?: string | null;
  licenseFrontImageUrl?: string | null;
  licenseBackImageUrl?: string | null;
  currentVehicleId: string | null;
  status: DriverStatus;
}

export interface DriverCreateRequest {
  userId: string;
  licenseNumber: string;
}

export interface DriverUpdateRequest {
  licenseNumber: string;
}

export interface DriverStatusUpdateRequest {
  status: DriverStatus;
}

// -------------------------------------------------------------
// Vehicle
// -------------------------------------------------------------
export interface Vehicle {
  id: string;
  plateNumber: string;
  vehicleType: VehicleType | null;
  maxWeight: number | null;
  boxLength: number | null;
  boxWidth: number | null;
  boxHeight: number | null;
  /** Alias mirrored from iam-service (driver.document_submitted); rỗng cho tới khi có tài xế khai báo hoặc admin nhập tay. */
  brand?: string | null;
  color?: string | null;
  registrationCertificateFrontImageUrl?: string | null;
  registrationCertificateBackImageUrl?: string | null;
  inspectionExpiryDate?: string | null;
  inspectionCertificateImageUrl?: string | null;
  currentDriverId: string | null;
  status: VehicleStatus;
}

export interface VehicleCreateRequest {
  plateNumber: string;
  vehicleType: VehicleType;
  maxWeight?: number;
  boxLength?: number;
  boxWidth?: number;
  boxHeight?: number;
}

export interface VehicleUpdateRequest {
  plateNumber?: string;
  vehicleType?: VehicleType;
  maxWeight?: number;
  boxLength?: number;
  boxWidth?: number;
  boxHeight?: number;
}

// -------------------------------------------------------------
// Task
// -------------------------------------------------------------
export interface Task {
  id: string;
  manifestId: string | null;
  orderId: string;
  taskType: TaskType;
  address: string;
  lat: number;
  lng: number;
  sequenceOrder: number;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCreateRequest {
  orderId: string;
  manifestId?: string;
  taskType: TaskType;
  address?: string;
  lat?: number;
  lng?: number;
  sequenceOrder?: number;
}

export interface TaskUpdateRequest {
  manifestId?: string;
  taskType?: TaskType;
  address?: string;
  lat?: number;
  lng?: number;
  sequenceOrder?: number;
}

export interface TaskStatusUpdateRequest {
  status: TaskStatus;
}

// -------------------------------------------------------------
// Vehicle Booking
// -------------------------------------------------------------
export interface VehicleBooking {
  id: string;
  bookingCode: string;
  vehicleId: string;
  driverId: string;
  orderId: string | null;
  manifestId: string | null;
  taskId: string | null;
  plannedStartAt: string;
  plannedEndAt: string;
  actualStartAt: string | null;
  actualEndAt: string | null;
  note: string | null;
  status: VehicleBookingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleBookingCreateRequest {
  vehicleId: string;
  driverId: string;
  orderId?: string;
  manifestId?: string;
  taskId?: string;
  plannedStartAt: string;
  plannedEndAt: string;
  note?: string;
}

export interface VehicleBookingUpdateRequest {
  vehicleId?: string;
  driverId?: string;
  orderId?: string;
  manifestId?: string;
  taskId?: string;
  plannedStartAt?: string;
  plannedEndAt?: string;
  note?: string;
}

export interface VehicleBookingStatusUpdateRequest {
  status: VehicleBookingStatus;
}

// -------------------------------------------------------------
// Incident
// -------------------------------------------------------------
export interface Incident {
  id: string;
  driverId: string;
  driverName: string | null;
  driverPhone: string | null;
  driverNationalId: string | null;
  vehicleId: string | null;
  vehiclePlateNumber: string | null;
  vehicleBrand: string | null;
  vehicleType: VehicleType | null;
  taskId: string | null;
  orderId: string | null;
  incidentType: IncidentType;
  description: string;
  lat: number | null;
  lng: number | null;
  evidenceImages: string | null;
  status: IncidentStatus;
  createdAt: string;
  resolvedAt: string | null;
  driverConfirmationStatus: DriverConfirmationStatus | null;
  driverConfirmationDeadline: string | null;
}

export interface IncidentCreateRequest {
  driverId: string;
  taskId: string;
  vehicleId?: string;
  incidentType: IncidentType;
  description: string;
  lat: number;
  lng: number;
  evidenceImages: string;
}

export interface IncidentUpdateDetailsRequest {
  description: string;
  evidenceImages: string;
}

export interface IncidentStatusUpdateRequest {
  incidentStatus: IncidentStatus;
}
