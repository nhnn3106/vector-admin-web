'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button/Button';
import { Building2, Truck } from 'lucide-react';
import { authApi } from '@/features/auth/api/authApi';
import { useDispatch, useSelector } from 'react-redux';
import { setRoleSelected } from '@/features/auth/store/authSlice';
import { RootState } from '@/store/store';

export default function ChooseRolePage() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { isAuthenticated, isRoleSelected } = useSelector((state: RootState) => state.auth);
  
  const [selectedRole, setSelectedRole] = useState<'business' | 'driver' | null>(null);
  const [setRole, { isLoading }] = authApi.useSetRoleMutation();

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
    } else if (isRoleSelected) {
      router.push('/');
    }
  }, [isAuthenticated, isRoleSelected, router]);

  const handleContinue = async () => {
    if (!selectedRole) return;
    
    try {
      const result = await setRole({ role: selectedRole }).unwrap();
      if (result && (result.status === 200 || result.status === 201 || !result.status)) {
        if (selectedRole === 'driver') {
          router.push('/driver-setup');
        } else {
          router.push('/');
        }
      } else {
        console.error('Failed to set role:', result);
      }
    } catch (error: any) {
      console.error('Failed to set role:', error);
      if (error?.data?.message === 'Role already selected' || error?.status === 400) {
        dispatch(setRoleSelected(true));
        if (selectedRole === 'driver') {
          router.push('/driver-setup');
        } else {
          router.push('/');
        }
      }
    }
  };

  return (
    <div className="flex min-h-screen w-screen bg-surface-paper items-center justify-center p-4">
      <div className="w-full max-w-[600px] px-8 py-10 bg-surface-main rounded-2xl shadow-xl flex flex-col items-center">
        <div className="mb-8 text-center">
          <Image
            src="/images/logo.svg"
            alt="Vector Admin Logo"
            width={160}
            height={40}
            className="object-contain mx-auto mb-6"
            priority
          />
          <h1 className="text-2xl font-bold text-slate-heading">Choose Your Role</h1>
          <p className="text-slate-body text-sm mt-2">How will you be using Vector Admin?</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 w-full mb-8">
          {/* Business Role Card */}
          <div 
            onClick={() => setSelectedRole('business')}
            className={`cursor-pointer rounded-xl border-2 p-6 flex flex-col items-center text-center transition-all ${
              selectedRole === 'business' 
                ? 'border-primary-blue bg-primary-blue/5' 
                : 'border-slate-divider hover:border-primary-blue/50'
            }`}
          >
            <div className={`p-4 rounded-full mb-4 ${selectedRole === 'business' ? 'bg-primary-blue text-white' : 'bg-slate-50 text-slate-muted'}`}>
              <Building2 size={32} />
            </div>
            <h3 className="font-semibold text-slate-heading mb-2">Business</h3>
            <p className="text-xs text-slate-body">I want to manage logistics, track shipments, and oversee operations.</p>
          </div>

          {/* Driver Role Card */}
          <div 
            onClick={() => setSelectedRole('driver')}
            className={`cursor-pointer rounded-xl border-2 p-6 flex flex-col items-center text-center transition-all ${
              selectedRole === 'driver' 
                ? 'border-primary-blue bg-primary-blue/5' 
                : 'border-slate-divider hover:border-primary-blue/50'
            }`}
          >
            <div className={`p-4 rounded-full mb-4 ${selectedRole === 'driver' ? 'bg-primary-blue text-white' : 'bg-slate-50 text-slate-muted'}`}>
              <Truck size={32} />
            </div>
            <h3 className="font-semibold text-slate-heading mb-2">Driver</h3>
            <p className="text-xs text-slate-body">I want to accept delivery requests, manage routes, and update statuses.</p>
          </div>
        </div>

        <Button 
          variant="primary" 
          fullWidth 
          className="py-3.5" 
          disabled={!selectedRole || isLoading}
          onClick={handleContinue}
        >
          {isLoading ? 'Setting up...' : 'Continue'}
        </Button>
      </div>
    </div>
  );
}
