import { authFetch } from './authFetch';

/**
 * Thẻ thao tác của trợ lý AI (chat-service `assistant_actions`): AI chỉ soạn
 * nháp, việc thật chỉ chạy khi người dùng bấm xác nhận trên thẻ.
 */

const API_BASE = '/api/v1/chat/assistant';

export type ActionStatus = 'PENDING' | 'EXECUTING' | 'PARTIAL' | 'DONE' | 'FAILED' | 'CANCELED' | 'EXPIRED';

export interface DraftLocation {
  status: 'PENDING' | 'OK' | 'NEEDS_CONFIRM' | 'FAILED';
  source: 'FILE' | 'SAVED_ADDRESS' | 'GEOCODE' | 'MANUAL';
  lng?: number;
  lat?: number;
  matchedAddress?: string;
  message?: string;
}

export interface DraftQuote {
  quoteId: string;
  quoteExpiresAt: string;
  shippingFee: number;
  baseShippingFee?: number;
  tierLabel?: string;
  tierDiscountRate?: number;
  tierDiscountAmount?: number;
  surgeMultiplier?: number;
  surgeFee?: number;
  distanceKm?: number;
  durationMinutes?: number;
}

export interface DraftOrderView {
  id: string;
  lines: number[];
  reference: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverLabel?: string;
  location: DraftLocation | null;
  paymentMethod: 'COD' | 'PREPAID' | null;
  serviceType: 'STANDARD' | 'EXPRESS';
  note: string;
  items: {
    line: number;
    itemName: string;
    quantity: number;
    weight: number;
    length: number;
    width: number;
    height: number;
    declaredValue: number;
    isFragile: boolean;
  }[];
  packageCount: number;
  totalWeightKg: number;
  declaredTotal: number;
  codAmount: number;
  quote?: DraftQuote;
  quoteError?: string;
  errors: string[];
  warnings: string[];
  included: boolean;
  editable: boolean;
  create: {
    status: string;
    statusLabel: string;
    orderId?: string;
    orderCode?: string;
    chargedFee?: number;
    message?: string;
  };
}

export interface ActionBlocker {
  code: string;
  message: string;
  orderId?: string;
}

export interface AssistantActionView {
  id: string;
  type: 'CREATE_ORDER' | 'CREATE_ORDERS_BATCH';
  status: ActionStatus;
  error?: string;
  result?: {
    created?: { orderId?: string; orderCode?: string; shippingFee?: number }[];
    resultFile?: { id: string; fileName: string };
  };
  expiresAt: string;
  updatedAt?: string;
  preview: {
    kind: 'SINGLE' | 'BATCH';
    pickup: { address: string; label?: string; location: DraftLocation; origin?: 'SAVED_LABEL' | 'TYPED' | 'DEFAULT' };
    sender: { name: string; phone: string };
    source?: { fileName: string; sheet: string; mapping?: { field: string; column: string }[] };
    fileErrors: string[];
    notices: string[];
    orders: DraftOrderView[];
    totals: {
      orders: number;
      included: number;
      valid: number;
      needPin: number;
      invalid: number;
      created: number;
      pendingFee: number;
      prepaidFee: number;
      walletAvailable: number | null;
    };
    mergeSuggestions: { orderIds: string[]; receiverName: string; itemCount: number }[];
    blockers: ActionBlocker[];
  };
}

export type ActionPatch =
  | { op: 'set_pickup_location'; lng: number; lat: number; address?: string }
  | { op: 'set_order_location'; orderId: string; lng: number; lat: number; address?: string }
  | { op: 'set_included'; orderId: string; included: boolean }
  | { op: 'merge_same_recipient' }
  | { op: 'requote' };

export interface AttachmentSummary {
  id: string;
  fileName: string;
  size: number;
  sheets: { name: string; rowCount: number }[];
  notices: string[];
}

const readMessage = async (response: Response, fallback: string) => {
  const payload = await response.json().catch(() => null);
  const message = payload?.message;
  return (Array.isArray(message) ? message[0] : message) || fallback;
};

async function actionRequest(path: string, init: RequestInit = {}): Promise<AssistantActionView> {
  const response = await authFetch(`${API_BASE}/actions/${path}`, init);
  if (!response.ok) throw new Error(await readMessage(response, 'Không thực hiện được thao tác trên thẻ.'));
  const payload = await response.json();
  return payload.data as AssistantActionView;
}

export const getAction = (id: string) => actionRequest(encodeURIComponent(id));

export const confirmAction = (id: string) => actionRequest(`${encodeURIComponent(id)}/confirm`, { method: 'POST' });

export const cancelAction = (id: string) => actionRequest(`${encodeURIComponent(id)}/cancel`, { method: 'POST' });

export const patchAction = (id: string, patch: ActionPatch) =>
  actionRequest(encodeURIComponent(id), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });

export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

export async function uploadAttachment(file: File): Promise<AttachmentSummary> {
  if (file.size > MAX_ATTACHMENT_BYTES) throw new Error('File vượt quá 2 MB.');
  const form = new FormData();
  form.append('file', file, file.name);
  const response = await authFetch(`${API_BASE}/attachments`, { method: 'POST', body: form });
  if (!response.ok) throw new Error(await readMessage(response, 'Không tải được file lên.'));
  const payload = await response.json();
  return payload.data as AttachmentSummary;
}

/** Tải file trợ lý tạo ra (cần token nên không dùng thẻ <a href> trực tiếp). */
export async function downloadAssistantFile(id: string, fileName: string) {
  const response = await authFetch(`${API_BASE}/files/${encodeURIComponent(id)}/download`);
  if (!response.ok) throw new Error(await readMessage(response, 'Không tải được file (có thể đã hết hạn 24 giờ).'));
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const formatVnd = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : `${Math.round(value).toLocaleString('vi-VN')} ₫`;
