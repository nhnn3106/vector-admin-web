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
  quantity: number;
  weightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  price?: number;
}

export interface OrderHistory {
  id?: string;
  status: OrderStatus;
  notes?: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderCode: string;
  customerId?: string;
  totalAmount?: number;
  shippingFee?: number;
  finalAmount?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  codAmount?: number;
  status: OrderStatus;
  serviceType: ServiceType;
  priorityType: PriorityType;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  contact?: OrderContact;
  items?: OrderItem[];
  histories?: OrderHistory[];
}
