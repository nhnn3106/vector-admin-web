'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { useLoginMutation, useSocialLoginMutation } from '@/features/auth/api/authApi';
import { GoogleLogin } from '@react-oauth/google';
import { jwtDecode } from 'jwt-decode';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState<{ message: string; notRegistered?: boolean; email?: string } | null>(null);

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
      setAuthNotice('Tài khoản vừa được đăng nhập ở một thiết bị khác nên phiên này đã kết thúc.');
      sessionStorage.removeItem('authNotice');
    }
  }, []);

  const [login, { isLoading, error }] = useLoginMutation();
  const [socialLogin, { isLoading: isSocialLoading }] = useSocialLoginMutation();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;

    try {
      const result = await login({ username, password }).unwrap();
      if (result && (result.status === 200 || result.status === 201 || !result.status)) {
        router.push('/dashboard');
      } else {
        console.error('Login failed with result:', result);
      }
    } catch (err) {
      console.error('Login failed:', err);
    }
  };

  const handleGoogleSuccess = async (credentialResponse: any) => {
    setGoogleError(null);
    if (!credentialResponse.credential) {
      setGoogleError({ message: 'Đăng nhập Google thất bại. Vui lòng thử lại.' });
      return;
    }
    try {
      const result = await socialLogin({
        token: credentialResponse.credential,
        provider: 'GOOGLE',
      }).unwrap();

      if (result && (!result.status || (result.status >= 200 && result.status < 300))) {
        router.push('/dashboard');
        return;
      }
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const message = (err as { data?: { message?: string } })?.data?.message;
      // 404: Google hợp lệ nhưng email chưa có tài khoản doanh nghiệp/admin — iam
      // không tự tạo tài khoản nữa, nên dẫn sang trang đăng ký với email này.
      if (status === 404) {
        let email: string | undefined;
        try {
          email = jwtDecode<{ email?: string }>(credentialResponse.credential).email;
        } catch {}
        setGoogleError({
          message: email
            ? `Email ${email} chưa có tài khoản doanh nghiệp Vector.`
            : 'Tài khoản Google này chưa có tài khoản doanh nghiệp Vector.',
          notRegistered: true,
          email,
        });
        return;
      }
      // 403 = tài khoản bị admin khoá: iam trả sẵn lý do bằng tiếng Việt.
      if (status === 403 && message) {
        setGoogleError({ message });
        return;
      }
    }
    setGoogleError({ message: 'Đăng nhập Google thất bại. Vui lòng thử lại.' });
  };

  const goToRegisterWithGoogleEmail = () => {
    // Truyền qua sessionStorage thay vì query string để email không nằm trong URL/log.
    if (googleError?.email) {
      sessionStorage.setItem('registerEmail', googleError.email);
    }
    router.push('/register-business');
  };

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-surface-paper">
      {/* Left Panel - Hidden on small screens */}
      <div className="hidden md:block flex-1 relative bg-gray-50">
        <Image
          src="/images/login_banner_no_text_v2.png"
          alt="Login Banner"
          fill
          sizes="(max-width: 768px) 100vw, 50vw"
          className="object-cover"
          priority
        />
        {/* Overlay gradient for aesthetics */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-surface-paper pointer-events-none" />
      </div>

      {/* Right Panel - Login Form */}
      <div className="flex-1 flex flex-col justify-center items-center p-4">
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
            <h1 className="text-xl font-bold text-slate-heading mt-2">Welcome Back</h1>
            <p className="text-slate-body text-xs text-center">Please enter your details to sign in.</p>
          </div>

          <div className="overflow-y-auto flex-1 no-scrollbar px-1 pb-1">
            {authNotice && (
              <div className="text-amber-700 text-sm text-center bg-amber-50 p-2 rounded-lg mb-4">
                {authNotice}
              </div>
            )}
            <form onSubmit={handleLogin} className="flex flex-col gap-4">

              <Input
                type="text"
                placeholder="Phone Number or Email"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />

              <div className="flex flex-col gap-1">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  rightAddon={
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="bg-transparent border-none cursor-pointer text-slate-muted hover:text-slate-body transition-colors text-sm font-medium"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  }
                />
                <div className="text-right mt-1">
                  <Link href="/forgot-password" className="text-[11px] font-medium text-primary-blue hover:opacity-80 transition-opacity">Forgot password?</Link>
                </div>
              </div>

              {error && (
                <div className="text-red-500 text-sm text-center bg-red-50 p-2 rounded-lg">
                  {/* 403 = tài khoản bị admin khoá: iam trả sẵn lý do bằng tiếng Việt. */}
                  {'status' in error && error.status === 403 && (error.data as { message?: string } | undefined)?.message
                    ? (error.data as { message: string }).message
                    : 'Login failed. Please check your credentials.'}
                </div>
              )}

              <Button type="submit" variant="primary" fullWidth className="mt-2 py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all" disabled={isLoading}>
                {isLoading ? 'Logging in...' : 'Log In'}
              </Button>
            </form>

            <div className="mt-6">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-300" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="bg-surface-main px-2 text-gray-500">Or continue with</span>
                </div>
              </div>

              <div className="mt-6 flex justify-center">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  // ux_mode='redirect'
                  onError={() => {
                    setGoogleError({ message: 'Đăng nhập Google thất bại. Vui lòng thử lại.' });
                  }}
                  useOneTap
                />
              </div>

              {isSocialLoading && (
                <p className="mt-3 text-center text-xs text-slate-muted">Đang đăng nhập...</p>
              )}

              {googleError && (
                <div className="mt-3 text-red-500 text-sm text-center bg-red-50 p-2 rounded-lg">
                  {googleError.message}
                  {googleError.notRegistered && (
                    <button
                      type="button"
                      onClick={goToRegisterWithGoogleEmail}
                      className="block mx-auto mt-1 text-primary-blue font-semibold hover:opacity-80 transition-opacity bg-transparent border-none cursor-pointer"
                    >
                      Đăng ký doanh nghiệp
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="mt-8 text-center text-sm text-slate-body">
              Chưa có tài khoản doanh nghiệp? <Link href="/register-business" className="text-primary-blue font-semibold hover:opacity-80 transition-opacity">Đăng ký miễn phí</Link>
            </div>

            <div className="mt-6 text-center text-[10px] text-slate-muted font-medium">
              Terms & Conditions • Privacy Notice
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
