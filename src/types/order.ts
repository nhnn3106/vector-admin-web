/** Khớp enum `OrderStatus` của order-service. */
export type OrderStatus =
  | 'CREATED'
  | 'PARTIALLY_ASSIGNED'
  | 'ASSIGNED'
  | 'PICKING_UP'
  | 'PARTIALLY_PICKED_UP'
  | 'PICKED_UP'
  | 'PARTIALLY_IN_TRANSIT'
  | 'IN_TRANSIT'
  | 'PARTIALLY_DELIVERED'
  | 'DELIVERED'
  | 'DELAYED'
  | 'RETURNING'
  | 'RETURNED'
  | 'CANCELED';

export type PriorityType = 'NORMAL' | 'URGENT';
export type ServiceType = 'EXPRESS' | 'STANDARD';

export interface OrderContact {
  id?: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  senderProvince?: string;
  senderDistrict?: string;
  senderWard?: string;
  senderLat?: number;
  senderLng?: number;

  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverProvince?: string;
  receiverDistrict?: string;
  receiverWard?: string;
  receiverLat?: number;
  receiverLng?: number;
}

export interface OrderItem {
  id?: string;
  name: string;
  /** Tên kiện hàng doanh nghiệp đặt — tên thật order-service trả về (OrderItemResponse.itemName). */
  itemName?: string;
  quantity: number;
  weightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  price?: number;
  /** Giá trị khai báo của kiện — cơ sở ký quỹ tài xế, và với đơn COD cũng là tiền thu hộ. */
  declaredValue?: number;
  /** Tên field order-service thật sự trả về (OrderItemResponse); *Cm/*Kg ở trên là tên cũ của UI. */
  weight?: number;
  length?: number;
  width?: number;
  height?: number;
  isFragile?: boolean;
  keepUpright?: boolean;
  temperatureRequirement?: 'AMBIENT' | 'CHILLED' | 'FROZEN';
}

export interface OrderHistory {
  id?: string;
  status: OrderStatus;
  sourceEventId?: string | null;
  sourceEventType?: string | null;
  taskId?: string | null;
  taskType?: string | null;
  taskStatus?: string | null;
  previousTaskStatus?: string | null;
  locationHubId?: number | null;
  driverId?: string | null;
  shipmentUnitId?: string | null;
  description?: string | null;
  updatedByUserId?: string | null;
  /** One image URL from OrderHistoryResponse; POD notes are in description. */
  evidenceImageUrl?: string | null;
  /** Legacy cached payloads only; the current API uses description. */
  notes?: string;
  /**
   * Set when the row is not a status change: DISPATCH_ATTENTION (dispatcher
   * needs a human), DRIVER_ARRIVED (driver confirmed arrival, status unchanged),
   * PAYMENT_ATTENTION (driver escrow could not be held). Null for normal rows
   * and for rows written before the field existed.
   */
  eventType?: "DISPATCH_ATTENTION" | "DRIVER_ARRIVED" | "PAYMENT_ATTENTION" | "DELIVERY_FAILED" | string | null;
  createdAt: string;
}

/** Khớp enum `ShipmentUnitStatus` của order-service. */
export type ShipmentUnitStatus =
  | 'CREATED'
  | 'ASSIGNED'
  | 'PICKING_UP'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'DELAYED'
  | 'RETURNING'
  | 'RETURNED'
  | 'CANCELED';

/**
 * Một kiện hàng (parcel) trong đơn. Một đơn có thể tách thành nhiều
 * shipmentUnits, mỗi kiện có thể do một tài xế khác nhau đảm nhận cùng lúc —
 * đó là lý do order-level status có các mốc PARTIALLY_*.
 */
export interface ShipmentUnit {
  id: string;
  orderItemId: string;
  unitCode: string;
  unitNumber: number;
  status: ShipmentUnitStatus;
  driverId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  orderCode: string;
  customerId?: string;
  totalAmount?: number;
  shippingFee?: number;
  /** Phần cước tăng vì hàng lạnh / phí kiện dễ vỡ (trước ưu đãi hạng). */
  cargoFee?: number;
  fragileFee?: number;
  finalAmount?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  status: OrderStatus;
  serviceType: ServiceType;
  priorityType: PriorityType;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  contact?: OrderContact;
  items?: OrderItem[];
  histories?: OrderHistory[];
  shipmentUnits?: ShipmentUnit[];
}
