'use client';

import { useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { popoverMotion } from '@/lib/motion';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { Bell } from '@phosphor-icons/react';
import { useNotificationSocket } from '@/hooks/useNotificationSocket';
import { baseApi } from '@/store/api/baseApi';
import { useAppDispatch } from '@/store/hooks';
import {
  useGetNotificationsQuery,
  useGetUnreadNotificationCountQuery,
  useMarkAllNotificationsAsReadMutation,
  useMarkNotificationAsReadMutation,
  type AppNotification,
} from '@/store/api/notificationApi';
import { usePathname, useRouter } from 'next/navigation';
import { formatRelativeTime, notificationSummary, notificationTitle, notificationsBasePath } from './notificationText';

export function NotificationBell() {
  const router = useRouter();
  const t = useTranslations('common.notifications');
  const listPath = notificationsBasePath(usePathname());
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dispatch = useAppDispatch();

  // Fallback khi socket rớt/không kết nối được: vẫn có badge đúng sau tối đa 60s.
  const { data: unread } = useGetUnreadNotificationCountQuery(undefined, { pollingInterval: 60_000 });
  const { data: list, isFetching } = useGetNotificationsQuery({ limit: 10 }, { skip: !isOpen });
  const [markAsRead] = useMarkNotificationAsReadMutation();
  const [markAllAsRead] = useMarkAllNotificationsAsReadMutation();

  const localizedTitle = (notification: AppNotification) => notificationTitle(notification);

  useNotificationSocket((notification) => {
    dispatch(baseApi.util.invalidateTags([{ type: 'Notification', id: 'LIST' }, { type: 'Notification', id: 'UNREAD_COUNT' }]));
    // Biến động ví (nạp/rút/COD đối soát...) phải thấy ngay, không đợi vòng
    // poll 30s tiếp theo của WalletWidget/trang Ví — xem ghi chú trong đó.
    if (notification.type === 'WALLET_TRANSACTION') {
      dispatch(baseApi.util.invalidateTags([{ type: 'Wallet' }, { type: 'WalletTransaction' }]));
    }
    // Bấm vào toast = mở toàn văn thông báo, như bấm trong chuông.
    toast(
      (shown) => (
        <button
          type="button"
          onClick={() => {
            toast.dismiss(shown.id);
            if (!notification.read) markAsRead(notification._id);
            router.push(`${listPath}/${notification._id}`);
          }}
          className="text-left"
        >
          <span className="block font-semibold">{notificationTitle(notification)}</span>
          <span className="block text-xs text-slate-500">{t('tapForDetails')}</span>
        </button>
      ),
      { icon: <Bell size={20} weight="fill" className="text-blue-600" />, duration: 6000 },
    );
  });

  const handleToggle = () => setIsOpen((prev) => !prev);

  // Chuông chỉ có 2 dòng tóm tắt: bấm vào là mở trang chi tiết để đọc toàn văn
  // (trang đó có nút đi tiếp tới data.href nếu thông báo kèm đường dẫn).
  const handleItemClick = (notification: AppNotification) => {
    if (!notification.read) {
      markAsRead(notification._id);
    }
    setIsOpen(false);
    router.push(`${listPath}/${notification._id}`);
  };

  const localizedText = (notification: AppNotification) => notificationSummary(notification);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        className="relative w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        aria-label={t('title')}
      >
        <Bell size={20} weight={unread?.count ? 'fill' : 'regular'} />
        {!!unread?.count && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center">
            {unread.count > 99 ? '99+' : unread.count}
          </span>
        )}
      </button>

      {isOpen && <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />}
      <AnimatePresence>
        {isOpen && (
          <m.div {...popoverMotion} className="absolute right-0 mt-2 w-80 origin-top-right max-h-96 overflow-y-auto no-scrollbar rounded-xl border border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 shadow-lg z-50">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/60 dark:border-slate-800/60">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t('title')}</span>
              <button
                type="button"
                onClick={() => markAllAsRead()}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                {t('markAllRead')}
              </button>
            </div>

            {isFetching && !list ? (
              <div className="px-4 py-6 text-center text-sm text-slate-400">{t('loading')}</div>
            ) : !list?.items.length ? (
              <div className="px-4 py-6 text-center text-sm text-slate-400">{t('empty')}</div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 ">
                {list.items.map((notification) => (
                  <li key={notification._id}>
                    <button
                      type="button"
                      onClick={() => handleItemClick(notification)}
                      className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                        notification.read ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {!notification.read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                            {localizedTitle(notification)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{localizedText(notification)}</p>
                          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                            {formatRelativeTime(notification.createdAt)}
                          </p>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                router.push(listPath);
              }}
              className="sticky bottom-0 w-full border-t border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 px-4 py-2.5 text-center text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              {t('viewAll')}
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
