'use client';

import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { authFetch } from '../../lib/authFetch';
import { tr } from '../../i18n/runtime';
import { isReturnedOrCanceledOrder } from '../../lib/order';

const EDITABLE_UNIT_STATUSES = new Set(['CREATED', 'ASSIGNED', 'PICKING_UP']);
const TERMINAL_ORDER_STATUSES = new Set(['DELIVERED', 'PARTIALLY_DELIVERED', 'RETURNED', 'CANCELED', 'FAILED']);
const VND = new Intl.NumberFormat('vi-VN');

/** Còn sửa được cờ "Đã thanh toán" khi chưa kiện nào lên xe — server kiểm lại (409). */
export function canEditGoodsPaid(order: any): boolean {
  if (!order || TERMINAL_ORDER_STATUSES.has(order.status)) return false;
  const units: any[] = Array.isArray(order.shipmentUnits) ? order.shipmentUnits : [];
  return units
    .filter((unit) => unit.status !== 'CANCELED')
    .every((unit) => EDITABLE_UNIT_STATUSES.has(unit.status));
}

interface GoodsPaidEditorProps {
  order: any;
  onUpdated: (order: any) => void;
}

/**
 * Chỉ sửa cờ "Đã thanh toán" từng quy cách (không sửa giá khai) trước khi lấy
 * hàng. Tài xế nhận số tiền mới cần thu ngay trên điểm giao.
 */
export function GoodsPaidEditor({ order, onUpdated }: GoodsPaidEditorProps) {
  const items: any[] = useMemo(() => (Array.isArray(order?.items) ? order.items : []), [order]);
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(Object.fromEntries(items.map((item) => [item.id, Boolean(item.goodsPaid)])));
  }, [items]);

  const editable = canEditGoodsPaid(order);
  const changed = items.some((item) => Boolean(item.goodsPaid) !== Boolean(draft[item.id]));
  const collect = items.reduce(
    (sum, item) => sum + (draft[item.id] ? 0 : (Number(item.declaredValue) || 0) * (Number(item.quantity) || 0)),
    0,
  );

  const save = async () => {
    setSaving(true);
    try {
      const response = await authFetch(`/api/v1/orders/${order.id}/items/goods-paid`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items.map((item) => ({ itemId: item.id, goodsPaid: Boolean(draft[item.id]) })) }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || tr('ui.goodsPaidEditor.failed'));
      toast.success(tr('ui.goodsPaidEditor.saved'));
      if (data?.data) onUpdated(data.data);
    } catch (error: any) {
      toast.error(error.message || tr('ui.goodsPaidEditor.failed'));
    } finally {
      setSaving(false);
    }
  };

  if (items.length === 0) return null;

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-sm font-semibold text-slate-heading">{tr('ui.goodsPaidEditor.title')}</p>
      <p className="mt-0.5 text-xs text-slate-muted">
        {editable ? tr('ui.goodsPaidEditor.hint') : tr('ui.goodsPaidEditor.locked')}
      </p>
      <ul className="mt-2 space-y-1.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300 accent-primary-blue disabled:cursor-not-allowed"
                checked={Boolean(draft[item.id])}
                disabled={!editable || saving}
                onChange={(event) => setDraft((prev) => ({ ...prev, [item.id]: event.target.checked }))}
              />
              <span className="text-slate-heading">{item.itemName || '—'} ×{item.quantity}</span>
            </label>
            <span className="text-xs text-slate-muted">{VND.format(Number(item.declaredValue) || 0)}đ</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
        {/* Đơn hoàn/huỷ không thu tiền hàng — ẩn như dòng thu hộ ở hộp Thanh toán. */}
        {!isReturnedOrCanceledOrder(order) ? (
          <span className="text-slate-muted">
            {tr('ui.goodsPaidEditor.collect')}: <b className="text-orange-600">{VND.format(collect)}đ</b>
          </span>
        ) : (
          <span />
        )}
        {editable && (
          <button
            type="button"
            onClick={save}
            disabled={!changed || saving}
            className="rounded-lg bg-primary-blue px-3 py-1.5 font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            {saving ? tr('ui.goodsPaidEditor.saving') : tr('ui.goodsPaidEditor.save')}
          </button>
        )}
      </div>
    </div>
  );
}
