'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, Loader2, TriangleAlert } from 'lucide-react';
import { PageLayout } from '../../../components/layout/PageLayout';
import { authFetch } from '../../../lib/authFetch';
import { EnterpriseTier, fetchMyEnterpriseTier, formatPercent } from '../../../lib/membership';
import { PRICING_SECTION_IDS } from '../../../components/notifications/notificationText';

/*
 * Bảng giá cước cho doanh nghiệp: giá đang áp dụng + thay đổi sắp áp dụng (đã
 * báo trước ít nhất 30 ngày). Đọc GET /api/v1/pricing/public của ai-routing-service.
 */

type PeakWindow = { startHour: number; endHour: number };
type PricingTable = {
  baseFare: number;
  ratePerKm: number;
  expressMultiplier: number;
  peakHourMultiplier: number;
  peakWindows: PeakWindow[];
  demandTiers: { minDemandRatio: number; surcharge: number }[];
  maxSurgeMultiplier: number;
  rainTiers: { minMmPerHour: number; surcharge: number }[];
};
type Change = { field: keyof PricingTable; label: string; before: unknown; after: unknown };
type PublicPricing = {
  current: PricingTable;
  upcoming: {
    effectiveAt: string;
    reason: string | null;
    changes: Change[];
    after: PricingTable;
    announcedAt: string;
  } | null;
  samples: { label: string; current: number; upcoming: number | null }[];
  noticeDays: number;
};

type Tier = 'DONG' | 'BAC' | 'VANG' | 'KIM_CUONG';
const TIERS: { key: Tier; label: string }[] = [
  { key: 'DONG', label: 'Đồng' },
  { key: 'BAC', label: 'Bạc' },
  { key: 'VANG', label: 'Vàng' },
  { key: 'KIM_CUONG', label: 'Kim cương' },
];
type FeePolicy = {
  enterpriseDiscountRates: Record<Tier, number>;
  driverPlatformFeeRates: Record<Tier, number>;
  returnFeeRate: number;
};
type FeePolicyView = {
  current: FeePolicy;
  upcoming: { effectiveAt: string; reason: string | null; after: FeePolicy } | null;
};

const ROWS: { field: keyof PricingTable; label: string }[] = [
  { field: 'baseFare', label: 'Cước mở cửa' },
  { field: 'ratePerKm', label: 'Đơn giá mỗi km' },
  { field: 'expressMultiplier', label: 'Hệ số EXPRESS' },
  { field: 'peakHourMultiplier', label: 'Hệ số giờ cao điểm' },
  { field: 'peakWindows', label: 'Khung giờ cao điểm' },
  { field: 'rainTiers', label: 'Phụ phí mưa' },
  { field: 'demandTiers', label: 'Phụ phí cung – cầu' },
  { field: 'maxSurgeMultiplier', label: 'Trần hệ số phụ phí' },
];

const vnd = (amount: number) => `${Math.round(amount).toLocaleString('vi-VN')}đ`;
const decimal = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const percent = (rate: number) => `${decimal(rate * 100)}%`;
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

function formatValue(field: keyof PricingTable, value: unknown): string {
  if (value === null || value === undefined) return '—';
  switch (field) {
    case 'baseFare':
      return vnd(Number(value));
    case 'ratePerKm':
      return `${vnd(Number(value))}/km`;
    case 'expressMultiplier':
    case 'peakHourMultiplier':
    case 'maxSurgeMultiplier':
      return `×${decimal(Number(value))}`;
    case 'peakWindows': {
      const windows = value as PeakWindow[];
      return windows.length ? windows.map((w) => `${w.startHour}:00–${w.endHour}:59`).join(', ') : 'Không có';
    }
    case 'rainTiers': {
      const tiers = value as PricingTable['rainTiers'];
      return tiers.length ? tiers.map((t) => `≥${decimal(t.minMmPerHour)} mm/h: +${percent(t.surcharge)}`).join(' · ') : 'Không áp dụng';
    }
    case 'demandTiers': {
      const tiers = value as PricingTable['demandTiers'];
      return tiers.length ? tiers.map((t) => `cầu/cung ≥${decimal(t.minDemandRatio)}: +${percent(t.surcharge)}`).join(' · ') : 'Không áp dụng';
    }
    default:
      return String(value);
  }
}

/** Giảm cước theo hạng, làm tròn 100đ — giống order-service (TierPolicy.discountAmount). */
const afterDiscount = (amount: number, rate: number) => amount - Math.round((amount * rate) / 100) * 100;

