'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setSidebarOpen, toggleSidebar } from '@/store/slices/appSlice';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { LogoutConfirmModal } from '@/components/ui/LogoutConfirmModal/LogoutConfirmModal';
import { useLogoutApiMutation } from '@/features/auth/api/authApi';
import { logout } from '@/features/auth/store/authSlice';
import {
  List,
  GridFour,
  Car,
  WarningOctagon,
  Shield,
  CaretLeft,
  Path,
  Package,
  Wallet,
  ArrowUp,
  UserCircle,
  Gift,
  UsersThree,
  CurrencyCircleDollar,
  ChartLineUp,
  Terminal,
} from '@phosphor-icons/react';
import { jwtDecode } from 'jwt-decode';
import toast, { Toaster } from 'react-hot-toast';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { AssistantWidget } from '../../../components/assistant/AssistantWidget';
import { useAgentUiMockScenario } from '@/hooks/useDispatcherAgent';
import { CallProvider, useCall } from '../../../components/call/CallProvider';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/i18n/LocaleSwitcher';
import { AnimatePresence, m } from 'framer-motion';
import { SPRING_SNAPPY, overlayMotion } from '@/lib/motion';

const ADMIN_ROLES = ['SUPER_ADMIN'];

type NavKey =
  | 'overview'
  | 'revenue'
  | 'dispatch'
  | 'kyc'
  | 'users'
  | 'drivers'
  | 'incidents'
  | 'claims'
  | 'finance'
  | 'withdrawals'
  | 'promotions'
  | 'pricing'
  | 'logs'
  | 'account';

type NavItem = {
  href: string;
  /** Khoá trong messages `adminShell.nav`. */
  labelKey: NavKey;
  icon: React.ElementType;
  /** Chỉ hiện với các vai trò này (bỏ trống = mọi vai trò admin). */
  roles?: string[];
};

const navItems: NavItem[] = [
  { href: '/admin', labelKey: 'overview', icon: GridFour },
  { href: '/admin/revenue', labelKey: 'revenue', icon: ChartLineUp, roles: ['SUPER_ADMIN'] },
  { href: '/admin/dispatch', labelKey: 'dispatch', icon: Path },
  { href: '/admin/kyc', labelKey: 'kyc', icon: Shield },
  { href: '/admin/users', labelKey: 'users', icon: UsersThree },
  { href: '/admin/drivers', labelKey: 'drivers', icon: Car },
  { href: '/admin/incidents', labelKey: 'incidents', icon: WarningOctagon },
  { href: '/admin/claims', labelKey: 'claims', icon: Package, roles: ['SUPER_ADMIN'] },
  { href: '/admin/finance', labelKey: 'finance', icon: Wallet },
  { href: '/admin/withdrawals', labelKey: 'withdrawals', icon: ArrowUp },
  { href: '/admin/promotions', labelKey: 'promotions', icon: Gift, roles: ['SUPER_ADMIN'] },
  { href: '/admin/pricing', labelKey: 'pricing', icon: CurrencyCircleDollar },
  { href: '/admin/logs', labelKey: 'logs', icon: Terminal, roles: ['SUPER_ADMIN'] },
  { href: '/admin/account', labelKey: 'account', icon: UserCircle },
];

/**
 * Tài xế nhắn trong hội thoại sự cố khi admin đang ở trang khác: báo bằng toast
 * để admin mở trang sự cố. Ở trang sự cố đã có chấm "tin mới" trên từng dòng.
 */
