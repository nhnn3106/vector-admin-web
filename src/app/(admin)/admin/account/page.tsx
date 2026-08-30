'use client';

import { AccountView } from '@/components/account/AccountView';

export default function AdminAccountPage() {
  return (
    <div>
      <header className="mb-6">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Tài khoản của tôi</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Quản lý thông tin cá nhân và bảo mật đăng nhập.
        </p>
      </header>
      <AccountView />
    </div>
  );
}
