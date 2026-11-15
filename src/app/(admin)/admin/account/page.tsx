'use client';

import { AccountView } from '@/components/account/AccountView';
import { PageLayout } from '../../../../components/layout/PageLayout';
import { tr } from '@/i18n/runtime';

export default function AdminAccountPage() {
  return (
    <PageLayout variant="admin" title={tr('account.page.title')} description={tr('account.page.adminDescription')}>
      {/* AccountView dùng chung với web doanh nghiệp, chỉ có màu sáng qua token: .admin-themed đổi token sang tối. */}
      <div className="admin-themed">
        <AccountView />
      </div>
    </PageLayout>
  );
}
