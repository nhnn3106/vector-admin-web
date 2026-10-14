'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FileText, User, BarChart2, Menu, LogOut, Wallet, PieChart, FileSpreadsheet, Gift, Tags } from 'lucide-react';
import { LogoutConfirmModal } from '@/components/ui/LogoutConfirmModal/LogoutConfirmModal';
import { useLogoutApiMutation } from '@/features/auth/api/authApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logout } from '@/features/auth/store/authSlice';
import { useLocale } from '@/i18n/LocaleProvider';

const MENU_ITEMS = [
  {
    name: 'Voucher của tôi',
    nameKey: 'navigation.vouchers' as const,
    icon: Gift,
    path: '/dashboard/vouchers',
    color: 'text-fuchsia-500',
    bgColor: 'bg-fuchsia-50'
  },
  {
    name: 'Tổng quan',
    icon: BarChart2,
    path: '/dashboard',
    color: 'text-purple-500',
    bgColor: 'bg-purple-50'
  },

  {
    name: 'Lịch sử đơn hàng',
    icon: FileText,
    path: '/dashboard/history',
    color: 'text-blue-500',
    bgColor: 'bg-blue-50'
  },
  {
    name: 'Ví doanh nghiệp',
    icon: Wallet,
    path: '/dashboard/wallet',
    color: 'text-amber-500',
    bgColor: 'bg-amber-50'
  },
  {
    name: 'Tài khoản của tôi',
    icon: User,
    path: '/dashboard/account',
    color: 'text-green-500',
    bgColor: 'bg-green-50'
  },
  {
    name: 'Báo cáo',
    icon: PieChart,
    path: '/dashboard/reports',
    color: 'text-purple-500',
    bgColor: 'bg-purple-50'
  },
  {
    name: 'Bảng giá cước',
    icon: Tags,
    path: '/dashboard/pricing',
    color: 'text-rose-500',
    bgColor: 'bg-rose-50'
  },
  {
    name: 'Bảng kê đối soát',
    icon: FileSpreadsheet,
    path: '/dashboard/statements',
    color: 'text-teal-500',
    bgColor: 'bg-teal-50'
  },
];

export function DashboardSidebar() {
  const { t } = useLocale();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const refreshToken = useAppSelector((state) => state.auth.refreshToken);
  const router = useRouter();
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [logoutApi, { isLoading: isLoggingOut }] = useLogoutApiMutation();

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
    <aside className={`flex-shrink-0 flex flex-col items-center bg-surface-main border-r overflow-x-hidden border-border-strong/50 z-50 h-screen overflow-y-auto no-scrollbar transition-all duration-300 shadow-sm ${isExpanded ? 'w-[240px]' : 'w-[70px] md:w-[80px]'}`}>
      {/* Top Header / Hamburger */}
      <div
        className={`h-16 w-full flex items-center ${isExpanded ? 'justify-between px-6' : 'justify-center'} border-b border-border-strong/30 cursor-pointer hover:bg-gray-50 transition-colors`}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        {isExpanded && <span className="font-bold text-primary text-lg">Vector</span>}
        <Menu className="text-slate-heading w-6 h-6" />
      </div>

      {/* Navigation Links */}
      <nav className="flex flex-col gap-4 mt-6 w-full px-3">
        {MENU_ITEMS.map((item) => {
          const isActive = pathname === item.path || (pathname.startsWith(item.path) && item.path !== '/dashboard');
          const itemName = 'nameKey' in item && item.nameKey ? t(item.nameKey) : item.name;
          return (
            <Link
              key={item.path}
              href={item.path}
              className={`relative flex items-center ${isExpanded ? 'justify-start px-4 py-3' : 'justify-center aspect-square'} w-full rounded-2xl transition-all duration-200 group
                ${isActive ? item.bgColor : 'hover:bg-gray-50'}
              `}
              title={isExpanded ? undefined : itemName}
            >
              {isActive && (
                <div className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 ${isExpanded ? 'h-8' : 'h-8'} rounded-r-full ${item.color.replace('text-', 'bg-')}`} />
              )}
              <item.icon className={`w-6 h-6 flex-shrink-0 ${isActive ? item.color : 'text-slate-muted group-hover:text-slate-heading'}`} />
              
              {isExpanded && (
                <span className={`ml-4 text-sm font-medium whitespace-nowrap overflow-hidden transition-all duration-300 ${isActive ? 'text-slate-heading' : 'text-slate-muted group-hover:text-slate-heading'}`}>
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

      {/* Logout Button */}
      <div className="w-full px-3 pb-6 mt-4">
        <button
          type="button"
          onClick={() => setIsLogoutModalOpen(true)}
          className={`relative flex items-center ${isExpanded ? 'justify-start px-4 py-3' : 'justify-center aspect-square'} w-full rounded-2xl transition-all duration-200 group hover:bg-red-50`}
          title={isExpanded ? undefined : "Đăng xuất"}
        >
          <LogOut className="w-6 h-6 flex-shrink-0 text-slate-muted group-hover:text-red-500" />
          
          {isExpanded && (
             <span className="ml-4 text-sm font-medium whitespace-nowrap overflow-hidden transition-all duration-300 text-slate-muted group-hover:text-red-500">
               Đăng xuất
             </span>
          )}

          {!isExpanded && (
            <div className="absolute left-full ml-4 px-3 py-2 bg-slate-heading text-white text-xs font-medium rounded-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
              Đăng xuất
            </div>
          )}
        </button>
      </div>
      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        isPending={isLoggingOut}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={confirmLogout}
      />
    </aside>
  );
}
