'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { FileText, User, BarChart2, Menu, LogOut, Wallet, PieChart, FileSpreadsheet, Gift, Tags, PackageX } from 'lucide-react';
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
  { nameKey: 'vouchers', icon: Gift, path: '/dashboard/vouchers' },
  { nameKey: 'overview', icon: BarChart2, path: '/dashboard' },
  { nameKey: 'history', icon: FileText, path: '/dashboard/history' },
  { nameKey: 'claims', icon: PackageX, path: '/dashboard/claims' },
  { nameKey: 'wallet', icon: Wallet, path: '/dashboard/wallet' },
  { nameKey: 'account', icon: User, path: '/dashboard/account' },
  { nameKey: 'reports', icon: PieChart, path: '/dashboard/reports' },
  { nameKey: 'pricing', icon: Tags, path: '/dashboard/pricing' },
  { nameKey: 'statements', icon: FileSpreadsheet, path: '/dashboard/statements' },
] as const;

/*
 * Hình học cố định cho cả hai trạng thái thu/mở: mục cao h-12, padding px-4, nav px-3
 * → icon luôn ở x = 28px, đúng tâm thanh 80px. Thu/mở chỉ đổi bề rộng khung và độ mờ
 * của chữ, không có gì nhảy chỗ.
 */
const ITEM = 'relative flex h-12 w-full items-center rounded-2xl px-4 transition-colors duration-150';
// Chữ luôn được render (để mờ dần thay vì bật/tắt); trên mobile ngăn kéo luôn hiện chữ.
const labelCls = (expanded: boolean) =>
  `relative ml-4 whitespace-nowrap text-sm font-medium transition-opacity motion-reduce:transition-none max-md:opacity-100 ${
    expanded ? 'opacity-100 duration-200 delay-100' : 'opacity-0 duration-100'
  }`;

type Tip = { label: string; top: number; left: number };

