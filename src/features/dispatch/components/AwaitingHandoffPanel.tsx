'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  useGetAwaitingHandoffsQuery,
  useSetHandoffLocationMutation,
} from '../../../store/api/dispatchApi';
import type { AwaitingHandoff } from '../../../types/dispatch';
import { tr } from '@/i18n/runtime';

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
      toast.success(tr('dispatch.handoff.saved', { code: item.orderCode ?? '' }));
    } catch (error: any) {
      toast.error(error?.data?.message || tr('dispatch.handoff.saveFailed'));
    }
  };

  return (
    <li className="rounded-lg border border-amber-300/60 bg-surface-main p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono font-bold text-slate-heading">{item.orderCode ?? item.orderId.slice(0, 8)}</span>
        <span className="text-[11px] text-slate-body">{tr('dispatch.handoff.since', { time: new Date(item.since).toLocaleTimeString('vi-VN') })}</span>
      </div>
      <p className="mt-1 text-slate-body">
        {item.contactName ?? tr('dispatch.handoff.previousDriver')}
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
          placeholder={tr('dispatch.handoff.placeholder')}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={tr('dispatch.handoff.inputLabel', { code: item.orderCode ?? item.orderId })}
          className="min-w-0 flex-1 rounded-lg border border-border-strong/60 px-2 py-1.5 font-mono text-[11px] text-slate-heading outline-none focus:ring-1 focus:ring-primary-blue"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!parsed || isLoading}
          className="rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-40"
        >
          {tr('common.actions.save')}
        </button>
      </div>
      {value && !parsed && <p className="mt-1 text-xs text-rose-500">{tr('dispatch.handoff.format')}</p>}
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
    <section aria-label={tr('dispatch.handoff.aria')} className="rounded-xl border border-border-strong bg-surface-main p-3">
      <h2 className="text-xs font-bold text-amber-800">{tr('dispatch.handoff.title', { count: items.length })}</h2>
      <p className="mt-1 text-xs text-amber-900/80">
        {tr('dispatch.handoff.intro')}
        
      </p>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <HandoffRow key={item.orderId} item={item} />
        ))}
      </ul>
    </section>
  );
}
