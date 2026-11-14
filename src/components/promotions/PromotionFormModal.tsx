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
  { value: 'CAMPAIGN_PERIOD', label: 'Trong thời gian chương trình' },
  { value: 'PREVIOUS_MONTH', label: 'Tháng trước' },
  { value: 'LAST_N_DAYS', label: 'N ngày gần nhất' },
  { value: 'LIFETIME', label: 'Từ trước tới nay' },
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
      toast.error(error instanceof Error ? error.message : 'Không xem trước được.');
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
      toast.success(campaign ? 'Đã lưu chương trình.' : 'Đã tạo chương trình ở trạng thái nháp.');
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không lưu được chương trình.');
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
            {campaign ? 'Sửa chương trình khuyến mãi' : 'Tạo chương trình khuyến mãi'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {locked && (
            <p className="flex items-start gap-2 rounded-lg bg-white px-3 py-2 text-xs text-amber-800 dark:bg-slate-900 dark:text-amber-300 border border-slate-200 dark:border-slate-700">
              <LockSimple size={16} className="mt-0.5 shrink-0" />
              Chương trình đã phát voucher nên điều kiện và phần thưởng đã khoá. Chỉ sửa được tên, mô tả, tăng tổng số voucher / ngân sách và lùi ngày kết thúc.
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tên chương trình *">
              <input className={inputClass} value={form.name} maxLength={120} onChange={(e) => set('name', e.target.value)}
                placeholder="VD: Đủ 10 đơn tháng 10 giảm 20%" />
            </Field>
            <Field label="Kiểu phát">
              <select className={inputClass} value={form.triggerType} disabled={Boolean(campaign)}
                onChange={(e) => set('triggerType', e.target.value as PromotionForm['triggerType'])}>
                <option value="ORDER_MILESTONE">Tự động khi đạt số đơn hoàn thành</option>
                <option value="BULK_GRANT">Phát hàng loạt (admin bấm &quot;Phát ngay&quot;)</option>
              </select>
            </Field>
          </div>
          <Field label="Mô tả cho doanh nghiệp">
            <textarea className={inputClass} rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </Field>

          <Section step={1} title="Điều kiện nhận">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={milestone ? 'Số đơn hoàn thành cần đạt *' : 'Số đơn hoàn thành tối thiểu'}
                hint={milestone ? undefined : 'Để trống = mọi doanh nghiệp'}>
                <input className={inputClass} type="number" min={1} disabled={locked} value={form.requiredCompletedOrders}
                  onChange={(e) => set('requiredCompletedOrders', e.target.value)} />
              </Field>
              <Field label="Đếm đơn">
                <select className={inputClass} disabled={locked} value={form.countingWindow}
                  onChange={(e) => set('countingWindow', e.target.value as PromotionWindow)}>
                  {WINDOW_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              {form.countingWindow === 'LAST_N_DAYS' ? (
                <Field label="Số ngày gần nhất">
                  <input className={inputClass} type="number" min={1} disabled={locked} value={form.windowDays}
                    onChange={(e) => set('windowDays', e.target.value)} />
                </Field>
              ) : <div />}
            </div>
            <Field label="Cước gốc tối thiểu để một đơn được tính (đ)" hint="Chống tạo đơn rác để lấy voucher; 0 = mọi đơn">
              <input className={inputClass} type="number" min={0} step={1000} disabled={locked} value={form.minCountedBaseFee}
                onChange={(e) => set('minCountedBaseFee', e.target.value)} />
            </Field>
            {milestone && (
              <div className="flex flex-wrap items-end gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input type="checkbox" disabled={locked} checked={form.repeatable} onChange={(e) => set('repeatable', e.target.checked)} />
                  Lặp lại: mỗi lần đạt thêm số đơn trên được thêm 1 voucher
                </label>
              </div>
            )}
            {(form.repeatable || !milestone) && (
              <Field label="Số voucher tối đa mỗi doanh nghiệp">
                <input className={`${inputClass} sm:w-40`} type="number" min={1} disabled={locked} value={form.maxPerEnterprise}
                  onChange={(e) => set('maxPerEnterprise', e.target.value)} />
              </Field>
            )}
            <div>
              <span className={labelClass}>Hạng thành viên được nhận (bỏ trống = mọi hạng)</span>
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
              Chỉ doanh nghiệp mới (chưa có đơn nào trước ngày bắt đầu)
            </label>
            <Field label="Chỉ áp dụng cho các doanh nghiệp (mã doanh nghiệp, mỗi dòng một mã)" hint="Bỏ trống = mọi doanh nghiệp">
              <textarea className={`${inputClass} font-mono text-xs`} rows={2} disabled={locked} value={form.targetEnterpriseIds}
                onChange={(e) => set('targetEnterpriseIds', e.target.value)} />
            </Field>
          </Section>

          <Section step={2} title="Phần thưởng">
            <div className="flex gap-4">
              {(['FIXED', 'PERCENT'] as const).map((type) => (
                <label key={type} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input type="radio" name="discountType" disabled={locked} checked={form.discountType === type} onChange={() => set('discountType', type)} />
                  {type === 'FIXED' ? 'Giảm số tiền cố định' : 'Giảm theo % cước'}
                </label>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {form.discountType === 'FIXED' ? (
                <Field label="Số tiền giảm (đ) *">
                  <input className={inputClass} type="number" min={1000} step={1000} disabled={locked} value={form.discountAmount}
                    onChange={(e) => set('discountAmount', e.target.value)} />
                </Field>
              ) : (
                <>
                  <Field label="Phần trăm giảm (%) *">
                    <input className={inputClass} type="number" min={1} max={100} disabled={locked} value={form.discountPercent}
                      onChange={(e) => set('discountPercent', e.target.value)} />
                  </Field>
                  <Field label="Giảm tối đa (đ) *">
                    <input className={inputClass} type="number" min={1000} step={1000} disabled={locked} value={form.maxDiscountAmount}
                      onChange={(e) => set('maxDiscountAmount', e.target.value)} />
                  </Field>
                </>
              )}
              <Field label="Cước gốc tối thiểu của đơn dùng voucher (đ)">
                <input className={inputClass} type="number" min={0} step={1000} disabled={locked} value={form.minOrderBaseFee}
                  onChange={(e) => set('minOrderBaseFee', e.target.value)} />
              </Field>
            </div>
            <div>
              <span className={labelClass}>Loại dịch vụ áp dụng (bỏ trống = mọi dịch vụ)</span>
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

          <Section step={3} title="Số lượng và ngân sách">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tổng số voucher phát ra" hint="Bỏ trống = không giới hạn">
                <input className={inputClass} type="number" min={1} value={form.totalQuota} disabled={locked && !form.totalQuota}
                  onChange={(e) => set('totalQuota', e.target.value)} />
              </Field>
              <Field label="Ngân sách tối đa (đ)" hint="Tính theo mức giảm tối đa của voucher đã phát — không bao giờ vượt">
                <input className={inputClass} type="number" min={1000} step={1000} value={form.budgetAmount}
                  disabled={locked && !form.budgetAmount} onChange={(e) => set('budgetAmount', e.target.value)} />
              </Field>
            </div>
          </Section>

          <Section step={4} title="Thời gian">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Bắt đầu *">
                <input className={inputClass} type="datetime-local" disabled={locked} value={form.startsAt}
                  onChange={(e) => set('startsAt', e.target.value)} />
              </Field>
              <Field label="Kết thúc" hint="Bỏ trống = chạy tới khi admin kết thúc">
                <input className={inputClass} type="datetime-local" value={form.endsAt} disabled={locked && !form.endsAt}
                  onChange={(e) => set('endsAt', e.target.value)} />
              </Field>
              <Field label="Hạn dùng voucher (ngày kể từ lúc phát) *">
                <input className={inputClass} type="number" min={1} disabled={locked} value={form.voucherValidDays}
                  onChange={(e) => set('voucherValidDays', e.target.value)} />
              </Field>
              <Field label="Voucher hết hạn chậm nhất vào" hint="Không bắt buộc">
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
              Hiện có <strong>{preview.eligibleEnterprises}</strong> doanh nghiệp đủ điều kiện, sẽ phát{' '}
              <strong>{preview.vouchersToIssue}</strong> voucher ngay khi kích hoạt — chi phí tối đa ước tính{' '}
              <strong>{formatVnd(preview.estimatedMaxCost)}</strong>.
              {milestone && ' Doanh nghiệp đạt mốc sau đó sẽ được phát thêm.'}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          {!locked && (
            <button type="button" onClick={runPreview} disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <Eye size={16} /> {busy === 'preview' ? 'Đang tính…' : 'Xem trước'}
            </button>
          )}
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            Huỷ
          </button>
          <button type="button" onClick={save} disabled={busy !== null}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            <FloppyDisk size={16} /> {busy === 'save' ? 'Đang lưu…' : campaign ? 'Lưu' : 'Tạo bản nháp'}
          </button>
        </div>
      </div>
    </div>
  );
}
