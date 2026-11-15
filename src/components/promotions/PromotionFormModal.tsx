'use client';

import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Eye, FloppyDisk, LockSimple, X } from '@phosphor-icons/react';
import {
  SERVICE_LABELS,
  TIER_LABELS,
  createPromotion,
  emptyPromotionForm,
  formatVnd,
  previewPromotionDraft,
  promotionFormFrom,
  promotionRequestFrom,
  updatePromotion,
  validatePromotionForm,
  type PromotionCampaign,
  type PromotionForm,
  type PromotionPreview,
  type PromotionWindow,
} from '../../lib/promotions';
import { tr } from '@/i18n/runtime';

interface Props {
  /** Có = sửa chương trình đã lưu; không = tạo mới. */
  campaign?: PromotionCampaign | null;
  onClose: () => void;
  onSaved: (campaign: PromotionCampaign) => void;
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-900';
const labelClass = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

function Section({ step, title, children }: { step: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs text-white">{step}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

const WINDOW_OPTIONS: { value: PromotionWindow; label: string }[] = [
  { value: 'CAMPAIGN_PERIOD', label: tr('promoForm.window.CAMPAIGN_PERIOD') },
  { value: 'PREVIOUS_MONTH', label: tr('promoForm.window.PREVIOUS_MONTH') },
  { value: 'LAST_N_DAYS', label: tr('promoForm.window.LAST_N_DAYS') },
  { value: 'LIFETIME', label: tr('promoForm.window.LIFETIME') },
];

export default function PromotionFormModal({ campaign, onClose, onSaved }: Props) {
  const [form, setForm] = useState<PromotionForm>(() => (campaign ? promotionFormFrom(campaign) : emptyPromotionForm()));
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<PromotionPreview | null>(null);
  const [busy, setBusy] = useState<'save' | 'preview' | null>(null);
  const locked = Boolean(campaign?.conditionsLocked);
  const milestone = form.triggerType === 'ORDER_MILESTONE';

  const set = <K extends keyof PromotionForm>(key: K, value: PromotionForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setPreview(null);
  };
  const toggle = (key: 'eligibleTiers' | 'serviceTypes', value: string) =>
    set(key, form[key].includes(value) ? form[key].filter((v) => v !== value) : [...form[key], value]);

  const checkedErrors = useMemo(() => validatePromotionForm(form), [form]);

  const runPreview = async () => {
    setErrors(checkedErrors);
    if (checkedErrors.length) return;
    setBusy('preview');
    try {
      setPreview(await previewPromotionDraft(promotionRequestFrom(form)));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('lib.promotions.previewFailed'));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setErrors(checkedErrors);
    if (checkedErrors.length) return;
    setBusy('save');
    try {
      const request = promotionRequestFrom(form);
      const saved = campaign ? await updatePromotion(campaign.id, request) : await createPromotion(request);
      toast.success(campaign ? tr('promoForm.saved') : tr('promoForm.createdDraft'));
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('lib.promotions.saveFailed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4" role="dialog" aria-modal="true"
      aria-labelledby="promotion-form-title">
      <div className="my-8 w-full max-w-3xl rounded-2xl bg-white shadow-xl dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 id="promotion-form-title" className="text-lg font-bold text-slate-900 dark:text-white">
            {campaign ? tr('promoForm.editTitle') : tr('promoForm.createTitle')}
          </h2>
          <button type="button" onClick={onClose} aria-label={tr('common.actions.close')} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {locked && (
            <p className="flex items-start gap-2 rounded-lg bg-white px-3 py-2 text-xs text-amber-800 dark:bg-slate-900 dark:text-amber-300 border border-slate-200 dark:border-slate-700">
              <LockSimple size={16} className="mt-0.5 shrink-0" />
              {tr('promoForm.lockedNote')}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr('promoForm.name')}>
              <input className={inputClass} value={form.name} maxLength={120} onChange={(e) => set('name', e.target.value)}
                placeholder={tr('promoForm.namePlaceholder')} />
            </Field>
            <Field label={tr('promoForm.triggerType')}>
              <select className={inputClass} value={form.triggerType} disabled={Boolean(campaign)}
                onChange={(e) => set('triggerType', e.target.value as PromotionForm['triggerType'])}>
                <option value="ORDER_MILESTONE">{tr('promoForm.milestoneOption')}</option>
                <option value="BULK_GRANT">{tr('promoForm.bulkOption')}</option>
              </select>
            </Field>
          </div>
          <Field label={tr('promoForm.description')}>
            <textarea className={inputClass} rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </Field>

          <Section step={1} title={tr('promoForm.section.conditions')}>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={milestone ? tr('promoForm.requiredOrders') : tr('promoForm.minOrders')}
                hint={milestone ? undefined : tr('promoForm.blankAllBusinesses')}>
                <input className={inputClass} type="number" min={1} disabled={locked} value={form.requiredCompletedOrders}
                  onChange={(e) => set('requiredCompletedOrders', e.target.value)} />
              </Field>
              <Field label={tr('promoForm.countingWindow')}>
                <select className={inputClass} disabled={locked} value={form.countingWindow}
                  onChange={(e) => set('countingWindow', e.target.value as PromotionWindow)}>
                  {WINDOW_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              {form.countingWindow === 'LAST_N_DAYS' ? (
                <Field label={tr('promoForm.windowDays')}>
                  <input className={inputClass} type="number" min={1} disabled={locked} value={form.windowDays}
                    onChange={(e) => set('windowDays', e.target.value)} />
                </Field>
              ) : <div />}
            </div>
            <Field label={tr('promoForm.minCountedFee')} hint={tr('promoForm.minCountedFeeHint')}>
              <input className={inputClass} type="number" min={0} step={1000} disabled={locked} value={form.minCountedBaseFee}
                onChange={(e) => set('minCountedBaseFee', e.target.value)} />
            </Field>
            {milestone && (
              <div className="flex flex-wrap items-end gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input type="checkbox" disabled={locked} checked={form.repeatable} onChange={(e) => set('repeatable', e.target.checked)} />
                  {tr('promoForm.repeatable')}
                </label>
              </div>
            )}
            {(form.repeatable || !milestone) && (
              <Field label={tr('promoForm.perEnterprise')}>
                <input className={`${inputClass} sm:w-40`} type="number" min={1} disabled={locked} value={form.maxPerEnterprise}
                  onChange={(e) => set('maxPerEnterprise', e.target.value)} />
              </Field>
            )}
            <div>
              <span className={labelClass}>{tr('promoForm.tiers')}</span>
              <div className="flex flex-wrap gap-3">
                {Object.entries(TIER_LABELS).map(([value, label]) => (
                  <label key={value} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300">
                    <input type="checkbox" disabled={locked} checked={form.eligibleTiers.includes(value)} onChange={() => toggle('eligibleTiers', value)} />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input type="checkbox" disabled={locked} checked={form.newEnterpriseOnly} onChange={(e) => set('newEnterpriseOnly', e.target.checked)} />
              {tr('promoForm.newOnly')}
            </label>
            <Field label={tr('promoForm.targetIds')} hint={tr('promoForm.blankAllBusinesses2')}>
              <textarea className={`${inputClass} font-mono text-xs`} rows={2} disabled={locked} value={form.targetEnterpriseIds}
                onChange={(e) => set('targetEnterpriseIds', e.target.value)} />
            </Field>
          </Section>

          <Section step={2} title={tr('promoForm.section.reward')}>
            <div className="flex gap-4">
              {(['FIXED', 'PERCENT'] as const).map((type) => (
                <label key={type} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input type="radio" name="discountType" disabled={locked} checked={form.discountType === type} onChange={() => set('discountType', type)} />
                  {type === 'FIXED' ? tr('promoForm.fixed') : tr('promoForm.percent')}
                </label>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {form.discountType === 'FIXED' ? (
                <Field label={tr('promoForm.amount')}>
                  <input className={inputClass} type="number" min={1000} step={1000} disabled={locked} value={form.discountAmount}
                    onChange={(e) => set('discountAmount', e.target.value)} />
                </Field>
              ) : (
                <>
                  <Field label={tr('promoForm.percentValue')}>
                    <input className={inputClass} type="number" min={1} max={100} disabled={locked} value={form.discountPercent}
                      onChange={(e) => set('discountPercent', e.target.value)} />
                  </Field>
                  <Field label={tr('promoForm.cap')}>
                    <input className={inputClass} type="number" min={1000} step={1000} disabled={locked} value={form.maxDiscountAmount}
                      onChange={(e) => set('maxDiscountAmount', e.target.value)} />
                  </Field>
                </>
              )}
              <Field label={tr('promoForm.minOrderFee')}>
                <input className={inputClass} type="number" min={0} step={1000} disabled={locked} value={form.minOrderBaseFee}
                  onChange={(e) => set('minOrderBaseFee', e.target.value)} />
              </Field>
            </div>
            <div>
              <span className={labelClass}>{tr('promoForm.serviceTypes')}</span>
              <div className="flex gap-3">
                {Object.entries(SERVICE_LABELS).map(([value, label]) => (
                  <label key={value} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300">
                    <input type="checkbox" disabled={locked} checked={form.serviceTypes.includes(value)} onChange={() => toggle('serviceTypes', value)} />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </Section>

          <Section step={3} title={tr('promoForm.section.quota')}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tr('promoForm.quota')} hint={tr('promoForm.blankUnlimited')}>
                <input className={inputClass} type="number" min={1} value={form.totalQuota} disabled={locked && !form.totalQuota}
                  onChange={(e) => set('totalQuota', e.target.value)} />
              </Field>
              <Field label={tr('promoForm.budget')} hint={tr('promoForm.budgetHint')}>
                <input className={inputClass} type="number" min={1000} step={1000} value={form.budgetAmount}
                  disabled={locked && !form.budgetAmount} onChange={(e) => set('budgetAmount', e.target.value)} />
              </Field>
            </div>
          </Section>

          <Section step={4} title={tr('promoForm.section.time')}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tr('promoForm.startsAt')}>
                <input className={inputClass} type="datetime-local" disabled={locked} value={form.startsAt}
                  onChange={(e) => set('startsAt', e.target.value)} />
              </Field>
              <Field label={tr('promoForm.endsAt')} hint={tr('promoForm.endsHint')}>
                <input className={inputClass} type="datetime-local" value={form.endsAt} disabled={locked && !form.endsAt}
                  onChange={(e) => set('endsAt', e.target.value)} />
              </Field>
              <Field label={tr('promoForm.validDays')}>
                <input className={inputClass} type="number" min={1} disabled={locked} value={form.voucherValidDays}
                  onChange={(e) => set('voucherValidDays', e.target.value)} />
              </Field>
              <Field label={tr('promoForm.expiresBy')} hint={tr('promoForm.optional')}>
                <input className={inputClass} type="datetime-local" disabled={locked} value={form.voucherExpiresAt}
                  onChange={(e) => set('voucherExpiresAt', e.target.value)} />
              </Field>
            </div>
          </Section>

          {errors.length > 0 && (
            <ul role="alert" className="list-disc space-y-1 rounded-lg bg-white py-2 pl-8 pr-3 text-xs text-red-700 dark:bg-slate-900 dark:text-red-300 border border-slate-200 dark:border-slate-700">
              {errors.map((error) => <li key={error}>{error}</li>)}
            </ul>
          )}

          {preview && (
            <div className="rounded-lg bg-white px-4 py-3 text-sm text-blue-900 dark:bg-slate-900 dark:text-blue-200 border border-slate-200 dark:border-slate-700" aria-live="polite">
              {tr.rich('promoForm.previewSummary', { eligible: preview.eligibleEnterprises, vouchers: preview.vouchersToIssue, cost: formatVnd(preview.estimatedMaxCost), b: (chunks) => <strong>{chunks}</strong> })}
              
              
              {milestone && tr('promoForm.previewMilestone')}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          {!locked && (
            <button type="button" onClick={runPreview} disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <Eye size={16} /> {busy === 'preview' ? tr('promoForm.calculating') : tr('promoForm.preview')}
            </button>
          )}
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            {tr('common.actions.cancel')}
          </button>
          <button type="button" onClick={save} disabled={busy !== null}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            <FloppyDisk size={16} /> {busy === 'save' ? tr('common.state.savingEllipsis') : campaign ? tr('common.actions.save') : tr('promoForm.createDraft')}
          </button>
        </div>
      </div>
    </div>
  );
}
