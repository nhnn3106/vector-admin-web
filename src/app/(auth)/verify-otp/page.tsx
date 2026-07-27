'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { useVerifyEmailOtpMutation, useVerifyPhoneOtpMutation } from '@/features/auth/api/authApi';

export default function VerifyOtpPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const target = searchParams.get('target') || ''; // Email or Phone from URL
  const registerToken = searchParams.get('token') || ''; // From email verification or social login
  
  const [otp, setOtp] = useState('');
  const [verifyEmailOtp, { isLoading: isEmailLoading, error: emailError }] = useVerifyEmailOtpMutation();
  const [verifyPhoneOtp, { isLoading: isPhoneLoading, error: phoneError }] = useVerifyPhoneOtpMutation();

  useEffect(() => {
    if (!target) {
      router.push('/register');
    }
  }, [target, router]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || !target) return;
    
    try {
      const isEmail = target.includes('@');
      if (isEmail) {
        const result = await verifyEmailOtp({ target, otp }).unwrap();
        if (result && (result.status === 200 || result.status === 201 || !result.status)) {
           router.push(`/link-phone?token=${encodeURIComponent(result.data)}`);
        } else {
           console.error('Email OTP verification failed:', result);
        }
      } else {
        const payload: any = { target, otp };
        if (registerToken) {
          payload.registerToken = registerToken;
        }
        const result = await verifyPhoneOtp(payload).unwrap();
        if (result && (result.status === 200 || result.status === 201 || !result.status)) {
           router.push('/');
        } else {
           console.error('Phone OTP verification failed:', result);
        }
      }
    } catch (err) {
      console.error('OTP Verification failed:', err);
    }
  };

  const isLoading = isEmailLoading || isPhoneLoading;
  const error = emailError || phoneError;

  return (
    <div className="flex min-h-screen w-screen bg-surface-paper">
      <div className="hidden md:block flex-1 relative bg-gray-50">
        <Image
          src="/images/login_banner.png"
          alt="Verify OTP Banner"
          fill
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-surface-paper pointer-events-none" />
      </div>

      <div className="flex-1 flex flex-col justify-center items-center p-8">
        <div className="w-full max-w-[440px] px-8 py-10 bg-surface-main rounded-2xl shadow-xl">
          <div className="flex flex-col items-center justify-center mb-8 gap-3">
            <Image
              src="/images/logo.png"
              alt="Vector Admin Logo"
              width={200}
              height={50}
              className="object-contain"
              priority
            />
            <h1 className="text-2xl font-bold text-slate-heading">Verify OTP</h1>
            <p className="text-slate-body text-sm text-center">
              Please enter the OTP sent to <span className="font-semibold text-slate-heading">{target}</span>
            </p>
          </div>

          <form onSubmit={handleVerify} className="flex flex-col gap-6">
            <Input
              type="text"
              placeholder="Enter OTP (e.g. 123456)"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              required
              maxLength={6}
              className="text-center text-xl tracking-[0.5em]"
            />

            {error && (
              <div className="text-red-500 text-sm text-center bg-red-50 p-2 rounded-lg">
                Verification failed. Invalid or expired OTP.
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth className="mt-2 py-3.5" disabled={isLoading}>
              {isLoading ? 'Verifying...' : 'Verify & Login'}
            </Button>
          </form>

          <div className="mt-8 text-center text-sm text-slate-body">
            Didn't receive the code? <button type="button" className="text-primary-blue font-semibold hover:opacity-80 transition-opacity">Resend OTP</button>
          </div>
        </div>
      </div>
    </div>
  );
}