function IncidentMessageToasts() {
  const call = useCall();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('adminShell.incidentToast');
  const pathnameRef = React.useRef(pathname);
  pathnameRef.current = pathname;

  React.useEffect(() => {
    if (!call) return;
    return call.subscribeIncidentMessages(({ incidentId, message }) => {
      if (pathnameRef.current?.startsWith('/admin/incidents')) return;
      const text = message.kind === 'CALL' ? t('driverCalled') : message.content;
      toast(
        (item) => (
          <button
            type="button"
            className="text-left text-xs"
            onClick={() => {
              toast.dismiss(item.id);
              router.push('/admin/incidents');
            }}
          >
            <span className="block font-bold">{t('driverMessaged', { code: incidentId.substring(0, 6) })}</span>
            <span className="line-clamp-2">{text}</span>
          </button>
        ),
        { id: `incident-message-${incidentId}`, duration: 8_000 },
      );
    });
  }, [call, router, t]);

  return null;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const agentMockScenario = useAgentUiMockScenario();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('adminShell');
  const dispatch = useAppDispatch();
  const isSidebarOpen = useAppSelector((state) => state.app.isSidebarOpen);
  const refreshToken = useAppSelector((state) => state.auth.refreshToken);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [logoutApi, { isLoading: isLoggingOut }] = useLogoutApiMutation();
  // Vai trò đọc từ token như AuthGuard — chỉ để ẩn mục menu, quyền thật do API kiểm.
  const [roles, setRoles] = React.useState<string[]>([]);

  React.useEffect(() => {
    try {
      const token = localStorage.getItem('accessToken');
      const claims = token ? jwtDecode<{ roles?: string[] }>(token) : null;
      setRoles((claims?.roles ?? []).map((role) => role.replace(/^ROLE_/, '')));
    } catch {
      setRoles([]);
    }
  }, []);

  // Màn hẹp (mobile) mở trang với sidebar thu gọn, nếu không sidebar 16rem chiếm gần hết bề rộng.
  React.useEffect(() => {
    // Chỉ chạy lúc vào khu admin; sau đó người dùng tự bật/tắt.
    if (window.matchMedia('(max-width: 767px)').matches) dispatch(setSidebarOpen(false));
  }, [dispatch]);

  // Mobile: sidebar là ngăn kéo đè lên nội dung, chọn mục xong thì đóng lại.
  const closeSidebarOnMobile = () => {
    if (window.matchMedia('(max-width: 767px)').matches) dispatch(setSidebarOpen(false));
  };

  const visibleNavItems = navItems.filter((item) => !item.roles || item.roles.some((role) => roles.includes(role)));
  const isNavActive = (href: string) => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`));
  // Breadcrumb: nhãn mục menu đang mở; trang ngoài menu (thông báo...) dùng nhãn riêng.
  const activeNav = navItems.find((item) => isNavActive(item.href));
  const pageLabel = activeNav
    ? t(`nav.${activeNav.labelKey}`)
    : pathname.startsWith('/admin/notifications')
      ? t('page.notifications')
      : '';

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
    <AuthGuard roles={ADMIN_ROLES}>
      {/* Nghe máy khi tài xế của sự cố gọi tới ở mọi trang admin. */}
      <CallProvider>
      <IncidentMessageToasts />
      <div className="min-h-[100dvh] flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
        {/* Mobile: lớp phủ phía sau ngăn kéo, chạm để đóng. */}
        <AnimatePresence>
          {isSidebarOpen && (
            <m.div
              {...overlayMotion}
              aria-hidden="true"
              className="fixed inset-0 z-40 bg-scrim md:hidden"
              onClick={() => dispatch(setSidebarOpen(false))}
            />
          )}
        </AnimatePresence>

        {/* Sidebar: mobile trượt ra/vào (ẩn hẳn khi đóng), từ md trở lên thu gọn còn cột icon. */}
        {/* layoutRoot: aside là `fixed`, viên chỉ báo mục đang chọn đo vị trí theo aside nên
            không bị lệch khi trang cuộn về đầu lúc đổi route. */}
        <m.aside
          layoutRoot
          className={`fixed top-0 bottom-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200/60 dark:border-slate-800/60 bg-white/95 md:bg-white/80 dark:bg-slate-900/95 md:dark:bg-slate-900/80 backdrop-blur-md transition-all duration-300 md:translate-x-0 ${
            isSidebarOpen ? 'translate-x-0 md:w-64' : '-translate-x-full md:w-20'
          }`}
        >
          {/* Header */}
          <div className="relative h-16 flex items-center justify-center border-b border-slate-200/60 dark:border-slate-800/60">
            <div
              className={`absolute left-6 flex items-center gap-2 overflow-hidden transition-all duration-300 ease-in-out ${
                isSidebarOpen ? 'max-w-48 opacity-100' : 'max-w-0 opacity-0 -translate-x-2 pointer-events-none'
              }`}
            >
              <Image src="/images/logo-mark.png" alt="Vector Fleet" width={19} height={13} priority unoptimized className="w-[19px] h-[13px] flex-shrink-0 select-none" />
              <span className="font-bold text-lg leading-none tracking-tight whitespace-nowrap text-blue-700 dark:text-blue-300">
                Vector Fleet
              </span>
            </div>
            <button
              onClick={() => dispatch(toggleSidebar())}
              aria-label={isSidebarOpen ? t('sidebar.collapse') : t('sidebar.expand')}
              title={isSidebarOpen ? t('sidebar.collapse') : t('sidebar.expand')}
              className={`absolute p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-300 ease-in-out ${
                isSidebarOpen ? 'right-4' : 'left-1/2 -translate-x-1/2'
              }`}
            >
              {isSidebarOpen ? <CaretLeft size={20} /> : <List size={20} />}
            </button>
          </div>

          {/* Navigation */}
          <nav className={`flex-1 py-6 space-y-1.5 overflow-y-auto no-scrollbar ${isSidebarOpen ? 'px-4' : 'px-2'}`}>
            {visibleNavItems.map((item) => {
              const isActive = isNavActive(item.href);
              const Icon = item.icon;
              const label = t(`nav.${item.labelKey}`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeSidebarOnMobile}
                  className={`flex items-center py-3 rounded-xl transition-all duration-200 select-none group relative ${
                    isSidebarOpen ? 'gap-4 px-4' : 'justify-center px-0'
                  } ${
                    isActive
                      ? 'text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {/* Nền xanh của mục đang chọn trượt sang mục mới. Chỉ đo lại khi đổi trang
                      (layoutDependency); lúc thu/mở sidebar thì bám theo Link bằng inset-0. */}
                  {isActive && (
                    <m.span
                      layoutId="admin-nav-active"
                      layoutDependency={pathname}
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-blue-600 shadow-sm"
                    />
                  )}
                  <Icon size={22} weight={isActive ? 'bold' : 'regular'} className="relative flex-shrink-0" />
                  <span
                    className={`relative overflow-hidden whitespace-nowrap text-[0.95rem] tracking-tight transition-all duration-300 ease-in-out ${
                      isSidebarOpen ? 'max-w-48 opacity-100' : 'max-w-0 opacity-0'
                    }`}
                  >
                    {label}
                  </span>
                  <span
                    className={`absolute left-16 bg-ink text-white dark:bg-slate-700 text-xs px-2 py-1 rounded whitespace-nowrap pointer-events-none z-50 transition-opacity duration-200 ${
                      isSidebarOpen ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </m.aside>

        {/* Main Content Area */}
        <div
          className={`flex-1 min-w-0 flex flex-col min-h-screen transition-all duration-300 ${
            isSidebarOpen ? 'md:pl-64' : 'md:pl-20'
          }`}
        >
          {/* Top Navbar */}
          <header className="h-16 border-b border-slate-200/60 dark:border-slate-800/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md flex items-center justify-between gap-3 px-4 md:px-8 sticky top-0 z-30">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => dispatch(setSidebarOpen(true))}
                aria-label={t('sidebar.open')}
                className="-ml-2 rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 md:hidden"
              >
                <List size={22} />
              </button>
              <span className="hidden sm:inline text-sm font-medium text-slate-400 dark:text-slate-500">
                {t('portal')}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="truncate text-sm font-semibold text-slate-600 dark:text-slate-300">
                {pageLabel}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2 md:gap-4">
              <LocaleSwitcher />
              <NotificationBell />

              {/* Logout Button */}
              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(true)}
                className="flex items-center gap-2 px-4 py-1.5 rounded-full border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {t('logout')}
              </button>
            </div>
          </header>

          {/* Content Wrapper */}
          <main className="flex-1 min-w-0 w-full p-4 pb-24 md:p-8">
            {children}
          </main>
        </div>
        <Toaster position="top-right" />
        {agentMockScenario === null && <AssistantWidget scope="ADMIN" />}
        <LogoutConfirmModal
          isOpen={isLogoutModalOpen}
          isPending={isLoggingOut}
          onClose={() => setIsLogoutModalOpen(false)}
          onConfirm={confirmLogout}
        />
      </div>
      </CallProvider>
    </AuthGuard>
  );
}
