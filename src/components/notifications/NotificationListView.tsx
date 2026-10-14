'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, CircleNotch } from '@phosphor-icons/react';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsAsReadMutation,
} from '../../store/api/notificationApi';
import { useLocale } from '../../i18n/LocaleProvider';
import { formatRelativeTime, notificationSummary, notificationTitle, themed } from './notificationText';

const PAGE_SIZE = 20;

/** Mọi thông báo của người đang đăng nhập, mới nhất trước; bấm một dòng để đọc toàn văn. */
export function NotificationListView({ basePath, allowDark = false }: { basePath: string; allowDark?: boolean }) {
  const { t } = useLocale();
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching } = useGetNotificationsQuery({ page, limit: PAGE_SIZE });
  const [markAllAsRead] = useMarkAllNotificationsAsReadMutation();
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-10">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className={themed('flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-slate-100', allowDark)}>
            <Bell className="text-blue-500" /> Thông báo
          </h1>
          <button
            type="button"
            onClick={() => markAllAsRead()}
            className={themed('text-sm font-medium text-blue-600 hover:underline dark:text-blue-400', allowDark)}
          >
            Đánh dấu tất cả đã đọc
          </button>
        </div>

        <div className={themed('rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 overflow-hidden', allowDark)}>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-slate-500">
              <CircleNotch className="animate-spin" /> Đang tải…
            </div>
          ) : !data?.items.length ? (
            <p className="p-10 text-center text-sm text-slate-400">Chưa có thông báo nào.</p>
          ) : (
            <ul className={themed('divide-y divide-slate-100 dark:divide-slate-800', allowDark)}>
              {data.items.map((notification) => (
                <li key={notification._id}>
                  <Link
                    href={`${basePath}/${notification._id}`}
                    className={themed(`flex items-start gap-3 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      notification.read ? 'opacity-60' : ''
                    }`, allowDark)}
                  >
                    <span
                      className={`mt-2 h-2 w-2 flex-shrink-0 rounded-full ${notification.read ? 'bg-transparent' : 'bg-blue-500'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className={themed('font-semibold text-slate-800 dark:text-slate-100', allowDark)}>{notificationTitle(notification, t)}</p>
                      <p className={themed('mt-0.5 line-clamp-2 text-sm text-slate-500 dark:text-slate-400', allowDark)}>
                        {notificationSummary(notification, t)}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">{formatRelativeTime(notification.createdAt)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 text-sm">
            <button
              type="button"
              disabled={page <= 1 || isFetching}
              onClick={() => setPage((current) => current - 1)}
              className={themed('rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700', allowDark)}
            >
              Trang trước
            </button>
            <span className="text-slate-500">
              {page}/{totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || isFetching}
              onClick={() => setPage((current) => current + 1)}
              className={themed('rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700', allowDark)}
            >
              Trang sau
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
