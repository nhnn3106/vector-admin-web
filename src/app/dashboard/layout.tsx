import React from 'react';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar/DashboardSidebar';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { GlobalOrderTracker } from '@/components/ui/GlobalOrderTracker';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <GlobalOrderTracker />
      <div className="flex h-screen w-screen overflow-hidden bg-surface-paper">
        <DashboardSidebar />
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {children}
        </main>
      </div>
    </AuthGuard>
  );
}
