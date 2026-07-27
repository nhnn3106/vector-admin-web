'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { useRegisterPhoneMutation } from '@/features/auth/api/authApi';

export default function LinkPhonePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [registerPhone, { isLoading, error }] = useRegisterPhoneMutation();

  useEffect(() => {
    if (!token) {
      router.push('/login');
    }
  }, [token, router]);

  const handleLinkPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber || !password || !displayName) return;

    try {
      // Step 1: Request OTP for this phone number
      const result = await registerPhone({ phoneNumber, password, displayName }).unwrap();
      
      if (result && (!result.status || (result.status >= 200 && result.status < 300))) {
        // Step 2: Redirect to verify-otp and pass BOTH target (phone) AND the original registerToken
        router.push(`/verify-otp?target=${encodeURIComponent(phoneNumber)}&token=${encodeURIComponent(token)}`);
      } else {
        console.error('Phone linking failed:', result);
      }
    } catch (err) {
      console.error('Phone linking failed:', err);
    }
  };

  return (
    <div className="flex min-h-screen w-screen bg-surface-paper">
      <div className="hidden md:block flex-1 relative bg-gray-50">
        <Image
          src="/images/login_banner.png"
          alt="Link Phone Banner"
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
            <h1 className="text-2xl font-bold text-slate-heading">Link Phone Number</h1>
            <p className="text-slate-body text-sm text-center">
              A phone number is required to complete your account setup.
            </p>
          </div>

          <form onSubmit={handleLinkPhone} className="flex flex-col gap-5">
            <Input
              type="text"
              placeholder="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />

            <Input
              type="text"
              placeholder="Phone Number"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              required
              leftAddon={<span className="text-[0.9rem] font-medium cursor-pointer text-slate-heading">VN ⌄</span>}
            />

            <div className="flex flex-col gap-2">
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
                    className="bg-transparent border-none cursor-pointer text-slate-muted hover:text-slate-body transition-colors"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                }
              />
              <div className="text-xs text-slate-muted">Set a password for your account.</div>
            </div>

            {error && (
              <div className="text-red-500 text-sm text-center bg-red-50 p-2 rounded-lg">
                Failed to request OTP. Phone number might be invalid or already in use.
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth className="mt-2 py-3.5" disabled={isLoading}>
              {isLoading ? 'Sending OTP...' : 'Send OTP'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
