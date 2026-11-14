'use client';

import { FormEvent, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/Button/Button';
import { Input } from '@/components/ui/Input/Input';
import { useForgotPasswordMutation, useResetPasswordMutation } from '@/features/auth/api/authApi';
import { confirmPhoneCode, isPhoneNumber, sendPhoneCode } from '@/lib/firebasePhoneAuth';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/i18n/LocaleSwitcher';

const passwordRule = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

type NoticeKey = 'smsSent' | 'codeSent' | 'resetDone';

export default function ForgotPasswordPage() {
  const t = useTranslations('auth.forgot');
  const [username, setUsername] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'complete'>('request');
  // Lưu khoá thay vì chuỗi để đổi ngôn ngữ giữa chừng vẫn hiện đúng thông báo.
  const [message, setMessage] = useState<NoticeKey | null>(null);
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
        setMessage('smsSent');
        setStep('reset');
      } catch (error: any) {
        setErrorMessage(error?.data?.message || t('error.sendFailed'));
      } finally {
        setIsSendingSms(false);
      }
      return;
    }

    try {
      await forgotPassword({ username }).unwrap();
      setMessage('codeSent');
      setStep('reset');
    } catch (error: any) {
      setErrorMessage(error?.data?.message || t('error.sendFailed'));
    }
  };

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');

    if (!passwordRule.test(newPassword)) {
      setErrorMessage(t('error.passwordRule'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage(t('error.passwordMismatch'));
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
      setMessage('resetDone');
      setStep('complete');
    } catch (error: any) {
      setErrorMessage(error?.data?.message || t('error.resetFailed'));
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-surface-paper">
      <div className="hidden md:block md:w-1/2 relative bg-gray-50">
        <Image src="/images/login_banner_no_text_v2.png" alt="" fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" priority />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-surface-paper pointer-events-none" />
      </div>
      <main className="relative flex min-w-0 flex-1 items-center justify-center p-4">
        <LocaleSwitcher tone="light" className="absolute right-4 top-4" />
        <section className="w-full max-w-[440px] rounded-3xl border border-border-strong/30 bg-surface-main px-8 py-9 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="mb-7 flex flex-col items-center gap-2 text-center">
            <Image src="/images/logo.svg" alt="Vector Admin Logo" width={160} height={40} priority />
            <h1 className="mt-2 text-xl font-bold text-slate-heading">
              {t(`step.${step}.title`)}
            </h1>
            <p className="text-xs text-slate-body">
              {t(`step.${step}.subtitle`)}
            </p>
          </div>

          {message && <p className="mb-4 rounded-lg bg-white p-3 text-center text-sm text-green-700 border border-slate-200">{t(`notice.${message}`)}</p>}
          {errorMessage && <p className="mb-4 rounded-lg bg-white p-3 text-center text-sm text-red-700 border border-slate-200">{errorMessage}</p>}

          {step === 'request' && (
            <form onSubmit={handleRequest} className="flex flex-col gap-4">
              <Input type="text" placeholder={t('phone')} value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
              <Button type="submit" fullWidth disabled={isSending || isSendingSms} className="mt-2 py-3">
                {isSending || isSendingSms ? t('sending') : t('send')}
              </Button>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={handleReset} className="flex flex-col gap-4">
              <Input type="text" inputMode="numeric" placeholder={t('code')} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))} autoComplete="one-time-code" maxLength={6} required />
              <Input type="password" placeholder={t('newPassword')} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required />
              <Input type="password" placeholder={t('confirmPassword')} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required />
              <Button type="submit" fullWidth disabled={isResetting || isConfirmingSms} className="mt-2 py-3">
                {isResetting || isConfirmingSms ? t('resetting') : t('reset')}
              </Button>
              <button type="button" onClick={() => setStep('request')} className="text-sm font-medium text-primary-blue hover:opacity-80">{t('differentAccount')}</button>
            </form>
          )}

          {step === 'complete' && (
            <Link href="/login" className="flex w-full items-center justify-center rounded-xl bg-primary-blue px-6 py-3 text-[0.95rem] font-semibold text-white shadow-md transition hover:opacity-90">{t('backToSignIn')}</Link>
          )}

          {step !== 'complete' && (
            <p className="mt-6 text-center text-sm text-slate-body">{t('remembered')} <Link href="/login" className="font-semibold text-primary-blue hover:opacity-80">{t('signIn')}</Link></p>
          )}
        </section>
      </main>
    </div>
  );
}
