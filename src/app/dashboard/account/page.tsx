'use client';

import { AccountView } from '@/components/account/AccountView';
import { PageLayout } from '../../../components/layout/PageLayout';

export default function DashboardAccountPage() {
  return (
    <PageLayout
      variant="business"
      title="Tài khoản của tôi"
      description="Quản lý thông tin cá nhân, liên hệ và hồ sơ doanh nghiệp."
    >
      <AccountView />
    </PageLayout>
  );
}
