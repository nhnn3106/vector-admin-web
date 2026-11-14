'use client';

import { FormEvent, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/Button/Button';
import { Input } from '@/components/ui/Input/Input';
import { useForgotPasswordMutation, useResetPasswordMutation } from '@/features/auth/api/authApi';
import { confirmPhoneCode, isPhoneNumber, sendPhoneCode } from '@/lib/firebasePhoneAuth';

const passwordRule = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

export default function ForgotPasswordPage() {
  const [username, setUsername] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'complete'>('request');
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [forgotPassword, { isLoading: isSending }] = useForgotPasswordMutation();
  const [resetPassword, { isLoading: isResetting }] = useResetPasswordMutation();
  const [isSendingSms, setIsSendingSms] = useState(false);
  const [isConfirmingSms, setIsConfirmingSms] = useState(false);
  // Phone numbers are verified by Firebase (it sends the SMS). Businesses and drivers no longer
  // have an email; the email branch stays only for admin accounts with a verified email.
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);
  const isPhone = isPhoneNumber(username);

  const handleRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');

    if (isPhone) {
      setIsSendingSms(true);
      try {
        phoneConfirmationRef.current = await sendPhoneCode(username);
        setMessage('We sent a verification code to your phone by SMS.');
        setStep('reset');
      } catch (error: any) {
        setErrorMessage(error?.data?.message || 'Unable to send a verification code. Please try again.');
      } finally {
        setIsSendingSms(false);
      }
      return;
    }

    try {
      await forgotPassword({ username }).unwrap();
      setMessage('If an account matches that email or phone number, we sent a verification code.');
      setStep('reset');
    } catch (error: any) {
      setErrorMessage(error?.data?.message || 'Unable to send a verification code. Please try again.');
    }
  };

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');

    if (!passwordRule.test(newPassword)) {
      setErrorMessage('Use at least 8 characters with uppercase, lowercase, a number, and a special character.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('The passwords do not match.');
      return;
    }

    try {
      if (isPhone) {
        setIsConfirmingSms(true);
        let firebaseIdToken: string;
        try {
          firebaseIdToken = await confirmPhoneCode(phoneConfirmationRef.current, otp);
        } finally {
          setIsConfirmingSms(false);
        }
        await resetPassword({ username, firebaseIdToken, newPassword }).unwrap();
      } else {
        await resetPassword({ username, otp, newPassword }).unwrap();
      }
      setMessage('Your password has been reset. You can now sign in with your new password.');
      setStep('complete');
    } catch (error: any) {
      setErrorMessage(error?.data?.message || 'Unable to reset your password. Check the verification code and try again.');
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-surface-paper">
      <div className="hidden md:block md:w-1/2 relative bg-gray-50">
        <Image src="/images/login_banner_no_text_v2.png" alt="Vector logistics" fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" priority />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-surface-paper pointer-events-none" />
      </div>
      <main className="flex min-w-0 flex-1 items-center justify-center p-4">
        <section className="w-full max-w-[440px] rounded-3xl border border-border-strong/30 bg-surface-main px-8 py-9 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="mb-7 flex flex-col items-center gap-2 text-center">
            <Image src="/images/logo.svg" alt="Vector Admin Logo" width={160} height={40} priority />
            <h1 className="mt-2 text-xl font-bold text-slate-heading">
              {step === 'request' ? 'Reset your password' : step === 'reset' ? 'Enter verification code' : 'Password reset'}
            </h1>
            <p className="text-xs text-slate-body">
              {step === 'request'
                ? 'Enter your phone number to receive a verification code by SMS.'
                : step === 'reset'
                  ? 'Enter the code we sent and choose a new password.'
                  : 'Your account is ready to use again.'}
            </p>
          </div>

          {message && <p className="mb-4 rounded-lg bg-green-50 p-3 text-center text-sm text-green-700">{message}</p>}
          {errorMessage && <p className="mb-4 rounded-lg bg-red-50 p-3 text-center text-sm text-red-600">{errorMessage}</p>}

          {step === 'request' && (
            <form onSubmit={handleRequest} className="flex flex-col gap-4">
              <Input type="text" placeholder="Phone number" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
              <Button type="submit" fullWidth disabled={isSending || isSendingSms} className="mt-2 py-3">
                {isSending || isSendingSms ? 'Sending code...' : 'Send verification code'}
              </Button>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={handleReset} className="flex flex-col gap-4">
              <Input type="text" inputMode="numeric" placeholder="Verification code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))} autoComplete="one-time-code" maxLength={6} required />
              <Input type="password" placeholder="New password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required />
              <Input type="password" placeholder="Confirm new password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required />
              <Button type="submit" fullWidth disabled={isResetting || isConfirmingSms} className="mt-2 py-3">
                {isResetting || isConfirmingSms ? 'Resetting password...' : 'Reset password'}
              </Button>
              <button type="button" onClick={() => setStep('request')} className="text-sm font-medium text-primary-blue hover:opacity-80">Use a different account</button>
            </form>
          )}

          {step === 'complete' && (
            <Link href="/login" className="flex w-full items-center justify-center rounded-xl bg-primary-blue px-6 py-3 text-[0.95rem] font-semibold text-white shadow-md transition-all hover:opacity-90">Back to sign in</Link>
          )}

          {step !== 'complete' && (
            <p className="mt-6 text-center text-sm text-slate-body">Remembered your password? <Link href="/login" className="font-semibold text-primary-blue hover:opacity-80">Sign in</Link></p>
          )}
        </section>
      </main>
    </div>
  );
}
