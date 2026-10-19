'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  useGetAwaitingHandoffsQuery,
  useSetHandoffLocationMutation,
} from '../../../store/api/dispatchApi';
import type { AwaitingHandoff } from '../../../types/dispatch';

/** "10.78, 106.705" (chép từ Google Maps) → toạ độ; sai định dạng / ngoài phạm vi → null. */
export function parseLatLng(raw: string): { lat: number; lng: number } | null {
  const parts = raw.split(/[,\s]+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length !== 2) return null;
  const [lat, lng] = parts.map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

function HandoffRow({ item }: { item: AwaitingHandoff }) {
  const [value, setValue] = useState('');
  const [setHandoffLocation, { isLoading }] = useSetHandoffLocationMutation();
  const parsed = parseLatLng(value);

  const submit = async () => {
    if (!parsed) return;
    try {
      await setHandoffLocation({ orderId: item.orderId, ...parsed }).unwrap();
      toast.success(`Đã lưu điểm bàn giao cho đơn ${item.orderCode ?? ''}, đang tìm tài xế tới lấy.`);
    } catch (error: any) {
      toast.error(error?.data?.message || 'Không lưu được điểm bàn giao.');
    }
  };

  return (
    <li className="rounded-lg border border-amber-300/60 bg-white p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono font-bold text-slate-heading">{item.orderCode ?? item.orderId.slice(0, 8)}</span>
        <span className="text-[10px] text-slate-body">từ {new Date(item.since).toLocaleTimeString('vi-VN')}</span>
      </div>
      <p className="mt-1 text-slate-body">
        {item.contactName ?? 'Tài xế cũ'}
        {item.contactPhone && (
          <>
            {' · '}
            <a href={`tel:${item.contactPhone}`} className="font-mono text-primary-blue">
              {item.contactPhone}
            </a>
          </>
        )}
      </p>
      <div className="mt-2 flex gap-1.5">
        <input
          type="text"
          inputMode="decimal"
          placeholder="Vĩ độ, kinh độ — vd 10.78, 106.705"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={`Điểm bàn giao đơn ${item.orderCode ?? item.orderId}`}
          className="min-w-0 flex-1 rounded-lg border border-border-strong/60 px-2 py-1.5 font-mono text-[11px] text-slate-heading outline-none focus:ring-1 focus:ring-primary-blue"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!parsed || isLoading}
          className="rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-40"
        >
          Lưu
        </button>
      </div>
      {value && !parsed && <p className="mt-1 text-[10px] text-rose-500">Nhập dạng “vĩ độ, kinh độ”.</p>}
    </li>
  );
}

/**
 * Đơn có hàng đã lấy nằm ở chỗ tài xế gặp tai nạn / hỏng xe mà không có GPS:
 * hệ thống không tự điều tài xế khác cho tới khi có điểm bàn giao. Gọi tài xế
 * cũ hỏi vị trí rồi nhập vào đây. Không có đơn nào chờ thì không hiện gì.
 */
export function AwaitingHandoffPanel() {
  const { data: items = [] } = useGetAwaitingHandoffsQuery(undefined, { pollingInterval: 15_000 });
  if (items.length === 0) return null;

  return (
    <section aria-label="Đơn chờ nhập điểm bàn giao" className="rounded-xl border border-amber-400 bg-amber-50 p-3">
      <h2 className="text-xs font-bold text-amber-800">Chờ nhập điểm bàn giao ({items.length})</h2>
      <p className="mt-1 text-[11px] text-amber-900/80">
        Tài xế báo tai nạn / hỏng xe khi đang chở hàng nhưng không có vị trí GPS. Gọi tài xế cũ hỏi chỗ đang để
        hàng rồi nhập toạ độ — hệ thống sẽ cử tài xế khác tới lấy.
      </p>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <HandoffRow key={item.orderId} item={item} />
        ))}
      </ul>
    </section>
  );
}
