'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowSquareOut, Bell, CircleNotch, WarningOctagon } from '@phosphor-icons/react';
import { useGetNotificationQuery, useMarkNotificationAsReadMutation } from '../../store/api/notificationApi';
import { useLocale } from '../../i18n/LocaleProvider';
import { notificationSummary, notificationTitle, themed } from './notificationText';

/**
 * Toàn văn một thông báo. Chuông chỉ hiện 2 dòng tóm tắt; thông báo dài (vd. đổi
 * bảng giá liệt kê mọi mục cũ → mới) đọc hết ở đây. Mở trang = đã đọc.
 */
export function NotificationDetailView({
  id,
  listPath,
  allowDark = false,
}: {
  id: string;
  listPath: string;
  /** Khu admin có giao diện tối; khu doanh nghiệp thì không. */
  allowDark?: boolean;
}) {
  const { t } = useLocale();
  const router = useRouter();
  const { data: notification, isLoading, isError } = useGetNotificationQuery(id, { skip: !id });
  const [markAsRead] = useMarkNotificationAsReadMutation();

  useEffect(() => {
    if (notification && !notification.read) {
      void markAsRead(notification._id);
    }
  }, [notification, markAsRead]);

  const href = typeof notification?.data?.href === 'string' ? (notification.data.href as string) : null;
  const text = notification?.detail || (notification ? notificationSummary(notification, t) : '');

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-10">
      <div className="mx-auto max-w-3xl space-y-4">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push(listPath))}
          className={themed('flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200', allowDark)}
        >
          <ArrowLeft size={16} /> Quay lại
        </button>

        {isLoading ? (
          <div className="flex items-center gap-2 p-10 text-slate-500">
            <CircleNotch className="animate-spin" /> Đang tải thông báo…
          </div>
        ) : isError || !notification ? (
          <div className={themed('flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200', allowDark)}>
            <WarningOctagon size={22} /> Không tìm thấy thông báo này.
          </div>
        ) : (
          <article className={themed('rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 p-6 md:p-8 space-y-4', allowDark)}>
            <div className="flex items-start gap-3">
              <span className={themed('mt-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300', allowDark)}>
                <Bell size={18} weight="fill" />
              </span>
              <div className="min-w-0">
                <h1 className={themed('text-xl font-bold text-slate-900 dark:text-slate-100', allowDark)}>
                  {notificationTitle(notification, t)}
                </h1>
                <p className="mt-1 text-xs text-slate-400">{new Date(notification.createdAt).toLocaleString('vi-VN')}</p>
              </div>
            </div>
            <div className={themed('whitespace-pre-line break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200', allowDark)}>
              {text}
            </div>
            {href && (href.startsWith('/dashboard/') || href.startsWith('/admin/')) && (
              <Link
                href={href}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600"
              >
                <ArrowSquareOut size={16} /> {notification.type === 'PRICING_CHANGE' ? 'Xem bảng giá cước' : 'Mở'}
              </Link>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
