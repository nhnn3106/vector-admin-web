'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { useSocialLoginMutation } from '@/features/auth/api/authApi';
import { jwtDecode } from 'jwt-decode';

export default function CompleteProfilePage() {
  const router = useRouter();
  const [googleToken, setGoogleToken] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');

  const { isAuthenticated } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (isAuthenticated) {
      router.push('/');
    }
  }, [isAuthenticated, router]);

  useEffect(() => {
    // Retrieve token from session storage
    const token = sessionStorage.getItem('google_token');
    if (!token) {
      // If no token is found, redirect back to login
      router.push('/login');
      return;
    }

    setGoogleToken(token);

    try {
      // Decode JWT to get user info (email)
      const decoded: any = jwtDecode(token);
      if (decoded.email) {
        setEmail(decoded.email);
      }
    } catch (err) {
      console.error('Invalid token', err);
    }
  }, [router]);

  const [socialLogin, { isLoading, error }] = useSocialLoginMutation();

  const handleCompleteLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber || !googleToken) return;

    try {
      const result = await socialLogin({
        token: googleToken,
        provider: 'GOOGLE',
        phoneNumber
      }).unwrap();

      if (result && (!result.status || (result.status >= 200 && result.status < 300))) {
        // Clear token after successful login
        sessionStorage.removeItem('google_token');
        router.push('/');
      } else {
        console.error('Social Login failed with result:', result);
      }
    } catch (err) {
      console.error('Social Login failed:', err);
    }
  };

  return (
    <div className="flex min-h-screen w-screen bg-surface-paper">
      <div className="hidden md:block flex-1 relative bg-gray-50">
        <Image
          src="/images/login_banner.png"
          alt="Complete Profile Banner"
          fill
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-surface-paper pointer-events-none" />
      </div>

      <div className="flex-1 flex flex-col justify-center items-center p-8">
        <div className="w-full max-w-[440px] px-8 py-10 bg-surface-main rounded-2xl shadow-xl">
          <div className="flex flex-col items-center justify-center mb-10 gap-3">
            <Image
              src="/images/logo.svg"
              alt="Vector Admin Logo"
              width={200}
              height={50}
              className="object-contain"
              priority
            />
            <h1 className="text-2xl font-bold text-slate-heading">Almost There!</h1>
            <p className="text-slate-body text-sm text-center">Please provide your phone number to complete your profile.</p>
          </div>

          <form onSubmit={handleCompleteLogin} className="flex flex-col gap-6">
            <Input
              type="email"
              placeholder="Email Address"
              value={email}
              readOnly
              disabled
              className="bg-gray-100 text-gray-500 cursor-not-allowed"
            />

            <Input
              type="tel"
              placeholder="Phone Number"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              required
            />

            {error && (
              <div className="text-red-500 text-sm text-center bg-red-50 p-2 rounded-lg">
                Authentication failed. Please check your information and try again.
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth className="mt-2 py-3.5" disabled={isLoading}>
              {isLoading ? 'Completing...' : 'Complete Login'}
            </Button>
          </form>

        </div>
      </div>
    </div>
  );
}
