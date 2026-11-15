'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { m } from 'framer-motion';
import { tr } from '@/i18n/runtime';
import { SPRING_SNAPPY } from '@/lib/motion';

const TABS = [
  { href: '/admin/pricing', label: tr('ui.pricingTabs.rates') },
  { href: '/admin/pricing/fees', label: tr('ui.pricingTabs.tierFees') },
];

/**
 * Tab vừa rời đi. Hai tab là hai trang riêng, mỗi trang tự dựng lại PricingTabs, nên
 * không dùng `layoutId` được (trang cũ gỡ xong trang mới mới gắn); thay vào đó nền xanh
 * của tab mới trượt vào từ phía tab cũ.
 */
let previousHref: string | null = null;

/** Hai tab của mục giá: bảng giá cước (ai-routing) và ưu đãi / phí theo hạng (order-service). */
export function PricingTabs() {
  const pathname = usePathname();
  const [cameFrom] = React.useState(() => previousHref);

  React.useEffect(() => {
    previousHref = pathname;
  }, [pathname]);

  const activeIndex = TABS.findIndex((tab) => tab.href === pathname);
  const fromIndex = TABS.findIndex((tab) => tab.href === cameFrom);
  const slideFrom = fromIndex < 0 || fromIndex === activeIndex ? 0 : fromIndex < activeIndex ? '-100%' : '100%';

  return (
    <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 w-fit">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`relative rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              active
                ? 'text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {active && (
              <m.span
                initial={{ x: slideFrom }}
                animate={{ x: 0 }}
                transition={SPRING_SNAPPY}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-blue-500"
              />
            )}
            <span className="relative">{tab.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
