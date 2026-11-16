'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { FloppyDisk, Plus, Trash, X } from '@phosphor-icons/react';
import {
  monthlyFormFrom,
  monthlyRequestFrom,
  updatePromotion,
  validateMonthlyForm,
  type MonthlyLoyaltyForm,
  type PromotionCampaign,
} from '../../lib/promotions';
import { tr } from '@/i18n/runtime';

interface Props {
  campaign: PromotionCampaign;
  onClose: () => void;
  onSaved: (campaign: PromotionCampaign) => void;
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white';
const labelClass = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';

/** Sửa chương trình tri ân hằng tháng — áp dụng từ lần phát kế tiếp (ngày 1 tháng sau). */
export default function MonthlyLoyaltyFormModal({ campaign, onClose, onSaved }: Props) {
  const [form, setForm] = useState<MonthlyLoyaltyForm>(() => monthlyFormFrom(campaign));
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const setMilestone = (index: number, key: 'orders' | 'percent', value: string) =>
    setForm((f) => ({ ...f, milestones: f.milestones.map((m, i) => (i === index ? { ...m, [key]: value } : m)) }));

  const save = async () => {
    const found = validateMonthlyForm(form);
    setErrors(found);
    if (found.length) return;
    setSaving(true);
    try {
      const saved = await updatePromotion(campaign.id, monthlyRequestFrom(form));
      toast.success(tr('promoForm.monthly.saved'));
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('lib.promotions.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4" role="dialog" aria-modal="true"
      aria-labelledby="monthly-form-title">
      <div className="my-8 w-full max-w-xl rounded-2xl bg-white shadow-xl dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 id="monthly-form-title" className="text-lg font-bold text-slate-900 dark:text-white">{tr('promoForm.monthly.title')}</h2>
          <button type="button" onClick={onClose} aria-label={tr('common.actions.close')} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X size={20} />
          </button>
        </div>
        <div className="space-y-4 px-6 py-5">
          <p className="text-xs text-slate-500">
            {tr('promoForm.monthly.intro')}
          </p>
          <label className="block"><span className={labelClass}>{tr('promoForm.monthly.name')}</span>
            <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <div>
            <span className={labelClass}>{tr('promoForm.monthly.milestones')}</span>
            <div className="space-y-2">
              {form.milestones.map((m, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input className={inputClass} type="number" min={1} aria-label={tr('promoForm.monthly.orders')} value={m.orders}
                    onChange={(e) => setMilestone(index, 'orders', e.target.value)} />
                  <span className="shrink-0 text-sm text-slate-500">{tr('promoForm.monthly.ordersArrow')}</span>
                  <input className={inputClass} type="number" min={1} max={100} aria-label={tr('promoForm.monthly.percent')} value={m.percent}
                    onChange={(e) => setMilestone(index, 'percent', e.target.value)} />
                  <span className="shrink-0 text-sm text-slate-500">%</span>
                  <button type="button" aria-label={tr('promoForm.monthly.removeMilestone')} disabled={form.milestones.length === 1}
                    onClick={() => setForm({ ...form, milestones: form.milestones.filter((_, i) => i !== index) })}
                    className="rounded-lg p-2 text-red-700 hover:bg-slate-50 disabled:opacity-40 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-red-400">
                    <Trash size={16} />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setForm({ ...form, milestones: [...form.milestones, { orders: '', percent: '' }] })}
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
              <Plus size={14} /> {tr('promoForm.monthly.addMilestone')}
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block"><span className={labelClass}>{tr('promoForm.monthly.cap')}</span>
              <input className={inputClass} type="number" min={1000} step={1000} value={form.maxDiscountAmount}
                onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })} />
            </label>
            <label className="block"><span className={labelClass}>{tr('promoForm.monthly.validDays')}</span>
              <input className={inputClass} type="number" min={1} value={form.voucherValidDays}
                onChange={(e) => setForm({ ...form, voucherValidDays: e.target.value })} />
            </label>
            <label className="block"><span className={labelClass}>{tr('promoForm.monthly.minRatio')}</span>
              <input className={inputClass} type="number" min={1} max={100} value={form.minRedemptionPercent}
                onChange={(e) => setForm({ ...form, minRedemptionPercent: e.target.value })} />
            </label>
          </div>
          {errors.length > 0 && (
            <ul role="alert" className="list-disc space-y-1 rounded-lg bg-white py-2 pl-8 pr-3 text-xs text-red-700 dark:bg-slate-900 dark:text-red-300 border border-slate-200 dark:border-slate-700">
              {errors.map((error) => <li key={error}>{error}</li>)}
            </ul>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            {tr('common.actions.cancel')}
          </button>
          <button type="button" onClick={save} disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            <FloppyDisk size={16} /> {saving ? tr('common.state.savingEllipsis') : tr('common.actions.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
