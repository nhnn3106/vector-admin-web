'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '@/config/api';
import type { AppNotification } from '@/store/api/notificationApi';

/** Ket noi realtime toi notification-service de cap nhat chuong thong bao ngay khi co su kien moi. */
export function useNotificationSocket(onNotification: (notification: AppNotification) => void) {
  const onNotificationRef = useRef(onNotification);
  onNotificationRef.current = onNotification;

  useEffect(() => {
    const readToken = () => (typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null);
    if (!readToken()) return;

    const socket: Socket = io(API_CONFIG.gatewayUrl, {
      path: API_CONFIG.notificationSocketPath,
      // Callback thay vì object tĩnh: mỗi lần (re)connect đọc lại token mới
      // nhất, tránh giữ mãi access token cũ sau khi baseApi/authFetch refresh.
      auth: (callback) => callback({ token: readToken() }),
      transports: ['websocket'],
      autoConnect: false,
    });

    socket.on('connect', () => {
      console.log('[WS] Connected to notification-service');
    });
    socket.on('connect_error', (error: Error) => {
      console.warn(`[WS] notification-service từ chối kết nối: ${error.message}`);
    });
    socket.on('notification.created', (data: AppNotification) => {
      onNotificationRef.current(data);
    });

    const connectTimer = window.setTimeout(() => socket.connect(), 0);

    // Chrome đóng cứng WebSocket khi trang vào bfcache (back/forward); component
    // không unmount nên phải tự bắt pageshow để nối lại. connect() no-op nếu
    // socket đã kết nối rồi nên gọi lại thoải mái.
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        console.log('[WS] Trang phục hồi từ bfcache, kết nối lại notification-service');
        socket.connect();
      }
    };
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.clearTimeout(connectTimer);
      window.removeEventListener('pageshow', handlePageShow);
      socket.disconnect();
    };
  }, []);
}
