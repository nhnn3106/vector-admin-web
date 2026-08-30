'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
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
}

const LABELS: Record<ContactType, { title: string; icon: React.ElementType; placeholder: string; empty: string }> = {
  email: { title: 'Email', icon: Mail, placeholder: 'Nhập email mới', empty: 'Chưa có email' },
  phone: { title: 'Số điện thoại', icon: Phone, placeholder: 'Nhập số điện thoại mới', empty: 'Chưa có số điện thoại' },
};

export function ContactChangeCard({ type, currentValue, verified, onRequestChange, onConfirmChange }: ContactChangeCardProps) {
  const { title, icon: Icon, placeholder, empty } = LABELS[type];
  const [mode, setMode] = useState<'view' | 'edit' | 'otp'>('view');
  const [newValue, setNewValue] = useState('');
  const [otp, setOtp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reset = () => {
    setMode('view');
    setNewValue('');
    setOtp('');
  };

  const handleRequest = async () => {
    if (!newValue.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await onRequestChange(newValue.trim());
      toast.success(res.message || 'Đã gửi mã xác thực');
      setMode('otp');
    } catch (error: any) {
      toast.error(error?.data?.message || 'Không thể gửi mã xác thực');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirm = async () => {
    if (otp.trim().length !== 6) {
      toast.error('Mã xác thực gồm 6 chữ số');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await onConfirmChange(newValue.trim(), otp.trim());
      toast.success(res.message || `Cập nhật ${title.toLowerCase()} thành công`);
      reset();
    } catch (error: any) {
      toast.error(error?.data?.message || 'Mã xác thực không đúng hoặc đã hết hạn');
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
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-muted">{title}</p>
            <p className="mt-1 text-sm font-medium text-slate-heading truncate">{currentValue || empty}</p>
            {currentValue && (
              <span className={`mt-1 inline-flex items-center gap-1 text-xs font-medium ${verified ? 'text-emerald-600' : 'text-amber-600'}`}>
                {verified ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                {verified ? 'Đã xác thực' : 'Chưa xác thực'}
              </span>
            )}
          </div>
        </div>
        {mode === 'view' && (
          <button
            type="button"
            onClick={() => setMode('edit')}
            className="flex-shrink-0 p-2 rounded-lg text-slate-muted hover:text-primary-blue hover:bg-blue-50 transition-colors"
            title={`Đổi ${title.toLowerCase()}`}
          >
            <Pencil size={16} />
          </button>
        )}
        {mode !== 'view' && (
          <button
            type="button"
            onClick={reset}
            className="flex-shrink-0 p-2 rounded-lg text-slate-muted hover:text-red-500 hover:bg-red-50 transition-colors"
            title="Huỷ"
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
            {isSubmitting ? 'Đang gửi...' : 'Gửi mã xác thực'}
          </Button>
        </div>
      )}

      {mode === 'otp' && (
        <div className="mt-4 flex flex-col gap-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <p className="text-xs text-slate-muted">
            Mã xác thực đã được gửi tới <span className="font-medium text-slate-heading">{newValue}</span>
          </p>
          <Input
            inputMode="numeric"
            maxLength={6}
            placeholder="Nhập mã 6 chữ số"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            autoFocus
          />
          <div className="flex items-center gap-2">
            <Button type="button" onClick={handleConfirm} disabled={isSubmitting || otp.length !== 6}>
              {isSubmitting ? 'Đang xác nhận...' : 'Xác nhận'}
            </Button>
            <Button type="button" variant="ghost" onClick={handleRequest} disabled={isSubmitting}>
              Gửi lại mã
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
