import React from 'react';
import { Toaster } from 'react-hot-toast';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar/DashboardSidebar';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { WalletWidget } from '@/components/wallet/WalletWidget';
import { AssistantWidget } from '../../components/assistant/AssistantWidget';
import { CallProvider } from '../../components/call/CallProvider';
import { LocaleSwitcher } from '@/components/i18n/LocaleSwitcher';

// Hằng số ở phạm vi module: mảng mới mỗi lần render sẽ làm effect của guard chạy lại.
const ALLOWED_ROLES = ['BUSINESS'];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard roles={ALLOWED_ROLES}>
      {/* Nghe/gọi thoại với tài xế ở mọi trang dashboard, không chỉ khi đang mở panel đơn. */}
      <CallProvider>
        {/* Toast nằm dưới cụm ví + chuông cố định ở góc phải trên, không đè lên chúng. */}
        <Toaster position="top-right" containerStyle={{ top: 80, right: 24 }} />
        <div className="fixed top-4 right-6 z-50 flex items-center gap-2">
          {/* Mobile: nút ngôn ngữ nằm trong ngăn kéo sidebar; ở đây cụm này sẽ đè lên ngăn kéo. */}
          <LocaleSwitcher tone="light" className="hidden h-9 shadow-lg md:flex" />
          <WalletWidget />
          <div className="rounded-full bg-surface-main shadow-lg border border-border-strong/30">
            <NotificationBell />
          </div>
        </div>
        <div className="fixed inset-0 flex overflow-hidden bg-surface-paper">
          <DashboardSidebar />
          <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* flex cột: trang dùng `flex-1 overflow-y-auto` (như /dashboard/wallet) mới
                bị giới hạn chiều cao và cuộn được; trang `h-full` vẫn chạy như cũ. */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
          </main>
        </div>
        <AssistantWidget scope="BUSINESS" />
      </CallProvider>
    </AuthGuard>
  );
}
