'use client';

import { Gift, CalendarDays, ReceiptText, Target } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from '../../../i18n/LocaleProvider';
import { useGetMeQuery } from '../../../features/auth/api/authApi';
import {
  LoyaltyVoucher,
  LoyaltyVoucherStatus,
  PromotionProgress,
  useGetLoyaltyVouchersQuery,
  useGetPromotionProgressQuery,
} from '../../../store/api/loyaltyVoucherApi';

const statuses: LoyaltyVoucherStatus[] = ['ALL', 'AVAILABLE', 'USED', 'EXPIRED'];

export default function VouchersPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { locale, t } = useLocale();
  const raw = params.get('status')?.toUpperCase() as LoyaltyVoucherStatus;
  const status = statuses.includes(raw) ? raw : 'ALL';
  const { data = [], isLoading, isError } = useGetLoyaltyVouchersQuery({ status });
  const { data: me } = useGetMeQuery();
  const enterpriseId: string | undefined = me?.data?.enterpriseProfile?.id;
  const { data: progress = [] } = useGetPromotionProgressQuery({ enterpriseId: enterpriseId ?? '' }, { skip: !enterpriseId });
  const money = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US');
  const date = (value: string) => new Date(value).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');
  const tabKey = (value: LoyaltyVoucherStatus) => `vouchers.tabs.${value.toLowerCase()}` as Parameters<typeof t>[0];
  const statusKey = (value: string) => `vouchers.status.${value.toLowerCase()}` as Parameters<typeof t>[0];
  const serviceKey = (value: string) => `vouchers.service.${value.toLowerCase()}` as Parameters<typeof t>[0];
  const percent = (rate: number) => Math.round(rate * 1000) / 10;

  const discount = (v: Pick<LoyaltyVoucher, 'discountType' | 'discountRate' | 'voucherAmount'>) =>
    v.discountType === 'PERCENT' && v.discountRate != null
      ? t('vouchers.discountUpTo', { rate: percent(v.discountRate), amount: money.format(v.voucherAmount) })
      : `−${money.format(v.voucherAmount)}₫`;

  const progressLine = (p: PromotionProgress) => {
    if (p.ordersToNextVoucher == null) return t('vouchers.progress.done');
    if (p.quotaExhausted) return t('vouchers.progress.soldOut');
    if (p.ordersToNextVoucher === 0) return t('vouchers.progress.ready');
    return t('vouchers.progress.remaining', { count: p.ordersToNextVoucher });
  };

  return <div className="flex-1 overflow-y-auto p-6 md:p-10">
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex items-center gap-3"><Gift className="text-purple-600" />
        <div><h1 className="text-2xl font-bold text-slate-900">{t('vouchers.title')}</h1>
        <p className="text-sm text-slate-500">{t('vouchers.description')}</p></div>
      </div>

      {progress.length > 0 && <section className="mb-8" aria-labelledby="promotion-progress-title">
        <h2 id="promotion-progress-title" className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
          <Target size={18} className="text-purple-600" />{t('vouchers.progress.title')}</h2>
        <div className="grid gap-4 md:grid-cols-2">{progress.map((p) => {
          // Thanh tiến độ tới voucher kế tiếp (lặp lại thì tính trong lượt hiện tại).
          const target = p.requiredOrders * (Math.min(p.vouchersReceived, p.maxVouchers - 1) + 1);
          const ratio = p.ordersToNextVoucher == null ? 1 : Math.min(1, p.completedOrders / target);
          return <article key={p.campaignId} className="rounded-2xl border border-purple-100 bg-purple-50/40 p-5">
            <div className="flex items-start justify-between gap-3">
              <div><p className="font-bold text-slate-900">{p.name}</p>
                {p.description && <p className="mt-1 text-sm text-slate-600">{p.description}</p>}</div>
              <span className="shrink-0 rounded-full bg-purple-600 px-3 py-1 text-xs font-bold text-white">
                {discount({ discountType: p.discountType, discountRate: p.discountType === 'PERCENT' ? p.discountValue : null,
                  voucherAmount: p.discountType === 'PERCENT' ? p.maxDiscountAmount ?? 0 : p.discountValue })}
              </span>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-purple-100" role="progressbar"
              aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(p.completedOrders, target)}>
              <div className="h-full rounded-full bg-purple-600 transition-all" style={{ width: `${ratio * 100}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
              <span>{t('vouchers.progress.count', { completed: p.completedOrders, required: target })}</span>
              {p.maxVouchers > 1 && <span>{t('vouchers.progress.received', { received: p.vouchersReceived, max: p.maxVouchers })}</span>}
            </div>
            <p className="mt-2 text-sm font-semibold text-purple-700">{progressLine(p)}</p>
            {p.endsAt && <p className="mt-1 text-xs text-slate-500">{t('vouchers.progress.endsAt', { date: date(p.endsAt) })}</p>}
          </article>;
        })}</div>
      </section>}

      <div className="mb-6 flex flex-wrap gap-2">{statuses.map((item) => <button key={item}
        onClick={() => router.replace(`/dashboard/vouchers?status=${item}`)}
        className={`rounded-full px-4 py-2 text-sm font-semibold ${status === item ? 'bg-purple-600 text-white' : 'bg-white text-slate-600 border'}`}>
        {t(tabKey(item))}</button>)}</div>
      {isLoading && <p className="text-slate-500">{t('vouchers.loading')}</p>}
      {isError && <p role="alert" className="text-red-600">{t('vouchers.loadError')}</p>}
      {!isLoading && !isError && data.length === 0 && <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">{t('vouchers.empty')}</div>}
      <div className="grid gap-4 md:grid-cols-2">{data.map((voucher) => <article key={voucher.id} className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div>
          {voucher.campaignName && <p className="text-xs font-semibold uppercase tracking-wide text-purple-600">{voucher.campaignName}</p>}
          <p className="font-mono font-bold text-slate-900">{voucher.code}</p>
          <p className="mt-1 text-2xl font-bold text-purple-600">{discount(voucher)}</p></div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{t(statusKey(voucher.status))}</span></div>
        <dl className="mt-5 space-y-2 text-sm text-slate-600">
          <div className="flex justify-between"><dt>{t('vouchers.minimumOrder')}</dt><dd>{money.format(voucher.minimumEligibleBaseShippingFee)}₫</dd></div>
          {voucher.serviceTypes && voucher.serviceTypes.length > 0 && <div className="flex justify-between"><dt>{t('vouchers.services')}</dt>
            <dd>{voucher.serviceTypes.map((s) => t(serviceKey(s))).join(', ')}</dd></div>}
          <div className="flex justify-between gap-3"><dt className="flex gap-1"><CalendarDays size={16}/>{t('vouchers.expiresAt')}</dt><dd>{date(voucher.expiresAt)}</dd></div>
          {voucher.usedAt && <div className="flex justify-between"><dt>{t('vouchers.usedAt')}</dt><dd>{date(voucher.usedAt)}</dd></div>}
          {voucher.usedOrderCode && <div className="flex justify-between"><dt className="flex gap-1"><ReceiptText size={16}/>{t('vouchers.usedForOrder')}</dt><dd className="font-mono">{voucher.usedOrderCode}</dd></div>}
          {voucher.appliedAmount != null && <div className="flex justify-between"><dt>{t('vouchers.appliedAmount')}</dt><dd>{money.format(voucher.appliedAmount)}₫</dd></div>}
        </dl>
      </article>)}</div>
    </div>
  </div>;
}
