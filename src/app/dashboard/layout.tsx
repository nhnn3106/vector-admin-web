import React from 'react';
import { Toaster } from 'react-hot-toast';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar/DashboardSidebar';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { NotificationBell } from '@/components/notifications/NotificationBell';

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
      <div className="flex h-screen w-screen overflow-hidden bg-surface-paper">
        <DashboardSidebar />
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <header className="h-14 flex-shrink-0 flex items-center justify-end px-6 border-b border-border-strong/30 bg-surface-main">
            <NotificationBell />
          </header>
          <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
        </main>
      </div>
    </AuthGuard>
  );
}
