'use client';

import { AccountView } from '@/components/account/AccountView';
import { PageLayout } from '../../../../components/layout/PageLayout';

export default function AdminAccountPage() {
  return (
    <PageLayout variant="admin" title="Tài khoản của tôi" description="Quản lý thông tin cá nhân và bảo mật đăng nhập.">
      {/* AccountView dùng chung với web doanh nghiệp, chỉ có màu sáng qua token: .admin-themed đổi token sang tối. */}
      <div className="admin-themed">
        <AccountView />
      </div>
    </PageLayout>
  );
}
