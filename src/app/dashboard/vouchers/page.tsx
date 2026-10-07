'use client';

import { Gift, CalendarDays, ReceiptText } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from '@/i18n/LocaleProvider';
import { LoyaltyVoucherStatus, useGetLoyaltyVouchersQuery } from '@/store/api/loyaltyVoucherApi';

const statuses: LoyaltyVoucherStatus[] = ['ALL', 'AVAILABLE', 'USED', 'EXPIRED'];

export default function VouchersPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { locale, t } = useLocale();
  const raw = params.get('status')?.toUpperCase() as LoyaltyVoucherStatus;
  const status = statuses.includes(raw) ? raw : 'ALL';
  const { data = [], isLoading, isError } = useGetLoyaltyVouchersQuery({ status });
  const money = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US');
  const date = (value: string) => new Date(value).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');
  const tabKey = (value: LoyaltyVoucherStatus) => `vouchers.tabs.${value.toLowerCase()}` as Parameters<typeof t>[0];
  const statusKey = (value: string) => `vouchers.status.${value.toLowerCase()}` as Parameters<typeof t>[0];

  return <div className="flex-1 overflow-y-auto p-6 md:p-10">
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex items-center gap-3"><Gift className="text-purple-600" />
        <div><h1 className="text-2xl font-bold text-slate-900">{t('vouchers.title')}</h1>
        <p className="text-sm text-slate-500">{t('vouchers.description')}</p></div>
      </div>
      <div className="mb-6 flex flex-wrap gap-2">{statuses.map((item) => <button key={item}
        onClick={() => router.replace(`/dashboard/vouchers?status=${item}`)}
        className={`rounded-full px-4 py-2 text-sm font-semibold ${status === item ? 'bg-purple-600 text-white' : 'bg-white text-slate-600 border'}`}>
        {t(tabKey(item))}</button>)}</div>
      {isLoading && <p className="text-slate-500">{t('vouchers.loading')}</p>}
      {isError && <p role="alert" className="text-red-600">{t('vouchers.loadError')}</p>}
      {!isLoading && !isError && data.length === 0 && <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">{t('vouchers.empty')}</div>}
      <div className="grid gap-4 md:grid-cols-2">{data.map((voucher) => <article key={voucher.id} className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div><p className="font-mono font-bold text-slate-900">{voucher.code}</p>
          <p className="mt-1 text-2xl font-bold text-purple-600">−{money.format(voucher.voucherAmount)}₫</p></div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{t(statusKey(voucher.status))}</span></div>
        <dl className="mt-5 space-y-2 text-sm text-slate-600">
          <div className="flex justify-between"><dt>{t('vouchers.minimumOrder')}</dt><dd>{money.format(voucher.minimumEligibleBaseShippingFee)}₫</dd></div>
          <div className="flex justify-between gap-3"><dt className="flex gap-1"><CalendarDays size={16}/>{t('vouchers.expiresAt')}</dt><dd>{date(voucher.expiresAt)}</dd></div>
          {voucher.usedAt && <div className="flex justify-between"><dt>{t('vouchers.usedAt')}</dt><dd>{date(voucher.usedAt)}</dd></div>}
          {voucher.usedOrderCode && <div className="flex justify-between"><dt className="flex gap-1"><ReceiptText size={16}/>{t('vouchers.usedForOrder')}</dt><dd className="font-mono">{voucher.usedOrderCode}</dd></div>}
          {voucher.appliedAmount != null && <div className="flex justify-between"><dt>{t('vouchers.appliedAmount')}</dt><dd>{money.format(voucher.appliedAmount)}₫</dd></div>}
        </dl>
      </article>)}</div>
    </div>
  </div>;
}
