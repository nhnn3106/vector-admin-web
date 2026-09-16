'use client';

import { useRef, useEffect } from 'react';
import { Provider } from 'react-redux';
import { makeStore, AppStore } from './store';
import { restoreAuth } from '@/features/auth/store/authSlice';
import { authApi } from '@/features/auth/api/authApi';

const REFRESH_TOKEN_REFRESH_BUFFER_MS = 60_000;

export default function StoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const storeRef = useRef<AppStore | null>(null);
  if (!storeRef.current) {
    // Create the store instance the first time this renders
    storeRef.current = makeStore();
  }

  useEffect(() => {
    const store = storeRef.current;
    if (!store) return;

    store.dispatch(restoreAuth());

    // Phiên vừa khôi phục từ localStorage: nếu refreshToken sắp hết hạn
    // (< 1 phút), xin ngay một cặp token mới thay vì đợi request tiếp theo
    // gặp 401 rồi mới rotate.
    const { auth } = store.getState();
    if (
      auth.refreshToken &&
      auth.refreshTokenExpiresAt &&
      auth.refreshTokenExpiresAt - Date.now() <= REFRESH_TOKEN_REFRESH_BUFFER_MS
    ) {
      store.dispatch(authApi.endpoints.refresh.initiate({ refreshToken: auth.refreshToken }));
    }
  }, []);

  return <Provider store={storeRef.current}>{children}</Provider>;
}
