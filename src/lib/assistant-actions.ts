import { authFetch } from './authFetch';
import { tr } from '@/i18n/runtime';
import { formatVnd as formatMoney } from '@/lib/money';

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
    goodsPaid?: boolean;
    /** Phần lấy theo quy cách chung người dùng nói trong chat (file thiếu cột / ô trống). */
    defaulted?: ('itemName' | 'quantity' | 'weight' | 'dimensions')[];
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

export interface OrderActionView {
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
    /** DOCUMENT = AI đọc từ ảnh/PDF: phải tick "đã đối chiếu" mới tạo được. */
    source?: {
      kind: 'TABLE' | 'DOCUMENT';
      fileId: string;
      fileName: string;
      sheet?: string;
      mapping?: { field: string; column: string }[];
    };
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

/** Lệnh rút tiền AI soạn: người dùng gõ lại số tiền rồi bấm mới gửi. */
export interface WithdrawalActionView {
  id: string;
  type: 'CREATE_WITHDRAWAL';
  status: ActionStatus;
  error?: string;
  result?: { requestCode: string; amount: number; feeAmount: number; netAmount: number; status: string };
  expiresAt: string;
  updatedAt?: string;
  preview: {
    kind: 'WITHDRAWAL';
    amount: number;
    fee: number;
    netAmount: number;
    bankAccount: { bankCode: string; bankName: string; accountEnding: string; holder: string };
    walletAvailable: number | null;
    balanceAfter: number | null;
    blockers: { code: string; message: string }[];
  };
}

export type AssistantActionView = OrderActionView | WithdrawalActionView;

export type ActionPatch =
  | { op: 'set_pickup_location'; lng: number; lat: number; address?: string }
  | { op: 'set_order_location'; orderId: string; lng: number; lat: number; address?: string }
  | { op: 'set_included'; orderId: string; included: boolean }
  | { op: 'merge_same_recipient' }
  | { op: 'requote' };

export interface AttachmentSummary {
  id: string;
  fileName: string;
  kind: 'TABLE' | 'DOCUMENT';
  mimeType: string;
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
  if (!response.ok) throw new Error(await readMessage(response, tr('lib.assistantActions.actionFailed')));
  const payload = await response.json();
  return payload.data as AssistantActionView;
}

export const getAction = (id: string) => actionRequest(encodeURIComponent(id));

/** confirmAmount: số tiền gõ lại (thẻ rút tiền); reviewed: đã đối chiếu với ảnh/PDF gốc (đơn đọc từ ảnh). */
export const confirmAction = (id: string, input: { confirmAmount?: string; reviewed?: boolean } = {}) =>
  actionRequest(`${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

export const cancelAction = (id: string) => actionRequest(`${encodeURIComponent(id)}/cancel`, { method: 'POST' });

export const patchAction = (id: string, patch: ActionPatch) =>
  actionRequest(encodeURIComponent(id), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });

export const MAX_TABLE_BYTES = 2 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export const TABLE_FILE_PATTERN = /\.(xlsx|csv)$/i;
export const IMAGE_FILE_PATTERN = /\.(png|jpe?g|webp)$/i;
export const DOCUMENT_FILE_PATTERN = /\.(png|jpe?g|webp|pdf)$/i;

/** Ảnh lớn hơn mức này được thu nhỏ ở trình duyệt trước khi tải lên (ảnh chụp điện thoại thường 3–8 MB). */
const IMAGE_SHRINK_BYTES = 1.5 * 1024 * 1024;
const IMAGE_MAX_EDGE = 2000;

/** Thu nhỏ ảnh về cạnh dài ≤ 2000px, JPEG — vẫn đủ nét để đọc chữ viết tay. */
async function shrinkImage(file: File): Promise<File> {
  if (file.size <= IMAGE_SHRINK_BYTES || typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export async function uploadAttachment(original: File): Promise<AttachmentSummary> {
  const isDocument = DOCUMENT_FILE_PATTERN.test(original.name);
  const file = IMAGE_FILE_PATTERN.test(original.name) ? await shrinkImage(original) : original;
  if (!isDocument && file.size > MAX_TABLE_BYTES) throw new Error(tr('lib.assistantActions.tableTooLarge'));
  if (isDocument && file.size > MAX_DOCUMENT_BYTES) throw new Error(tr('lib.assistantActions.documentTooLarge'));
  const form = new FormData();
  form.append('file', file, file.name);
  const response = await authFetch(`${API_BASE}/attachments`, { method: 'POST', body: form });
  if (!response.ok) throw new Error(await readMessage(response, tr('lib.assistantActions.uploadFailed')));
  const payload = await response.json();
  return payload.data as AttachmentSummary;
}

/** Byte của ảnh/PDF đã đính kèm (cần token nên không dùng thẳng URL trong <img>). */
export async function fetchAssistantFile(id: string): Promise<Blob> {
  const response = await authFetch(`${API_BASE}/files/${encodeURIComponent(id)}/download`);
  if (!response.ok) throw new Error(await readMessage(response, tr('lib.assistantActions.openFailed')));
  return response.blob();
}

/** Tải file trợ lý tạo ra (cần token nên không dùng thẻ <a href> trực tiếp). */
export async function downloadAssistantFile(id: string, fileName: string) {
  const response = await authFetch(`${API_BASE}/files/${encodeURIComponent(id)}/download`);
  if (!response.ok) throw new Error(await readMessage(response, tr('lib.assistantActions.downloadFailed')));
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
  value === null || value === undefined ? '—' : formatMoney(value);
