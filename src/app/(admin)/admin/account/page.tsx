'use client';

import { AccountView } from '@/components/account/AccountView';

export default function AdminAccountPage() {
  return (
    <div className="admin-themed">
      <header className="mb-6">
        <h1 className="text-xl font-bold text-slate-heading">Tài khoản của tôi</h1>
        <p className="text-sm text-slate-muted mt-1">
          Quản lý thông tin cá nhân và bảo mật đăng nhập.
        </p>
      </header>
      <AccountView />
    </div>
  );
}
