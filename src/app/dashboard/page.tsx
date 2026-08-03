'use client';

import React, { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store/store';
import { useRouter } from 'next/navigation';
import { logout } from '@/features/auth/store/authSlice';
import { useLogoutApiMutation, useGetMeQuery } from '@/features/auth/api/authApi';

export default function DashboardPage() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { isAuthenticated, accessToken, refreshToken } = useSelector((state: RootState) => state.auth);
  const [logoutApi] = useLogoutApiMutation();
  const [testLog, setTestLog] = useState<string>('');

  const { data: userData, isLoading: isUserLoading } = useGetMeQuery(undefined, {
    skip: !isAuthenticated,
  });

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }

    if (userData?.data) {
      const user = userData.data;
      const isDriver = user?.roles?.some((r: any) => r.name === 'ROLE_DRIVER') || user?.role === 'ROLE_DRIVER' || user?.roles?.includes('ROLE_DRIVER');
      const isDriverSetupCompleted = user?.driverStatus === 'ACTIVE' || user?.driverStatus === 'PENDING_APPROVAL' || user?.isOnboarded === true;
      
      if (isDriver && !isDriverSetupCompleted) {
        router.push('/driver-setup');
      }
    }
  }, [isAuthenticated, userData, router]);

  const handleLogout = async () => {
    if (refreshToken) {
      await logoutApi({ refreshToken });
    } else {
      dispatch(logout());
    }
    router.push('/login');
  };

  const handleTestApi = async () => {
    setTestLog('Testing protected API /api/v1/auth/me...');
    try {
      const res = await fetch('/api/v1/auth/me', {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });
      const data = await res.json().catch(() => null);
      
      setTestLog(prev => prev + `\nStatus: ${res.status}\nData: ${JSON.stringify(data, null, 2)}`);
      
      if (res.status === 401) {
        setTestLog(prev => prev + '\n\nReceived 401 Unauthorized. If you implemented RTK Query baseQueryWithReauth correctly, it should intercept this and send a refresh token request automatically.');
      }
    } catch (err: any) {
      setTestLog(prev => prev + `\nError: ${err.message}`);
    }
  };

  if (!isAuthenticated) return null;

  if (isUserLoading) {
    return (
      <div className="min-h-screen w-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary-blue border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-body text-sm font-medium">Đang tải thông tin tài khoản...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8 flex flex-col items-center">
      <div className="max-w-[800px] w-full bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
        <div className="flex justify-between items-center mb-8 border-b border-gray-100 pb-4">
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <button 
            onClick={handleLogout}
            className="px-4 py-2 bg-red-50 text-red-600 hover:bg-red-100 font-medium rounded-lg transition-colors"
          >
            Đăng xuất
          </button>
        </div>

        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg mb-8">
          <h2 className="font-bold">Đã đăng nhập vào dashboard thành công! 🎉</h2>
          <p className="text-sm mt-1">Đây là trang bảo mật. Bạn chỉ xem được trang này nếu đã đăng nhập.</p>
        </div>

        <div className="space-y-4 mb-8">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Access Token</label>
            <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 font-mono text-xs break-all text-gray-600">
              {accessToken || 'None'}
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Refresh Token</label>
            <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 font-mono text-xs break-all text-gray-600">
              {refreshToken || 'None'}
            </div>
          </div>
        </div>

        <div className="border-t border-gray-100 pt-6">
          <h3 className="font-bold text-gray-800 mb-4">Test Refresh Token Flow</h3>
          <p className="text-sm text-gray-600 mb-4">
            Để test refresh token:
            <br/>1. Xóa một vài ký tự trong chuỗi <strong>accessToken</strong> ở tab Application (Local Storage) để làm nó bị sai (invalid).
            <br/>2. Load lại trang này. (Không được xóa hẳn accessToken vì Redux cần nó để biết bạn đã đăng nhập)
            <br/>3. Bấm nút bên dưới. API sẽ trả về 401 và kích hoạt luồng Refresh Token.
          </p>
          <button 
            onClick={handleTestApi}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors shadow-sm"
          >
            Gọi API bảo mật (Test Token)
          </button>

          {testLog && (
            <div className="mt-4 bg-gray-900 text-green-400 p-4 rounded-lg font-mono text-xs whitespace-pre-wrap max-h-60 overflow-y-auto">
              {testLog}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
