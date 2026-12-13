'use client';

import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { tr } from '@/i18n/runtime';
import { formatVnd } from '../../lib/money';
import { createClaim, parseEvidenceLines, type ParcelClaim } from '../../lib/parcelClaims';

interface ReportMissingDialogProps {
  order: any;
  onClose: () => void;
  onCreated: (claim: ParcelClaim) => void;
}

/** Kiện báo thiếu được: đã giao, hoặc tài xế khai shop không giao (phản đối lấy thiếu). */
export function claimableUnits(order: any): any[] {
  const units: any[] = Array.isArray(order?.shipmentUnits) ? order.shipmentUnits : [];
  return units.filter(
    (unit) => unit.status === 'DELIVERED' || (unit.status === 'CANCELED' && unit.missingReason === 'NOT_HANDED_OVER'),
  );
}

export function ReportMissingDialog({ order, onClose, onCreated }: ReportMissingDialogProps) {
  const units = useMemo(() => claimableUnits(order), [order]);
  const itemsById = useMemo(() => {
    const map = new Map<string, any>();
    (order?.items ?? []).forEach((item: any) => map.set(item.id, item));
    return map;
  }, [order]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Một hồ sơ chỉ gồm một loại: kiện đã giao HOẶC kiện bị khai không giao.
  const selectedKind = units.find((unit) => selected.has(unit.id))?.status;

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const submit = async () => {
    if (selected.size === 0) {
      toast.error(tr('claims.selectAtLeastOne'));
      return;
    }
    setSubmitting(true);
    try {
      const claim = await createClaim(order.id, [...selected], description.trim(), parseEvidenceLines(evidence));
      toast.success(tr('claims.submitted', { code: claim.claimCode }));
      onCreated(claim);
      onClose();
    } catch (error: any) {
      toast.error(error.message || tr('claims.failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-scrim px-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={() => !submitting && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl border border-white/70 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className="text-lg font-bold tracking-tight text-slate-900">
          {tr('claims.reportTitle')} · {order.orderCode}
        </h2>
        <p className="mt-1 text-sm text-slate-600">{tr('claims.reportHint')}</p>

        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {units.map((unit) => {
            const item = itemsById.get(unit.orderItemId);
            const disputed = unit.status === 'CANCELED';
            const disabled = !!selectedKind && selectedKind !== unit.status;
            return (
              <label
                key={unit.id}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                  selected.has(unit.id) ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                } ${disabled ? 'cursor-not-allowed opacity-40' : ''}`}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-red-600"
                  checked={selected.has(unit.id)}
                  disabled={disabled}
                  onChange={() => toggle(unit.id)}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">{unit.unitCode}</p>
                  <p className="truncate text-xs text-slate-500">
                    {item?.itemName}
                    {item?.goodsPaid ? ` · ${tr('claims.goodsPaid')}` : ''}
                  </p>
                </div>
                {item?.declaredValue != null && (
                  <span className="text-sm font-semibold text-slate-700">{formatVnd(Number(item.declaredValue))}</span>
                )}
                {disputed && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                    {tr('claims.notHandedOver')}
                  </span>
                )}
              </label>
            );
          })}
        </div>
        {units.some((unit) => unit.status === 'CANCELED') && (
          <p className="mt-2 text-xs text-amber-700">{tr('claims.pickupDisputeHint')}</p>
        )}

        <label className="mt-4 block text-sm font-semibold text-slate-700">{tr('claims.describe')}</label>
        <textarea
          className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-400"
          rows={3}
          value={description}
          placeholder={tr('claims.describePlaceholder')}
          onChange={(event) => setDescription(event.target.value)}
        />
        <label className="mt-3 block text-sm font-semibold text-slate-700">{tr('claims.evidence')}</label>
        <textarea
          className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-mono text-xs outline-none focus:border-blue-400"
          rows={2}
          value={evidence}
          onChange={(event) => setEvidence(event.target.value)}
        />

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
          >
            {tr('claims.cancel')}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={submitting || selected.size === 0}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {tr('claims.submit')} ({selected.size})
          </button>
        </div>
      </section>
    </div>
  );
}
