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

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const { isAuthenticated } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (isAuthenticated) {
      router.push('/');
    }
  }, [isAuthenticated, router]);

  const [login, { isLoading, error }] = useLoginMutation();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;
    try {
      const result = await login({ username, password }).unwrap();
      if (result && (result.status === 200 || result.status === 201 || !result.status)) {
        router.push('/');
      } else {
        console.error('Login failed with result:', result);
      }
    } catch (err) {
      console.error('Login failed:', err);
    }
  };

  return (
    <div className="flex min-h-screen w-screen bg-surface-paper">
      {/* Left Panel - Hidden on small screens */}
      <div className="hidden md:block flex-1 relative bg-gray-50">
        <Image
          src="/images/login_banner.png"
          alt="Login Banner"
          fill
          className="object-cover"
          priority
        />
        {/* Overlay gradient for aesthetics */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-surface-paper pointer-events-none" />
      </div>

      {/* Right Panel - Login Form */}
      <div className="flex-1 flex flex-col justify-center items-center p-8">
        <div className="w-full max-w-[440px] px-8 py-10 bg-surface-main rounded-2xl shadow-xl">

          {/* Header */}
          <div className="flex flex-col items-center justify-center mb-10 gap-3">
            <Image
              src="/images/logo.svg"
              alt="Vector Admin Logo"
              width={200}
              height={50}
              className="object-contain"
              priority
            />
            <h1 className="text-2xl font-bold text-slate-heading">Welcome Back</h1>
            <p className="text-slate-body text-sm text-center">Please enter your details to sign in.</p>
          </div>

          <form onSubmit={handleLogin} className="flex flex-col gap-6">

            <Input
              type="text"
              placeholder="Email address"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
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
              <div className="text-right mt-1">
                <a href="#" className="text-[0.85rem] font-medium text-primary-blue hover:opacity-80 transition-opacity">Forgot password?</a>
              </div>
            </div>

            {error && (
              <div className="text-red-500 text-sm text-center bg-red-50 p-2 rounded-lg">
                Login failed. Please check your credentials.
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth className="mt-2 py-3.5" disabled={isLoading}>
              {isLoading ? 'Logging in...' : 'Log In'}
            </Button>
          </form>

          <div className="mt-8 text-center text-sm text-slate-body">
            New to Vector Admin? <Link href="/register" className="text-primary-blue font-semibold hover:opacity-80 transition-opacity">Create a free account</Link>
          </div>

          <div className="mt-6 text-center text-xs text-slate-muted font-medium">
            Terms & Conditions • Privacy Notice
          </div>
        </div>
      </div>
    </div>
  );
}