export function DashboardSidebar() {
  const pathname = usePathname();
  const t = useTranslations('businessShell');
  const dispatch = useAppDispatch();
  const refreshToken = useAppSelector((state) => state.auth.refreshToken);
  const router = useRouter();
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [tip, setTip] = React.useState<Tip | null>(null);
  const [logoutApi, { isLoading: isLoggingOut }] = useLogoutApiMutation();

  // Khung mở rộng nằm ĐÈ lên nội dung (cả desktop lẫn mobile), nên đổi trang thì thu lại.
  // Chỉnh state ngay trong render (không qua effect) để không có một khung hình thừa.
  const [prevPathname, setPrevPathname] = React.useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setIsExpanded(false);
    setTip(null);
  }

  const toggleExpanded = () => {
    setTip(null);
    setIsExpanded((v) => !v);
  };

  // Esc thu sidebar — trừ khi hộp thoại đăng xuất đang mở (Esc khi đó chỉ đóng hộp thoại).
  React.useEffect(() => {
    if (!isExpanded || isLogoutModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isExpanded, isLogoutModalOpen]);

  /*
   * Tooltip khi thu gọn: render qua portal với `position: fixed` ở <body>. Đặt ngay trong
   * <aside> sẽ bị cắt mất vì aside phải `overflow-y-auto` (màn thấp vẫn cuộn được).
   */
  const tipHandlers = (label: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
      if (isExpanded) return;
      const r = e.currentTarget.getBoundingClientRect();
      setTip({ label, top: r.top + r.height / 2, left: r.right + 12 });
    },
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      if (isExpanded || !e.currentTarget.matches(':focus-visible')) return;
      const r = e.currentTarget.getBoundingClientRect();
      setTip({ label, top: r.top + r.height / 2, left: r.right + 12 });
    },
    onMouseLeave: () => setTip(null),
    onBlur: () => setTip(null),
  });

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
          onClick={toggleExpanded}
          aria-label={t('openNav')}
          className="fixed top-4 left-4 z-50 flex h-10 w-10 items-center justify-center rounded-full border border-border-strong/30 bg-surface-main shadow-lg md:hidden"
        >
          <Menu className="h-5 w-5 text-slate-heading" />
        </button>
      )}

      {/* Mobile: lớp mờ; desktop: lớp trong suốt chỉ để bấm ra ngoài là thu lại.
          Desktop đặt z dưới 50: modal của các trang (z-50) vẫn phải phủ lên sidebar. */}
      <AnimatePresence>
        {isExpanded && (
          <m.div
            {...overlayMotion}
            aria-hidden="true"
            className="fixed inset-0 z-[55] bg-scrim md:z-[39] md:bg-transparent"
            onClick={() => setIsExpanded(false)}
          />
        )}
      </AnimatePresence>

      {/*
        Desktop: khung giữ chỗ cố định 80px trong luồng flex; <aside> nằm tuyệt đối bên trong
        và chỉ chính nó giãn ra 240px đè lên nội dung. Trước đây aside nằm trong luồng và
        `transition-all` bề rộng → <main> (có bản đồ Mapbox) phải dàn trang + vẽ lại canvas ở
        từng khung hình, gây giật và nhấp nháy bản đồ.
        Mobile: khung giữ chỗ rộng 0, aside là ngăn kéo `fixed` trượt bằng transform; khi đóng
        thì `invisible` (đổi sau khi trượt xong nhờ transition visibility) để Tab không lọt
        vào các link nằm ngoài màn hình.
      */}
      <div className="relative flex-shrink-0 md:w-[80px]">
        {/* layoutRoot + layoutScroll: viên chỉ báo mục đang chọn đo vị trí theo aside. */}
        <m.aside
          layoutRoot
          layoutScroll
          onScroll={() => setTip(null)}
          className={`fixed inset-y-0 left-0 z-[60] md:z-40 flex h-[100dvh] w-[240px] flex-col overflow-x-hidden overflow-y-auto border-r border-border-strong/50 bg-surface-main no-scrollbar md:absolute md:h-full md:translate-x-0 transition-[translate,width,box-shadow,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isExpanded ? 'translate-x-0 shadow-xl md:w-[240px]' : '-translate-x-full shadow-sm max-md:invisible md:w-[80px]'
          }`}
        >
          {/* Header: nút ☰ cố định ở cùng cột với icon menu; logo mờ dần vào bên phải. */}
          <button
            type="button"
            onClick={toggleExpanded}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? t('collapseNav') : t('expandNav')}
            className="flex h-16 w-full flex-shrink-0 items-center border-b border-border-strong/30 px-7 transition-colors duration-150 hover:bg-gray-50"
          >
            <Menu className="h-6 w-6 flex-shrink-0 text-slate-heading" />
            <span className={`flex items-center gap-2 ${labelCls(isExpanded)}`}>
              <Image src="/images/logo-mark.png" alt="" width={19} height={13} priority unoptimized className="h-[13px] w-[19px] flex-shrink-0 select-none" />
              <span className="text-lg font-bold leading-none text-primary">Vector</span>
            </span>
          </button>

          {/* Navigation Links */}
          <nav className="mt-6 flex w-full flex-col gap-2 px-3">
            {MENU_ITEMS.map((item) => {
              const isActive = pathname === item.path || (pathname.startsWith(item.path) && item.path !== '/dashboard');
              const itemName = t(`nav.${item.nameKey}`);
              return (
                <Link
                  key={item.path}
                  href={item.path}
                  aria-current={isActive ? 'page' : undefined}
                  className={`${ITEM} group ${isActive ? '' : 'hover:bg-gray-50'}`}
                  {...tipHandlers(itemName)}
                >
                  {/* Nền xanh trượt sang mục mới; chỉ đo lại khi đổi trang, lúc thu/mở bám theo Link. */}
                  {isActive && (
                    <m.span
                      layoutId="business-nav-active"
                      layoutDependency={pathname}
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-2xl bg-blue-600 shadow-sm"
                    />
                  )}
                  <item.icon
                    className={`relative h-6 w-6 flex-shrink-0 transition-colors duration-150 ${
                      isActive ? 'text-white' : 'text-slate-muted group-hover:text-slate-heading'
                    }`}
                  />
                  <span
                    className={`${labelCls(isExpanded)} ${
                      isActive ? 'text-white' : 'text-slate-muted group-hover:text-slate-heading'
                    }`}
                  >
                    {itemName}
                  </span>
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
          <div className="mt-4 w-full px-3 pb-6">
            <button
              type="button"
              onClick={() => setIsLogoutModalOpen(true)}
              className={`${ITEM} group hover:bg-red-50`}
              {...tipHandlers(t('logout'))}
            >
              <LogOut className="h-6 w-6 flex-shrink-0 text-slate-muted transition-colors duration-150 group-hover:text-red-500" />
              <span className={`${labelCls(isExpanded)} text-slate-muted group-hover:text-red-500`}>{t('logout')}</span>
            </button>
          </div>
        </m.aside>
      </div>

      {tip &&
        createPortal(
          <div
            role="tooltip"
            style={{ top: tip.top, left: tip.left }}
            className="pointer-events-none fixed z-[70] -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-3 py-2 text-xs font-medium text-white shadow-lg animate-in fade-in slide-in-from-left-1 duration-150"
          >
            {tip.label}
          </div>,
          document.body,
        )}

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
