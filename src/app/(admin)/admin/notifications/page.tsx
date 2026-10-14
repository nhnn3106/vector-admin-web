'use client';

import { NotificationListView } from '../../../../components/notifications/NotificationListView';

export default function AdminNotificationsPage() {
  return <NotificationListView basePath="/admin/notifications" allowDark />;
}
