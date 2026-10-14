'use client';

import { useParams } from 'next/navigation';
import { NotificationDetailView } from '../../../../../components/notifications/NotificationDetailView';

export default function AdminNotificationDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <NotificationDetailView id={id} listPath="/admin/notifications" allowDark />;
}
