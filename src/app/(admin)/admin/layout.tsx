'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { toggleSidebar } from '@/store/slices/appSlice';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { LogoutConfirmModal } from '@/components/ui/LogoutConfirmModal/LogoutConfirmModal';
import { useLogoutApiMutation } from '@/features/auth/api/authApi';
import { logout } from '@/features/auth/store/authSlice';
import {
  List,
  GridFour,
  Car,
  WarningOctagon,
  Tag,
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
} from '@phosphor-icons/react';
import { jwtDecode } from 'jwt-decode';
import { Toaster } from 'react-hot-toast';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { AssistantWidget } from '../../../components/assistant/AssistantWidget';
import { useAgentUiMockScenario } from '@/hooks/useDispatcherAgent';
import { LocaleProvider } from '../../../i18n/LocaleProvider';

const ADMIN_ROLES = ['SUPER_ADMIN', 'DISPATCHER'];

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  /** Chỉ hiện với các vai trò này (bỏ trống = mọi vai trò admin). */
  roles?: string[];
};

const navItems: NavItem[] = [
  { href: '/admin', label: 'Tổng Quan Nguồn Lực', icon: GridFour },
  { href: '/admin/revenue', label: 'Doanh Thu Nền Tảng', icon: ChartLineUp, roles: ['SUPER_ADMIN'] },
  { href: '/admin/dispatch', label: 'Điều Phối Tuyến (Dispatch)', icon: Path },
  { href: '/admin/arrival-exceptions', label: 'Ngoại Lệ Vị Trí', icon: WarningOctagon },
  { href: '/admin/kyc', label: 'Kiểm Duyệt KYC', icon: Shield },
  { href: '/admin/users', label: 'Quản Lý Tài Khoản', icon: UsersThree },
  { href: '/admin/drivers', label: 'Tài Xế & Đội Xe', icon: Car },
  { href: '/admin/vehicle-categories', label: 'Danh Mục Xe', icon: Tag },
  { href: '/admin/incidents', label: 'Va Chạm / Tai Nạn', icon: WarningOctagon },
  { href: '/admin/finance', label: 'Ví & Đối Soát', icon: Wallet },
  { href: '/admin/payment-reviews', label: 'Giao Dịch Cần Soát', icon: WarningOctagon },
  { href: '/admin/withdrawals', label: 'Duyệt Lệnh Rút', icon: ArrowUp },
  { href: '/admin/promotions', label: 'Khuyến Mãi & Voucher', icon: Gift, roles: ['SUPER_ADMIN'] },
  { href: '/admin/pricing', label: 'Bảng Giá Cước', icon: CurrencyCircleDollar },
  { href: '/admin/account', label: 'Tài Khoản Của Tôi', icon: UserCircle },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const agentMockScenario = useAgentUiMockScenario();
  const pathname = usePathname();
  const router = useRouter();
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

  const visibleNavItems = navItems.filter((item) => !item.roles || item.roles.some((role) => roles.includes(role)));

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
      {/* NotificationBell dùng useLocale — thiếu provider thì cả khu admin sập. */}
      <LocaleProvider>
      <div className="min-h-[100dvh] flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
        {/* Sidebar */}
        <aside
          className={`fixed top-0 bottom-0 left-0 z-40 flex flex-col border-r border-slate-200/60 dark:border-slate-800/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md transition-all duration-300 ${
            isSidebarOpen ? 'w-64' : 'w-20'
          }`}
        >
          {/* Header */}
          <div className="relative h-16 flex items-center justify-center border-b border-slate-200/60 dark:border-slate-800/60">
            <div
              className={`absolute left-6 flex items-center gap-3 overflow-hidden transition-all duration-300 ease-in-out ${
                isSidebarOpen ? 'max-w-48 opacity-100' : 'max-w-0 opacity-0 -translate-x-2 pointer-events-none'
              }`}
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center flex-shrink-0 text-white font-extrabold text-lg select-none">
                V
              </div>
              <span className="font-bold text-base tracking-tight whitespace-nowrap bg-gradient-to-r from-blue-500 to-indigo-600 bg-clip-text text-transparent">
                Vector Fleet
              </span>
            </div>
            <button
              onClick={() => dispatch(toggleSidebar())}
              aria-label={isSidebarOpen ? 'Thu gọn thanh điều hướng' : 'Mở rộng thanh điều hướng'}
              title={isSidebarOpen ? 'Thu gọn thanh điều hướng' : 'Mở rộng thanh điều hướng'}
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
              const isActive = pathname === item.href || (item.href !== '/admin' && pathname.startsWith(`${item.href}/`));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center py-3 rounded-xl transition-all duration-200 select-none group relative ${
                    isSidebarOpen ? 'gap-4 px-4' : 'justify-center px-0'
                  } ${
                    isActive
                      ? 'bg-blue-500 text-white font-semibold shadow-md shadow-blue-500/10'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Icon size={22} weight={isActive ? 'bold' : 'regular'} className="flex-shrink-0" />
                  <span
                    className={`overflow-hidden whitespace-nowrap text-[0.95rem] tracking-tight transition-all duration-300 ease-in-out ${
                      isSidebarOpen ? 'max-w-48 opacity-100' : 'max-w-0 opacity-0'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    className={`absolute left-16 bg-slate-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap pointer-events-none z-50 transition-opacity duration-200 ${
                      isSidebarOpen ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Area */}
        <div
          className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ${
            isSidebarOpen ? 'pl-64' : 'pl-20'
          }`}
        >
          {/* Top Navbar */}
          <header className="h-16 border-b border-slate-200/60 dark:border-slate-800/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md flex items-center justify-between px-8 sticky top-0 z-30">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Admin Portal
              </span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="text-sm font-semibold capitalize text-slate-600 dark:text-slate-300">
                {pathname === '/admin'
                  ? 'Overview'
                  : // Trang chi tiết (/admin/notifications/<id>): hiện tên mục thay vì mã id.
                    pathname
                      .split('/')
                      .filter((segment) => segment && !/^[0-9a-f-]{20,}$/i.test(segment))
                      .pop()
                      ?.replace(/-/g, ' ')}
              </span>
            </div>

            <div className="flex items-center gap-4">
              {/* Live Indicator */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Live Connected
              </div>

              <NotificationBell />

              {/* Logout Button */}
              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(true)}
                className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-sm font-semibold hover:bg-red-500/20 transition-colors"
              >
                Đăng Xuất
              </button>
            </div>
          </header>

          {/* Content Wrapper */}
          <main className="flex-1 p-8 max-w-[1600px] w-full mx-auto animate-[fadeIn_0.3s_ease-out]">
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
      </LocaleProvider>
    </AuthGuard>
  );
}
