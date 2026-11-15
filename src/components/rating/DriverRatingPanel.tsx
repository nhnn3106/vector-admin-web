'use client';

import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Truck } from 'lucide-react';
import { StarRating } from './StarRating';
import {
  DriverRating,
  getRatableDriverIds,
  isRatableOrder,
  ratingKey,
  saveDriverRating,
} from '../../lib/membership';
import { tr } from '@/i18n/runtime';

/** Khớp tier.rating-edit-window-days bên order-service — chỉ để UI biết khi nào khoá. */
const EDIT_WINDOW_DAYS = 7;

interface DriverRatingPanelProps {
  order: any;
  /** Đánh giá đã có, khoá theo ratingKey(orderId, driverId). */
  ratings: Record<string, DriverRating>;
  driverNames?: Record<string, string>;
  onSaved: (rating: DriverRating) => void;
  compact?: boolean;
}

function windowClosed(order: any): boolean {
  const deliveredAt = order?.deliveredAt || order?.updatedAt;
  if (!deliveredAt) return false;
  return Date.now() > new Date(deliveredAt).getTime() + EDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

function DriverRatingRow({
  order,
  driverId,
  driverName,
  existing,
  onSaved,
  compact,
}: {
  order: any;
  driverId: string;
  driverName: string;
  existing?: DriverRating;
  onSaved: (rating: DriverRating) => void;
  compact?: boolean;
}) {
  const [stars, setStars] = useState(existing?.stars || 0);
  const [comment, setComment] = useState(existing?.comment || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setStars(existing?.stars || 0);
    setComment(existing?.comment || '');
  }, [existing?.stars, existing?.comment]);

  const locked = existing ? !existing.editable : windowClosed(order);
  const dirty = stars !== (existing?.stars || 0) || comment.trim() !== (existing?.comment || '').trim();

  const handleSave = async () => {
    if (stars < 1) {
      toast.error(tr('ui.rating.pickStars'));
      return;
    }
    setIsSaving(true);
    try {
      const saved = await saveDriverRating(order.id, driverId, stars, comment);
      onSaved(saved);
      toast.success(existing ? tr('ui.rating.updated') : tr('ui.rating.thanks', { name: driverName }));
    } catch (error: any) {
      toast.error(error.message || tr('ui.rating.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-border-strong/60 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-cyan-700">
            <Truck className="h-4 w-4" />
          </span>
          <span className="truncate text-sm font-semibold text-slate-heading">{driverName}</span>
        </div>
        <StarRating
          value={stars}
          onChange={locked ? undefined : setStars}
          size={compact ? 'md' : 'lg'}
        />
      </div>

      {locked ? (
        existing?.comment ? (
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-body">“{existing.comment}”</p>
        ) : !existing ? (
          <p className="mt-3 text-xs text-slate-muted">{tr('ui.rating.tooLate', { days: EDIT_WINDOW_DAYS })}</p>
        ) : null
      ) : (
        <>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value.slice(0, 500))}
            placeholder={tr('ui.rating.commentPlaceholder')}
            rows={compact ? 2 : 3}
            className="mt-3 w-full resize-none rounded-xl border border-border-strong px-3 py-2 text-sm text-slate-heading placeholder:text-slate-muted focus:border-primary-blue focus:outline-none focus:ring-2 focus:ring-primary-blue/20"
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-muted">
              {existing?.editableUntil
                ? tr('ui.rating.editableUntil', { date: new Date(existing.editableUntil).toLocaleDateString('vi-VN') })
                : tr('ui.rating.editableFor', { days: EDIT_WINDOW_DAYS })}
            </span>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || stars < 1 || !dirty}
              className="rounded-xl bg-primary-blue px-4 py-2 text-sm font-semibold text-white shadow-sm transition duration-200 hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? tr('common.state.saving') : existing ? tr('common.actions.update') : tr('ui.rating.submit')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Chấm sao từng tài xế đã giao kiện của đơn. Đơn chia nhiều xe thì mỗi tài xế
 * một dòng; tài xế chỉ có kiện bị hoàn thì không có dòng. Không hiển thị gì
 * khi đơn chưa chốt kết quả.
 */
export function DriverRatingPanel({ order, ratings, driverNames = {}, onSaved, compact }: DriverRatingPanelProps) {
  if (!isRatableOrder(order)) return null;
  const driverIds = getRatableDriverIds(order);
  if (driverIds.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {driverIds.map((driverId) => (
        <DriverRatingRow
          key={driverId}
          order={order}
          driverId={driverId}
          driverName={driverNames[driverId] || tr('ui.rating.driverFallback', { id: driverId.slice(0, 8) })}
          existing={ratings[ratingKey(order.id, driverId)]}
          onSaved={onSaved}
          compact={compact}
        />
      ))}
    </div>
  );
}
