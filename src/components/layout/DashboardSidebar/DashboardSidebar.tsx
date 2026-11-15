'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { FileText, User, BarChart2, Menu, LogOut, Wallet, PieChart, FileSpreadsheet, Gift, Tags } from 'lucide-react';
import { LogoutConfirmModal } from '@/components/ui/LogoutConfirmModal/LogoutConfirmModal';
import { useLogoutApiMutation } from '@/features/auth/api/authApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logout } from '@/features/auth/store/authSlice';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/i18n/LocaleSwitcher';
import { AnimatePresence, m } from 'framer-motion';
import { SPRING_SNAPPY, overlayMotion } from '@/lib/motion';

// nameKey: khoá trong messages `businessShell.nav`.
const MENU_ITEMS = [
  {
    nameKey: 'vouchers',
    icon: Gift,
    path: '/dashboard/vouchers'
  },
  {
    nameKey: 'overview',
    icon: BarChart2,
    path: '/dashboard'
  },

  {
    nameKey: 'history',
    icon: FileText,
    path: '/dashboard/history'
  },
  {
    nameKey: 'wallet',
    icon: Wallet,
    path: '/dashboard/wallet'
  },
  {
    nameKey: 'account',
    icon: User,
    path: '/dashboard/account'
  },
  {
    nameKey: 'reports',
    icon: PieChart,
    path: '/dashboard/reports'
  },
  {
    nameKey: 'pricing',
    icon: Tags,
    path: '/dashboard/pricing'
  },
  {
    nameKey: 'statements',
    icon: FileSpreadsheet,
    path: '/dashboard/statements'
  },
] as const;

