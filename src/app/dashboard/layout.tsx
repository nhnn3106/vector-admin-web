import React from 'react';
import { Toaster } from 'react-hot-toast';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar/DashboardSidebar';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { WalletWidget } from '@/components/wallet/WalletWidget';

// Hằng số ở phạm vi module: mảng mới mỗi lần render sẽ làm effect của guard chạy lại.
const ALLOWED_ROLES = ['BUSINESS', 'SUPER_ADMIN', 'DISPATCHER'];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard roles={ALLOWED_ROLES}>
      <Toaster position="top-right" />
      <div className="fixed top-4 right-6 z-50 flex items-center gap-2">
        <WalletWidget />
        <div className="rounded-full bg-surface-main shadow-lg border border-border-strong/30">
          <NotificationBell />
        </div>
      </div>
      <div className="flex h-screen w-screen overflow-hidden bg-surface-paper">
        <DashboardSidebar />
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
        </main>
      </div>
    </AuthGuard>
  );
}