const SECTION_IDS: string[] = Object.values(PRICING_SECTION_IDS);
/** Mục đang được tô sáng: viền nổi trong vài giây sau khi mở từ thông báo. */
const highlightClass = (active: boolean) =>
  `scroll-mt-6 rounded-2xl transition-shadow duration-500 ${active ? 'ring-4 ring-amber-300 ring-offset-2' : ''}`;

export default function BusinessPricingPage() {
  const [pricing, setPricing] = useState<PublicPricing | null>(null);
  const [tier, setTier] = useState<EnterpriseTier | null>(null);
  const [fees, setFees] = useState<FeePolicyView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await authFetch('/api/v1/pricing/public');
        if (!response.ok) throw new Error(`Máy chủ trả lỗi ${response.status}.`);
        const body = await response.json();
        if (!cancelled) setPricing(body.data as PublicPricing);
      } catch (failure) {
        if (!cancelled) setError(failure instanceof Error ? failure.message : 'Không tải được bảng giá.');
      }
      try {
        const response = await authFetch('/api/v1/tiers/fee-policy');
        if (response.ok && !cancelled) setFees((await response.json()).data as FeePolicyView);
      } catch {
        // Không có thì chỉ ẩn phần ưu đãi theo hạng.
      }
      try {
        const myTier = await fetchMyEnterpriseTier();
        if (!cancelled) setTier(myTier);
      } catch {
        // Chưa xét hạng: hiện giá gốc.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Mở từ thông báo đổi giá (/dashboard/pricing#bang-gia | #uu-dai-hang): dữ liệu tải
  // sau khi trình duyệt đã xử lý #, nên tự cuộn tới mục khi mục đó đã hiện ra.
  const pricingLoaded = pricing !== null;
  const feesLoaded = fees !== null;
  useEffect(() => {
    if (!pricingLoaded) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const focusSection = () => {
      const id = window.location.hash.slice(1);
      const element = SECTION_IDS.includes(id) ? document.getElementById(id) : null;
      if (!element) return;
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setHighlighted(id);
      clearTimeout(timer);
      timer = setTimeout(() => setHighlighted(null), 3000);
    };
    focusSection();
    window.addEventListener('hashchange', focusSection);
    return () => {
      window.removeEventListener('hashchange', focusSection);
      clearTimeout(timer);
    };
  }, [pricingLoaded, feesLoaded]);

  const discountRate = tier?.discountRate ?? 0;
  const changedFields = new Set(pricing?.upcoming?.changes.map((change) => change.field) ?? []);

  return (
    <PageLayout
      variant="business"
      title="Bảng giá cước"
      description={`Giá đang áp dụng và các thay đổi sắp tới. Mọi thay đổi được báo trước ít nhất ${pricing?.noticeDays ?? 30} ngày.`}
      contentClassName="space-y-6"
    >

        {error && (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <TriangleAlert size={18} /> {error}
          </div>
        )}
        {!pricing && !error && (
          <div className="flex items-center gap-2 p-10 text-slate-500">
            <Loader2 className="animate-spin" size={18} /> Đang tải bảng giá…
          </div>
        )}

        <div id={PRICING_SECTION_IDS.PRICING} className={`space-y-6 ${highlightClass(highlighted === PRICING_SECTION_IDS.PRICING)}`}>
        {pricing?.upcoming && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900 space-y-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <CalendarClock size={20} /> Bảng giá mới áp dụng từ 00:00 ngày {day(pricing.upcoming.effectiveAt)}
            </h2>
            {pricing.upcoming.reason && <p>Lý do: {pricing.upcoming.reason}</p>}
            <p className="text-xs opacity-80">
              Đơn tạo trước thời điểm này giữ nguyên giá cũ. Thông báo lúc {new Date(pricing.upcoming.announcedAt).toLocaleString('vi-VN')}.
            </p>
          </section>
        )}

        {pricing && (
          <>
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Khoản</th>
                    <th className="px-5 py-3">Đang áp dụng</th>
                    {pricing.upcoming && <th className="px-5 py-3">Từ {day(pricing.upcoming.effectiveAt)}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ROWS.map((row) => {
                    const changed = changedFields.has(row.field);
                    return (
                      <tr key={row.field} className={changed ? 'bg-amber-50/60' : ''}>
                        <td className="px-5 py-3 font-medium text-slate-700">{row.label}</td>
                        <td className="px-5 py-3 text-slate-600">{formatValue(row.field, pricing.current[row.field])}</td>
                        {pricing.upcoming && (
                          <td className={`px-5 py-3 ${changed ? 'font-bold text-amber-900' : 'text-slate-400'}`}>
                            {changed ? formatValue(row.field, pricing.upcoming.after[row.field]) : 'Không đổi'}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="font-bold text-slate-800">
                Ví dụ phí ship
                {tier && discountRate > 0
                  ? ` (hạng ${tier.tierLabel} của bạn, đã giảm ${formatPercent(discountRate)} cước)`
                  : tier
                    ? ` (hạng ${tier.tierLabel})`
                    : ''}
              </h2>
              <div className="divide-y divide-slate-100 text-sm">
                {pricing.samples.map((sample) => (
                  <div key={sample.label} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="text-slate-600">{sample.label}</span>
                    <span className="font-mono">
                      {vnd(afterDiscount(sample.current, discountRate))}
                      {sample.upcoming !== null && sample.upcoming !== sample.current && (
                        <>
                          {' '}
                          → <b>{vnd(afterDiscount(sample.upcoming, discountRate))}</b>
                        </>
                      )}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-400">
                Phí ship = làm tròn 1.000đ của (cước mở cửa + đơn giá km × km) × hệ số dịch vụ × hệ số phụ phí. Giá thực tế
                còn tuỳ quãng đường, giờ cao điểm, thời tiết và lượng tài xế lúc đặt đơn; báo giá lúc tạo đơn là giá chốt.
              </p>
            </section>
          </>
        )}
        </div>

        {fees && (
          <section
            id={PRICING_SECTION_IDS.FEE_POLICY}
            className={`overflow-hidden border border-slate-200 bg-white ${highlightClass(highlighted === PRICING_SECTION_IDS.FEE_POLICY)}`}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="font-bold text-slate-800">Ưu đãi theo hạng & phí hoàn hàng</h2>
              {fees.upcoming && (
                <p className="mt-1 text-sm text-amber-800">
                  Mức mới áp dụng cho đơn tạo từ 00:00 ngày {day(fees.upcoming.effectiveAt)}
                  {fees.upcoming.reason ? ` — ${fees.upcoming.reason}` : ''}.
                </p>
              )}
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3">Hạng</th>
                  <th className="px-5 py-3">Giảm cước đang áp dụng</th>
                  {fees.upcoming && <th className="px-5 py-3">Từ {day(fees.upcoming.effectiveAt)}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {TIERS.map(({ key, label }) => {
                  const now = fees.current.enterpriseDiscountRates[key];
                  const next = fees.upcoming?.after.enterpriseDiscountRates[key];
                  const mine = tier?.tier === key;
                  return (
                    <tr key={key} className={mine ? 'bg-blue-50/60' : ''}>
                      <td className="px-5 py-3 font-medium text-slate-700">
                        {label}
                        {mine && <span className="ml-2 text-xs font-semibold text-blue-600">(hạng của bạn)</span>}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{percent(now)}</td>
                      {fees.upcoming && (
                        <td className={`px-5 py-3 ${next !== now ? 'font-bold text-amber-900' : 'text-slate-400'}`}>
                          {next !== now && next !== undefined ? percent(next) : 'Không đổi'}
                        </td>
                      )}
                    </tr>
                  );
                })}
                <tr>
                  <td className="px-5 py-3 font-medium text-slate-700">Phí hoàn hàng</td>
                  <td className="px-5 py-3 text-slate-600">{percent(fees.current.returnFeeRate)} cước</td>
                  {fees.upcoming && (
                    <td
                      className={`px-5 py-3 ${
                        fees.upcoming.after.returnFeeRate !== fees.current.returnFeeRate ? 'font-bold text-amber-900' : 'text-slate-400'
                      }`}
                    >
                      {fees.upcoming.after.returnFeeRate !== fees.current.returnFeeRate
                        ? `${percent(fees.upcoming.after.returnFeeRate)} cước`
                        : 'Không đổi'}
                    </td>
                  )}
                </tr>
              </tbody>
            </table>
            <p className="px-5 py-3 text-xs text-slate-400 border-t border-slate-100">
              Phí hoàn: thu thêm khi đơn phải hoàn vì không có người nhận. Mỗi đơn tính theo mức hiệu lực lúc tạo đơn.
            </p>
          </section>
        )}
    </PageLayout>
  );
}