export function DashboardSidebar() {
  const pathname = usePathname();
  const t = useTranslations('businessShell');
  const dispatch = useAppDispatch();
  const refreshToken = useAppSelector((state) => state.auth.refreshToken);
  const router = useRouter();
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [logoutApi, { isLoading: isLoggingOut }] = useLogoutApiMutation();

  // Mobile: sidebar là ngăn kéo, đổi trang thì đóng lại.
  React.useEffect(() => {
    if (window.matchMedia('(max-width: 767px)').matches) setIsExpanded(false);
  }, [pathname]);

  const confirmLogout = async () => {
    try {
      if (refreshToken) {
        await logoutApi({ refreshToken }).unwrap();
      } else {
        dispatch(logout());
      }
    } finally {
      setIsLogoutModalOpen(false);
      router.replace('/login');
    }
  };

  return (
    <>
    {/* Mobile: nút mở ngăn kéo nổi ở góc trái trên (cụm ví + chuông nằm góc phải). */}
    {!isExpanded && (
      <button
        type="button"
        onClick={() => setIsExpanded(true)}
        aria-label={t('openNav')}
        className="fixed top-4 left-4 z-50 flex h-10 w-10 items-center justify-center rounded-full border border-border-strong/30 bg-surface-main shadow-lg md:hidden"
      >
        <Menu className="h-5 w-5 text-slate-heading" />
      </button>
    )}
    <AnimatePresence>
      {isExpanded && (
        <m.div {...overlayMotion} aria-hidden="true" className="fixed inset-0 z-[55] bg-slate-900/40 md:hidden" onClick={() => setIsExpanded(false)} />
      )}
    </AnimatePresence>
    {/* layoutRoot + layoutScroll: viên chỉ báo mục đang chọn đo vị trí theo aside (fixed trên
        mobile, tự cuộn khi màn thấp). */}
    <m.aside layoutRoot layoutScroll className={`fixed inset-y-0 left-0 md:static flex-shrink-0 flex flex-col items-center bg-surface-main border-r overflow-x-hidden border-border-strong/50 z-[60] md:z-50 h-[100dvh] md:h-screen overflow-y-auto no-scrollbar transition-all duration-300 shadow-sm w-[240px] md:translate-x-0 ${isExpanded ? 'translate-x-0 md:w-[240px]' : '-translate-x-full md:w-[80px]'}`}>
      {/* Top Header / Hamburger */}
      <div
        className={`h-16 w-full flex items-center ${isExpanded ? 'justify-between px-6' : 'justify-center'} border-b border-border-strong/30 cursor-pointer hover:bg-gray-50 transition-colors`}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        {isExpanded && (
          <span className="flex items-center gap-2">
            <Image src="/images/logo-mark.png" alt="Vector" width={19} height={13} priority unoptimized className="w-[19px] h-[13px] flex-shrink-0 select-none" />
            <span className="font-bold text-primary text-lg leading-none">Vector</span>
          </span>
        )}
        <Menu className="text-slate-heading w-6 h-6" />
      </div>

      {/* Navigation Links */}
      <nav className="flex flex-col gap-4 mt-6 w-full px-3">
        {MENU_ITEMS.map((item) => {
          const isActive = pathname === item.path || (pathname.startsWith(item.path) && item.path !== '/dashboard');
          const itemName = t(`nav.${item.nameKey}`);
          return (
            <Link
              key={item.path}
              href={item.path}
              className={`relative flex items-center ${isExpanded ? 'justify-start px-4 py-3' : 'justify-center aspect-square'} w-full rounded-2xl transition-all duration-200 group
                ${isActive ? '' : 'hover:bg-gray-50'}
              `}
              title={isExpanded ? undefined : itemName}
            >
              {/* Nền xanh trượt sang mục mới; chỉ đo lại khi đổi trang, lúc thu/mở sidebar bám theo Link. */}
              {isActive && (
                <m.span
                  layoutId="business-nav-active"
                  layoutDependency={pathname}
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-2xl bg-blue-600 shadow-sm"
                />
              )}
              <item.icon className={`relative w-6 h-6 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-muted group-hover:text-slate-heading'}`} />
              
              {isExpanded && (
                <span className={`relative ml-4 text-sm font-medium whitespace-nowrap overflow-hidden transition-all duration-300 ${isActive ? 'text-white' : 'text-slate-muted group-hover:text-slate-heading'}`}>
                  {itemName}
                </span>
              )}

              {/* Tooltip on hover */}
              {!isExpanded && (
                <div className="absolute left-full ml-4 px-3 py-2 bg-slate-heading text-white text-xs font-medium rounded-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
                  {itemName}
                </div>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Spacer to push logout button to bottom */}
      <div className="flex-1" />

      {/* Mobile: nút ngôn ngữ (desktop nằm ở cụm ví + chuông góc phải trên). */}
      <div className="w-full px-6 md:hidden">
        <LocaleSwitcher tone="light" />
      </div>

      {/* Logout Button */}
      <div className="w-full px-3 pb-6 mt-4">
        <button
          type="button"
          onClick={() => setIsLogoutModalOpen(true)}
          className={`relative flex items-center ${isExpanded ? 'justify-start px-4 py-3' : 'justify-center aspect-square'} w-full rounded-2xl transition-all duration-200 group hover:bg-red-50`}
          title={isExpanded ? undefined : t('logout')}
        >
          <LogOut className="w-6 h-6 flex-shrink-0 text-slate-muted group-hover:text-red-500" />
          
          {isExpanded && (
             <span className="ml-4 text-sm font-medium whitespace-nowrap overflow-hidden transition-all duration-300 text-slate-muted group-hover:text-red-500">
               {t('logout')}
             </span>
          )}

          {!isExpanded && (
            <div className="absolute left-full ml-4 px-3 py-2 bg-slate-heading text-white text-xs font-medium rounded-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
              {t('logout')}
            </div>
          )}
        </button>
      </div>
    </m.aside>
    {/* Ngoài <aside>: aside có transform nên modal `fixed` bên trong sẽ bị neo theo aside. */}
    <LogoutConfirmModal
      isOpen={isLogoutModalOpen}
      isPending={isLoggingOut}
      onClose={() => setIsLogoutModalOpen(false)}
      onConfirm={confirmLogout}
    />
    </>
  );
}
