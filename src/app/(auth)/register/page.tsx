'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { useRegisterMutation } from '@/features/auth/api/authApi';

export default function RegisterPage() {
  const router = useRouter();
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const { isAuthenticated, isRoleSelected } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (isAuthenticated) {
      if (isRoleSelected) {
        router.push('/');
      } else {
        router.push('/choose-role');
      }
    }
  }, [isAuthenticated, isRoleSelected, router]);

  const [register, { isLoading, error }] = useRegisterMutation();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber || !password) return;
    try {
      const result = await register({ 
        phoneNumber, 
        email: email || undefined, 
        password, 
        displayName: '' 
      }).unwrap();
      
      if (result && (!result.status || (result.status >= 200 && result.status < 300))) {
        // Since register now logs in the user, redirect to choose-role page
        router.push('/choose-role');
      } else {
        console.error('Register failed with result:', result);
      }
    } catch (err) {
      console.error('Register failed:', err);
    }
  };

  return (
    <div className="flex min-h-screen w-screen bg-surface-paper">
      <div className="hidden md:block flex-1 relative bg-gray-50">
        <Image
          src="/images/login_banner.png"
          alt="Register Banner"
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
              src="/images/logo.svg"
              alt="Vector Admin Logo"
              width={200}
              height={50}
              className="object-contain"
              priority
            />
            <h1 className="text-2xl font-bold text-slate-heading">Create Account</h1>
            <p className="text-slate-body text-sm text-center">Join Vector Admin to manage your logistics easily.</p>
          </div>

          <form onSubmit={handleRegister} className="flex flex-col gap-5">
            <Input
              type="tel"
              placeholder="Phone Number"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              required
            />

            <Input
              type="email"
              placeholder="Email Address (Optional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
            </div>

            {error && (
              <div className="text-red-500 text-sm text-center bg-red-50 p-2 rounded-lg">
                Registration failed. Please check your information.
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth className="mt-2 py-3.5" disabled={isLoading}>
              {isLoading ? 'Creating Account...' : 'Sign Up'}
            </Button>
          </form>

          <div className="mt-8 text-center text-sm text-slate-body">
            Already have an account? <Link href="/login" className="text-primary-blue font-semibold hover:opacity-80 transition-opacity">Log In</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
