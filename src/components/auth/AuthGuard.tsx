'use client';

import React, { useEffect, useState } from 'react';
import { jwtDecode } from 'jwt-decode';
import { useTranslations } from 'next-intl';

type AccessTokenClaims = {
  sub?: string;
  exp?: number;
  roles?: string[];
};

type GuardState = 'checking' | 'allowed' | 'denied';

/**
 * Chặn ở tầng giao diện: chưa đăng nhập thì về trang đăng nhập, sai vai trò thì
 * về đúng khu vực của mình.
 *
 * Đây chỉ là hàng rào trải nghiệm — quyền thật do api-gateway và filter JWT của
 * từng service quyết định. Đọc vai trò từ chính token thay vì gọi `/auth/me` để
 * không chớp nội dung của trang trong lúc chờ API trả lời.
 */
export function AuthGuard({
  children,
  roles,
}: {
  children: React.ReactNode;
  /** Bỏ trống nghĩa là chỉ cần đăng nhập, không ràng buộc vai trò. */
  roles?: string[];
}) {
  const t = useTranslations('common.authGuard');
  const [state, setState] = useState<GuardState>('checking');

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      window.location.href = '/login';
      return;
    }

    let claims: AccessTokenClaims;
    try {
      claims = jwtDecode<AccessTokenClaims>(token);
    } catch {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      window.location.href = '/login';
      return;
    }

    if (claims.exp && claims.exp * 1000 <= Date.now()) {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      window.location.href = '/login';
      return;
    }

    if (!roles?.length) {
      setState('allowed');
      return;
    }

    const granted = (claims.roles ?? []).map((role) => role.replace(/^ROLE_/, ''));
    if (granted.some((role) => roles.includes(role))) {
      setState('allowed');
      return;
    }

    // Sai khu vực chứ không phải chưa đăng nhập: đưa về nơi họ có quyền vào.
    setState('denied');
    const surface = process.env.NEXT_PUBLIC_VECTOR_WEB_SURFACE;
    if (granted.includes('SUPER_ADMIN') && surface !== 'business') {
      window.location.href = '/admin';
    } else if (granted.includes('BUSINESS') && surface !== 'admin') {
      window.location.href = '/dashboard';
    } else {
      // Khu vực của tài khoản không có trên cổng này (proxy.ts sẽ đẩy ngược lại) hoặc
      // không có vai trò phù hợp: xoá phiên để /login không tự chuyển tiếp, tránh vòng lặp.
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      if (granted.includes('SUPER_ADMIN') || granted.includes('BUSINESS')) {
        sessionStorage.setItem('authNotice', 'wrong-surface');
      } else if (granted.includes('DRIVER')) {
        // Tài xế không có khu vực nào trên web: phải báo rõ, nếu không người dùng
        // tưởng nút đăng nhập bị hỏng vì cứ quay lại /login.
        sessionStorage.setItem('authNotice', 'driver-account');
      } else {
        sessionStorage.setItem('authNotice', 'no-access');
      }
      window.location.href = '/login';
    }
  }, [roles]);

  if (state !== 'allowed') {
    return (
      <div className="h-screen w-screen flex items-center justify-center text-sm text-slate-500">
        {state === 'denied' ? t('redirecting') : t('checkingSession')}
      </div>
    );
  }

  return <>{children}</>;
}
