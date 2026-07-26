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
    <div className="flex min-h-screen w-screen bg-[var(--bg-primary)]">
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
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[var(--bg-primary)] pointer-events-none" />
      </div>

      {/* Right Panel - Login Form */}
      <div className="flex-1 flex flex-col justify-center items-center p-8">
        <div className="w-full max-w-[440px] px-8 py-10 bg-[var(--bg-secondary)] rounded-xl shadow-[var(--shadow-md)]">
          
          {/* Header */}
          <div className="flex items-center justify-center mb-10">
            <Image 
              src="/images/logo.png" 
              alt="Vector Admin Logo" 
              width={200} 
              height={50} 
              className="object-contain"
              priority
            />
          </div>

          <form onSubmit={handleLogin} className="flex flex-col gap-5">
            
            <Input 
              type="text" 
              placeholder="Phone number or email"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              leftAddon={<span className="text-[0.9rem] font-medium cursor-pointer">Việt Nam ⌄</span>}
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
                    className="bg-transparent border-none cursor-pointer text-[var(--text-secondary)] hover:text-foreground transition-colors"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                }
              />
              <div className="text-right">
                <a href="#" className="text-[0.85rem] text-[var(--accent-primary)] hover:text-[var(--accent-hover)] transition-colors">Forgot password?</a>
              </div>
            </div>

            {error && (
              <div className="text-red-500 text-sm text-center">
                Login failed. Please check your credentials.
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth className="mt-2 py-3.5" disabled={isLoading}>
              {isLoading ? 'Logging in...' : 'Log In'}
            </Button>
          </form>

          {/* Divider */}
          <div className="flex items-center my-6 text-[var(--text-tertiary)]">
            <div className="flex-1 h-px bg-[var(--border-strong)]" />
            <span className="px-4 text-sm">Or</span>
            <div className="flex-1 h-px bg-[var(--border-strong)]" />
          </div>

          {/* Social Logins */}
          <div className="flex flex-col gap-4">
            <Button variant="outline" fullWidth className="flex gap-3 py-3">
              <span className="text-[#1877F2] font-bold">f</span> Continue with Facebook
            </Button>
            <Button variant="outline" fullWidth className="flex gap-3 py-3">
              <span className="text-[#DB4437] font-bold">G</span> Continue with Google
            </Button>
          </div>

          <div className="mt-8 text-center text-sm text-[var(--text-secondary)]">
            New to Vector Admin? <a href="#" className="text-[var(--accent-primary)] font-semibold hover:text-[var(--accent-hover)] transition-colors">Create a free account</a>
          </div>

          <div className="mt-6 text-center text-xs text-[var(--text-tertiary)]">
            Terms & Conditions • Privacy Notice
          </div>
        </div>
      </div>
    </div>
  );
}
