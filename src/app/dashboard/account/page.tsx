'use client';

import { AccountView } from '@/components/account/AccountView';
import { PageLayout } from '../../../components/layout/PageLayout';
import { tr } from '@/i18n/runtime';

export default function DashboardAccountPage() {
  return (
    <PageLayout
      variant="business"
      title={tr('account.page.title')}
      description={tr('account.page.businessDescription')}
    >
      <AccountView />
    </PageLayout>
  );
}
