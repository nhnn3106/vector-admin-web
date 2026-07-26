'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { useLoginMutation } from '@/features/auth/api/authApi';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [login, { isLoading, error }] = useLoginMutation();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;
    try {
      const result = await login({ username, password }).unwrap();
      console.log('Login success:', result);
      // Handle navigation or global state updates here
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
              src="/images/logo.png"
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
              placeholder="Phone number or email"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              leftAddon={<span className="text-[0.9rem] font-medium cursor-pointer text-slate-heading">Việt Nam ⌄</span>}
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

          {/* Divider */}
          <div className="flex items-center my-8 text-slate-muted">
            <div className="flex-1 h-px bg-border-strong" />
            <span className="px-4 text-sm font-medium">Or</span>
            <div className="flex-1 h-px bg-border-strong" />
          </div>

          {/* Social Logins */}
          <div className="flex flex-col gap-4">
            <Button variant="outline" fullWidth className="flex gap-3 py-3 items-center justify-center">
              <span className="text-[#1877F2] font-bold text-lg">f</span> <span className="text-slate-body font-medium">Continue with Facebook</span>
            </Button>
            <Button variant="outline" fullWidth className="flex gap-3 py-3 items-center justify-center">
              <span className="text-[#DB4437] font-bold text-lg">G</span> <span className="text-slate-body font-medium">Continue with Google</span>
            </Button>
          </div>

          <div className="mt-8 text-center text-sm text-slate-body">
            New to Vector Admin? <a href="#" className="text-primary-blue font-semibold hover:opacity-80 transition-opacity">Create a free account</a>
          </div>

          <div className="mt-6 text-center text-xs text-slate-muted font-medium">
            Terms & Conditions • Privacy Notice
          </div>
        </div>
      </div>
    </div>
  );
}
