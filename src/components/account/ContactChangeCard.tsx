'use client';

import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { Mail, Phone, CheckCircle2, AlertCircle, Pencil, X } from 'lucide-react';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';

type ContactType = 'email' | 'phone';

interface ContactChangeCardProps {
  type: ContactType;
  currentValue: string | null;
  verified: boolean;
  onRequestChange: (newValue: string) => Promise<{ status: number; message: string }>;
  onConfirmChange: (newValue: string, otp: string) => Promise<{ status: number; message: string }>;
  /** Xác minh giá trị HIỆN TẠI (chưa xác thực). Không truyền thì không hiện nút "Xác minh". */
  onRequestVerify?: () => Promise<{ status: number; message: string }>;
  onConfirmVerify?: (otp: string) => Promise<{ status: number; message: string }>;
}

// Chờ giữa 2 lần gửi lại mã SMS (Firebase cũng tự chặn khi gửi dồn dập).
const RESEND_COOLDOWN_SECONDS = 60;

// Chữ của từng loại nằm ở messages `account.contact.<type>`.
const ICONS: Record<ContactType, React.ElementType> = { email: Mail, phone: Phone };

export function ContactChangeCard({
  type,
  currentValue,
  verified,
  onRequestChange,
  onConfirmChange,
  onRequestVerify,
  onConfirmVerify,
}: ContactChangeCardProps) {
  const t = useTranslations('account.contact');
  const Icon = ICONS[type];
  const title = t(`${type}.title`);
  const placeholder = t(`${type}.placeholder`);
  const empty = t(`${type}.empty`);
  const [mode, setMode] = useState<'view' | 'edit' | 'otp' | 'verify'>('view');
  const [newValue, setNewValue] = useState('');
  const [otp, setOtp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const canVerify = !!currentValue && !verified && !!onRequestVerify && !!onConfirmVerify;

  const reset = () => {
    setMode('view');
    setNewValue('');
    setOtp('');
  };

  const handleRequestVerify = async () => {
    if (!onRequestVerify) return;
    setIsSubmitting(true);
    try {
      const res = await onRequestVerify();
      toast.success(res.message || t('codeSent'));
      setOtp('');
      setMode('verify');
      setResendIn(RESEND_COOLDOWN_SECONDS);
    } catch (error: any) {
      toast.error(error?.data?.message || t('sendFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmVerify = async () => {
    if (!onConfirmVerify) return;
    if (otp.trim().length !== 6) {
      toast.error(t('codeLength'));
      return;
    }
    setIsSubmitting(true);
    try {
      await onConfirmVerify(otp.trim());
      toast.success(t(`${type}.verified`));
      reset();
    } catch (error: any) {
      toast.error(error?.data?.message || t('codeInvalid'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequest = async () => {
    if (!newValue.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await onRequestChange(newValue.trim());
      toast.success(res.message || t('codeSent'));
      setMode('otp');
    } catch (error: any) {
      toast.error(error?.data?.message || t('sendFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirm = async () => {
    if (otp.trim().length !== 6) {
      toast.error(t('codeLength'));
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await onConfirmChange(newValue.trim(), otp.trim());
      toast.success(res.message || t(`${type}.updated`));
      reset();
    } catch (error: any) {
      toast.error(error?.data?.message || t('codeInvalid'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-main rounded-2xl border border-border-strong/60 p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center flex-shrink-0">
            <Icon size={18} className="text-slate-body" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-muted">{title}</p>
            <p className="mt-1 text-sm font-medium text-slate-heading truncate">{currentValue || empty}</p>
            {currentValue && (
              <span className={`mt-1 inline-flex items-center gap-1 text-xs font-medium ${verified ? 'text-emerald-600' : 'text-amber-600'}`}>
                {verified ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                {verified ? t('statusVerified') : t('statusUnverified')}
              </span>
            )}
            {canVerify && mode === 'view' && (
              <button
                type="button"
                onClick={handleRequestVerify}
                disabled={isSubmitting}
                className="ml-2 text-xs font-semibold text-primary-blue hover:underline disabled:opacity-50"
              >
                {isSubmitting ? t('sendingCode') : t('verifyNow')}
              </button>
            )}
          </div>
        </div>
        {mode === 'view' && (
          <button
            type="button"
            onClick={() => setMode('edit')}
            className="flex-shrink-0 p-2 rounded-lg text-slate-muted hover:text-primary-blue hover:bg-slate-100 transition-colors"
            title={t(`${type}.change`)}
          >
            <Pencil size={16} />
          </button>
        )}
        {mode !== 'view' && (
          <button
            type="button"
            onClick={reset}
            className="flex-shrink-0 p-2 rounded-lg text-slate-muted hover:text-red-500 hover:bg-slate-50 transition-colors border border-slate-200"
            title={t('cancel')}
          >
            <X size={16} />
          </button>
        )}
      </div>

      {mode === 'edit' && (
        <div className="mt-4 flex flex-col gap-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <Input
            type={type === 'email' ? 'email' : 'tel'}
            placeholder={placeholder}
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            autoFocus
          />
          <Button type="button" onClick={handleRequest} disabled={isSubmitting || !newValue.trim()} className="self-start">
            {isSubmitting ? t('sending') : t('sendCode')}
          </Button>
        </div>
      )}

      {mode === 'verify' && (
        <div className="mt-4 flex flex-col gap-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <p className="text-xs text-slate-muted">
            {t.rich('codeSentTo', { target: currentValue ?? '', strong: (chunks) => <span className="font-medium text-slate-heading">{chunks}</span> })}
          </p>
          <Input
            inputMode="numeric"
            maxLength={6}
            placeholder={t('codePlaceholder')}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            autoFocus
          />
          <div className="flex items-center gap-2">
            <Button type="button" onClick={handleConfirmVerify} disabled={isSubmitting || otp.length !== 6}>
              {isSubmitting ? t('confirming') : t('confirm')}
            </Button>
            <Button type="button" variant="ghost" onClick={handleRequestVerify} disabled={isSubmitting || resendIn > 0}>
              {resendIn > 0 ? t('resendIn', { seconds: resendIn }) : t('resend')}
            </Button>
          </div>
        </div>
      )}

      {mode === 'otp' && (
        <div className="mt-4 flex flex-col gap-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <p className="text-xs text-slate-muted">
            {t.rich('codeSentTo', { target: newValue, strong: (chunks) => <span className="font-medium text-slate-heading">{chunks}</span> })}
          </p>
          <Input
            inputMode="numeric"
            maxLength={6}
            placeholder={t('codePlaceholder')}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            autoFocus
          />
          <div className="flex items-center gap-2">
            <Button type="button" onClick={handleConfirm} disabled={isSubmitting || otp.length !== 6}>
              {isSubmitting ? t('confirming') : t('confirm')}
            </Button>
            <Button type="button" variant="ghost" onClick={handleRequest} disabled={isSubmitting}>
              {t("resend")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
