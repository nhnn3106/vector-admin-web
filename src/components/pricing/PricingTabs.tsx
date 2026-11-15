'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { tr } from '@/i18n/runtime';

const TABS = [
  { href: '/admin/pricing', label: tr('ui.pricingTabs.rates') },
  { href: '/admin/pricing/fees', label: tr('ui.pricingTabs.tierFees') },
];

/** Hai tab của mục giá: bảng giá cước (ai-routing) và ưu đãi / phí theo hạng (order-service). */
export function PricingTabs() {
  const pathname = usePathname();
  return (
    <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 w-fit">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              active
                ? 'bg-blue-500 text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
