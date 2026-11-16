'use client';

import React, { useEffect, useState } from 'react';
import { LocationInput } from '../ui/LocationInput';
import { MapAddressPicker } from '../ui/MapAddressPicker';
import { tr } from '@/i18n/runtime';

interface LocationEditorModalProps {
  /** "Vị trí điểm giao" / "Vị trí điểm lấy". */
  kicker: string;
  title: string;
  /** Địa chỉ người dùng ghi (trong chat/file) — vẫn là địa chỉ tài xế đọc. */
  referenceAddress: string;
  initial: { lng: number; lat: number; matchedAddress?: string } | null;
  proximity?: [number, number];
  onClose: () => void;
  onSave: (location: { lng: number; lat: number; matchedAddress: string }) => void;
}

/**
 * Chọn lại vị trí trên bản đồ cho đơn nháp của trợ lý AI: tìm theo chữ
 * (LocationInput) hoặc chấm trực tiếp (MapAddressPicker) — giống cửa sổ chọn
 * vị trí của chức năng tạo đơn hàng loạt cũ.
 */
export function LocationEditorModal({
  kicker,
  title,
  referenceAddress,
  initial,
  proximity,
  onClose,
  onSave,
}: LocationEditorModalProps) {
  const [picked, setPicked] = useState<{ center: [number, number]; place_name: string } | null>(
    initial ? { center: [initial.lng, initial.lat], place_name: initial.matchedAddress ?? '' } : null,
  );
  const [forcedQuery, setForcedQuery] = useState<string | undefined>(undefined);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="assistant-location-editor-title"
        className="w-full max-w-xl rounded-2xl border border-white/70 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="text-xs font-semibold text-primary-blue">{kicker}</p>
        <h2 id="assistant-location-editor-title" className="mt-2 text-lg font-bold tracking-tight text-slate-heading">
          {title}
        </h2>
        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-body">
          <span className="font-medium text-slate-heading">{tr('assistant.location.recorded')}</span> {referenceAddress || '—'}
        </p>
        <p className="mt-1 text-xs text-slate-muted">
          {tr('assistant.location.note')}
        </p>

        <div className="mt-4 rounded-lg border border-border-strong/60 bg-white px-4 py-3">
          <LocationInput
            id="assistant-location-input"
            dotBgClass="bg-orange-100"
            dotColorClass="bg-orange-500"
            hoverTextClass="group-hover:text-orange-500"
            placeholder={tr('assistant.location.search')}
            initialValue={referenceAddress}
            externalValue={forcedQuery}
            proximity={proximity ?? null}
            onSelectLocation={(location) => {
              if (location?.center) {
                setPicked({ center: location.center, place_name: location.place_name });
              }
            }}
          />
        </div>
        <div className="mt-3">
          <MapAddressPicker
            center={picked?.center ?? null}
            height={260}
            onPick={(result) => {
              setPicked(result);
              setForcedQuery(result.place_name);
            }}
          />
        </div>
        {picked && (
          <p className="mt-2 text-xs text-slate-body">
            {tr('assistant.location.picked')} <span className="font-medium text-slate-heading">{picked.place_name || tr('assistant.location.mapPoint')}</span>{' '}
            <span className="tabular-nums text-slate-muted">
              ({picked.center[1].toFixed(5)}, {picked.center[0].toFixed(5)})
            </span>
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border-strong px-4 py-2 text-sm font-medium text-slate-heading hover:bg-slate-50"
          >
            {tr('common.actions.cancel')}
          </button>
          <button
            type="button"
            disabled={!picked}
            onClick={() =>
              picked && onSave({ lng: picked.center[0], lat: picked.center[1], matchedAddress: picked.place_name })
            }
            className="rounded-xl bg-primary-blue px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            {tr('assistant.location.use')}
          </button>
        </div>
      </section>
    </div>
  );
}
