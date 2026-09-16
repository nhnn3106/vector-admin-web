'use client';

import { AccountView } from '@/components/account/AccountView';

export default function DashboardAccountPage() {
  return (
    <div className="h-full overflow-y-auto no-scrollbar p-6 lg:p-8">
      <header className="mb-6">
        <h1 className="text-xl font-bold text-slate-heading">Tài khoản của tôi</h1>
        <p className="text-sm text-slate-muted mt-1">
          Quản lý thông tin cá nhân, liên hệ và hồ sơ doanh nghiệp.
        </p>
      </header>
      <AccountView />
    </div>
  );
}
