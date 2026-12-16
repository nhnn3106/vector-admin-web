'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { useLoginMutation } from '@/features/auth/api/authApi';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/i18n/LocaleSwitcher';

export default function LoginPage() {
  const router = useRouter();
  const t = useTranslations('auth.login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const { isAuthenticated, isRoleSelected } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (isAuthenticated) {
      router.push('/dashboard');
    }
  }, [isAuthenticated, router]);

  // Bị đưa về đây do session vừa bị thu hồi (đăng nhập ở thiết bị khác) —
  // xem baseApi.ts/authFetch.ts. sessionStorage vì chỉ cần hiện đúng 1 lần.
  useEffect(() => {
    const notice = sessionStorage.getItem('authNotice');
    if (notice === 'session-revoked') {
      setAuthNotice(t('notice.sessionRevoked'));
      sessionStorage.removeItem('authNotice');
    } else if (notice === 'wrong-surface') {
      setAuthNotice(
        process.env.NEXT_PUBLIC_VECTOR_WEB_SURFACE === 'admin'
          ? t('notice.wrongSurfaceAdmin')
          : t('notice.wrongSurfaceBusiness'),
      );
      sessionStorage.removeItem('authNotice');
    } else if (notice === 'driver-account') {
      setAuthNotice(t('notice.driverAccount'));
      sessionStorage.removeItem('authNotice');
    } else if (notice === 'no-access') {
      setAuthNotice(t('notice.noAccess'));
      sessionStorage.removeItem('authNotice');
    }
    // Chỉ đọc thông báo một lần lúc vào trang; đổi ngôn ngữ không đọc lại sessionStorage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [login, { isLoading, error }] = useLoginMutation();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;

    try {
      // Cổng cố định (admin / doanh nghiệp) thì để iam chặn sai vai trò trước khi tạo phiên.
      // Không đặt surface (chạy local một cổng cho cả hai) thì AuthGuard lo như cũ.
      const surface = process.env.NEXT_PUBLIC_VECTOR_WEB_SURFACE;
      const requiredRole = surface === 'admin' ? 'SUPER_ADMIN' : surface === 'business' ? 'BUSINESS' : undefined;
      const result = await login({ username, password, requiredRole }).unwrap();
      if (result && (result.status === 200 || result.status === 201 || !result.status)) {
        router.push('/dashboard');
      } else {
        console.error('Login failed with result:', result);
      }
    } catch (err) {
      console.error('Login failed:', err);
    }
  };

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-surface-paper">
      {/* Banner làm nền phủ toàn màn hình (ẩn trên màn nhỏ) để form nằm giữa trang. */}
      <div className="hidden md:block absolute inset-0 bg-gray-50">
        <Image
          src="/images/login_banner_no_text_v2.png"
          alt=""
          fill
          sizes="100vw"
          className="object-cover"
          priority
        />
        {/* Lớp phủ trắng nhạt để thẻ form nổi lên khỏi ảnh nền */}
        <div className="absolute inset-0 bg-white/40 pointer-events-none" />
      </div>

      {/* Login Form — căn giữa cả chiều ngang lẫn dọc */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col justify-center items-center p-4">
        <LocaleSwitcher tone="light" className="absolute right-4 top-4" />
        <div className="w-full max-w-[440px] px-8 py-8 bg-surface-main rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-border-strong/30 flex flex-col max-h-full">

          {/* Header */}
          <div className="flex flex-col items-center justify-center mb-6 gap-2">
            <Image
              src="/images/logo.svg"
              alt="Vector Admin Logo"
              width={160}
              height={40}
              className="object-contain"
              priority
            />
            <h1 className="text-xl font-bold text-slate-heading mt-2">{t('title')}</h1>
            <p className="text-slate-body text-xs text-center">{t('subtitle')}</p>
          </div>

          <div className="overflow-y-auto flex-1 no-scrollbar px-1 pb-1">
            {authNotice && (
              <div className="text-amber-700 text-sm text-center bg-white p-2 rounded-lg mb-4 border border-slate-200">
                {authNotice}
              </div>
            )}
            <form onSubmit={handleLogin} className="flex flex-col gap-4">

              <Input
                type="text"
                placeholder={t('phone')}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />

              <div className="flex flex-col gap-1">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder={t('password')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  rightAddon={
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="bg-transparent border-none cursor-pointer text-slate-muted hover:text-slate-body transition-colors text-sm font-medium"
                    >
                      {showPassword ? t('hidePassword') : t('showPassword')}
                    </button>
                  }
                />
                <div className="text-right mt-1">
                  <Link href="/forgot-password" className="text-[11px] font-medium text-primary-blue hover:opacity-80 transition-opacity">{t('forgotPassword')}</Link>
                </div>
              </div>

              {error && (
                <div className="text-red-700 text-sm text-center bg-white p-2 rounded-lg border border-slate-200">
                  {/* 403 = tài khoản bị admin khoá: iam trả sẵn lý do bằng tiếng Việt. */}
                  {'status' in error && error.status === 403 && (error.data as { message?: string } | undefined)?.message
                    ? (error.data as { message: string }).message
                    : t('failed')}
                </div>
              )}

              <Button type="submit" variant="primary" fullWidth className="mt-2 py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition" disabled={isLoading}>
                {isLoading ? t('submitting') : t('submit')}
              </Button>
            </form>

            <div className="mt-8 text-center text-sm text-slate-body">
              {t('noAccount')} <Link href="/register-business" className="text-primary-blue font-semibold hover:opacity-80 transition-opacity">{t('registerFree')}</Link>
            </div>

            <div className="mt-6 text-center text-[11px] text-slate-muted font-medium">
              {t('legal')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
