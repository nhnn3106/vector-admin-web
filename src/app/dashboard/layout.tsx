import React from 'react';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar/DashboardSidebar';
import { AuthGuard } from '@/components/auth/AuthGuard';

// Hằng số ở phạm vi module: mảng mới mỗi lần render sẽ làm effect của guard chạy lại.
const ALLOWED_ROLES = ['BUSINESS', 'SUPER_ADMIN', 'DISPATCHER'];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard roles={ALLOWED_ROLES}>
      <div className="flex h-screen w-screen overflow-hidden bg-surface-paper">
        <DashboardSidebar />
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {children}
        </main>
      </div>
    </AuthGuard>
  );
}
