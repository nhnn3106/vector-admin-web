'use client';

import { CalendarDays, ReceiptText, Target } from 'lucide-react';
import { PageLayout } from '../../../components/layout/PageLayout';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useGetMeQuery } from '../../../features/auth/api/authApi';
import {
  LoyaltyVoucher,
  LoyaltyVoucherStatus,
  PromotionProgress,
  useGetLoyaltyVouchersQuery,
  useGetPromotionProgressQuery,
} from '../../../store/api/loyaltyVoucherApi';

const statuses: LoyaltyVoucherStatus[] = ['ALL', 'AVAILABLE', 'USED', 'EXPIRED'];
type TabKey = 'all' | 'available' | 'used' | 'expired';
type StatusKey = 'available' | 'used' | 'expired' | 'revoked' | 'superseded';
const STATUS_KEYS: readonly string[] = ['available', 'used', 'expired', 'revoked', 'superseded'];
type ServiceKey = 'standard' | 'express';

export default function VouchersPage() {
  const t = useTranslations('vouchers');
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('status')?.toUpperCase() as LoyaltyVoucherStatus;
  const status = statuses.includes(raw) ? raw : 'ALL';
  const { data = [], isLoading, isError } = useGetLoyaltyVouchersQuery({ status });
  const { data: me } = useGetMeQuery();
  const enterpriseId: string | undefined = me?.data?.enterpriseProfile?.id;
  const { data: progress = [] } = useGetPromotionProgressQuery({ enterpriseId: enterpriseId ?? '' }, { skip: !enterpriseId });
  const money = new Intl.NumberFormat('vi-VN');
  const date = (value: string) => new Date(value).toLocaleString('vi-VN');
  const statusLabel = (value: string) => {
    const key = value.toLowerCase();
    return STATUS_KEYS.includes(key) ? t(`status.${key as StatusKey}`) : value;
  };
  const serviceLabel = (value: string) => {
    const key = value.toLowerCase();
    return key === 'standard' || key === 'express' ? t(`service.${key as ServiceKey}`) : value;
  };
  const percent = (rate: number) => Math.round(rate * 1000) / 10;

  const discount = (v: Pick<LoyaltyVoucher, 'discountType' | 'discountRate' | 'voucherAmount'>) =>
    v.discountType === 'PERCENT' && v.discountRate != null
      ? t('discountUpTo', { rate: percent(v.discountRate), amount: money.format(v.voucherAmount) })
      : t('discountFixed', { amount: money.format(v.voucherAmount) });

  const progressLine = (p: PromotionProgress) => {
    if (p.ordersToNextVoucher == null) return t('progress.done');
    if (p.quotaExhausted) return t('progress.soldOut');
    if (p.ordersToNextVoucher === 0) return t('progress.ready');
    return t('progress.remaining', { count: p.ordersToNextVoucher });
  };

  return <PageLayout variant="business" title={t('title')} description={t('description')}>

      {progress.length > 0 && <section className="mb-8" aria-labelledby="promotion-progress-title">
        <h2 id="promotion-progress-title" className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
          <Target size={18} className="text-blue-600" />{t('progress.title')}</h2>
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">{progress.map((p) => {
          // Thanh tiến độ tới voucher kế tiếp (lặp lại thì tính trong lượt hiện tại).
          const target = p.requiredOrders * (Math.min(p.vouchersReceived, p.maxVouchers - 1) + 1);
          const ratio = p.ordersToNextVoucher == null ? 1 : Math.min(1, p.completedOrders / target);
          return <article key={p.campaignId} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div><p className="font-bold text-slate-900">{p.name}</p>
                {p.description && <p className="mt-1 text-sm text-slate-600">{p.description}</p>}</div>
              <span className="shrink-0 rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white">
                {discount({ discountType: p.discountType, discountRate: p.discountType === 'PERCENT' ? p.discountValue : null,
                  voucherAmount: p.discountType === 'PERCENT' ? p.maxDiscountAmount ?? 0 : p.discountValue })}
              </span>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar"
              aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(p.completedOrders, target)}>
              <div className="h-full rounded-full bg-blue-600 transition" style={{ width: `${ratio * 100}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
              <span>{t('progress.count', { completed: p.completedOrders, required: target })}</span>
              {p.maxVouchers > 1 && <span>{t('progress.received', { received: p.vouchersReceived, max: p.maxVouchers })}</span>}
            </div>
            <p className="mt-2 text-sm font-semibold text-blue-700">{progressLine(p)}</p>
            {p.endsAt && <p className="mt-1 text-xs text-slate-500">{t('progress.endsAt', { date: date(p.endsAt) })}</p>}
          </article>;
        })}</div>
      </section>}

      <div className="mb-6 flex flex-wrap gap-2">{statuses.map((item) => <button key={item}
        onClick={() => router.replace(`/dashboard/vouchers?status=${item}`)}
        className={`rounded-full px-4 py-2 text-sm font-semibold ${status === item ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 border'}`}>
        {t(`tabs.${item.toLowerCase() as TabKey}`)}</button>)}</div>
      {isLoading && <p className="text-slate-500">{t('loading')}</p>}
      {isError && <p role="alert" className="text-red-600">{t('loadError')}</p>}
      {!isLoading && !isError && data.length === 0 && <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">{t('empty')}</div>}
      {/* Lưới tự chia cột theo bề rộng khung: 1 cột trên mobile, nhiều cột trên màn rộng. */}
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]">{data.map((voucher) => <article key={voucher.id} className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0">
          {voucher.campaignName && <p className="break-words text-xs font-semibold text-slate-500">{voucher.campaignName}</p>}
          <p className="mt-1 text-2xl font-bold text-blue-700">{discount(voucher)}</p></div>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 text-nowrap">{statusLabel(voucher.status)}</span></div>
        <dl className="mt-5 space-y-2 text-sm text-slate-600">
          <div className="flex justify-between"><dt>{t('minimumOrder')}</dt><dd>{money.format(voucher.minimumEligibleBaseShippingFee)}đ</dd></div>
          {voucher.serviceTypes && voucher.serviceTypes.length > 0 && <div className="flex justify-between"><dt>{t('services')}</dt>
            <dd>{voucher.serviceTypes.map(serviceLabel).join(', ')}</dd></div>}
          <div className="flex justify-between gap-3"><dt className="flex gap-1"><CalendarDays size={16}/>{t('expiresAt')}</dt><dd>{date(voucher.expiresAt)}</dd></div>
          {voucher.usedAt && <div className="flex justify-between"><dt>{t('usedAt')}</dt><dd>{date(voucher.usedAt)}</dd></div>}
          {voucher.usedOrderCode && <div className="flex justify-between"><dt className="flex gap-1"><ReceiptText size={16}/>{t('usedForOrder')}</dt><dd className="font-mono">{voucher.usedOrderCode}</dd></div>}
          {voucher.appliedAmount != null && <div className="flex justify-between"><dt>{t('appliedAmount')}</dt><dd>{money.format(voucher.appliedAmount)}đ</dd></div>}
        </dl>
      </article>)}</div>
  </PageLayout>;
}
