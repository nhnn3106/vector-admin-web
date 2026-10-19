'use client';

import React, { useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import toast from 'react-hot-toast';
import { Camera, Pencil, Check, X, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  useGetMeQuery,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useRequestEmailChangeMutation,
  useConfirmEmailChangeMutation,
  useRequestPhoneChangeMutation,
  useConfirmPhoneChangeMutation,
  useConfirmPhoneVerificationMutation,
} from '@/features/auth/api/authApi';
import { confirmPhoneCode, sendPhoneCode } from '@/lib/firebasePhoneAuth';
import { useAppDispatch } from '@/store/hooks';
import { logout } from '@/features/auth/store/authSlice';
import { uploadAvatar } from '@/lib/uploadAvatar';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { ContactChangeCard } from './ContactChangeCard';
import { EnterpriseAddressCard } from './EnterpriseAddressCard';
import { SavedAddressBookCard } from './SavedAddressBookCard';
import { MembershipTierCard } from './MembershipTierCard';

const STATUS_META: Record<string, { label: string; className: string }> = {
  ACTIVE: { label: 'Hoạt động', className: 'bg-emerald-50 text-emerald-700' },
  LOCKED: { label: 'Đang khoá', className: 'bg-red-50 text-red-700' },
};

const ROLE_LABELS: Record<string, string> = {
  BUSINESS: 'Doanh nghiệp',
  SUPER_ADMIN: 'Quản trị viên',
  DISPATCHER: 'Điều phối viên',
  DRIVER: 'Tài xế',
};

export function AccountView() {
  const { data, isLoading } = useGetMeQuery();
  const [updateProfile] = useUpdateProfileMutation();
  const [changePassword, { isLoading: isChangingPassword }] = useChangePasswordMutation();
  const [requestEmailChange] = useRequestEmailChangeMutation();
  const [confirmEmailChange] = useConfirmEmailChangeMutation();
  const [requestPhoneChange] = useRequestPhoneChangeMutation();
  const [confirmPhoneChange] = useConfirmPhoneChangeMutation();
  const [confirmPhoneVerification] = useConfirmPhoneVerificationMutation();
  // Mã SMS do Firebase gửi; giữ phiên chờ nhập mã giữa bước gửi và bước xác nhận.
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);

  const dispatch = useAppDispatch();
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);

  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const profile = data?.data;

  if (isLoading || !profile) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-muted py-12 justify-center">
        <Loader2 size={16} className="animate-spin" /> Đang tải hồ sơ...
      </div>
    );
  }

  const initials = (profile.displayName || profile.email || profile.phoneNumber || '?').trim().charAt(0).toUpperCase();

  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn một tệp ảnh');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ảnh đại diện tối đa 5MB');
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const fileUrl = await uploadAvatar(file, profile.id);
      await updateProfile({ avatarUrl: fileUrl }).unwrap();
      toast.success('Đã cập nhật ảnh đại diện');
    } catch (error: any) {
      toast.error(error?.data?.message || error?.message || 'Không thể cập nhật ảnh đại diện');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const startEditName = () => {
    setNameDraft(profile.displayName || '');
    setIsEditingName(true);
  };

  const handleSaveName = async () => {
    const trimmed = nameDraft.trim();
    if (trimmed.length < 2) {
      toast.error('Tên hiển thị cần ít nhất 2 ký tự');
      return;
    }
    setIsSavingName(true);
    try {
      await updateProfile({ displayName: trimmed }).unwrap();
      toast.success('Đã cập nhật tên hiển thị');
      setIsEditingName(false);
    } catch (error: any) {
      toast.error(error?.data?.message || 'Không thể cập nhật tên hiển thị');
    } finally {
      setIsSavingName(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('Mật khẩu mới không khớp');
      return;
    }
    try {
      const res = await changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      }).unwrap();
      toast.success(res.message || 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => {
        dispatch(logout());
        router.replace('/login');
      }, 1200);
    } catch (error: any) {
      toast.error(error?.data?.message || 'Không thể đổi mật khẩu');
    }
  };

  const statusMeta = STATUS_META[profile.status] || { label: profile.status, className: 'bg-slate-100 text-slate-600' };
  const canChangePassword = profile.loginType === 'LOCAL';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start max-w-6xl mx-auto">
      {/* Left column: identity + password */}
      <div className="flex flex-col gap-6">
      {/* Avatar + identity */}
      <div className="bg-surface-main rounded-2xl border border-border-strong/60 p-5">
        <div className="flex items-center gap-4">
          <div className="relative flex-shrink-0">
            <button
              type="button"
              onClick={handleAvatarClick}
              disabled={isUploadingAvatar}
              className="relative w-20 h-20 rounded-full overflow-hidden bg-primary-blue/10 flex items-center justify-center group"
              title="Đổi ảnh đại diện"
            >
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <span className="text-2xl font-bold text-primary-blue">{initials}</span>
              )}
              <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                {isUploadingAvatar ? <Loader2 size={20} className="text-white animate-spin" /> : <Camera size={20} className="text-white" />}
              </span>
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
          </div>

          <div className="min-w-0 flex-1">
            {isEditingName ? (
              <div className="flex items-center gap-2">
                <Input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  autoFocus
                  className="max-w-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  disabled={isSavingName}
                  className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors"
                >
                  <Check size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingName(false)}
                  disabled={isSavingName}
                  className="p-2 rounded-lg text-slate-muted hover:bg-slate-100 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-heading truncate">{profile.displayName || 'Chưa đặt tên'}</h2>
                <button
                  type="button"
                  onClick={startEditName}
                  className="p-1.5 rounded-lg text-slate-muted hover:text-primary-blue hover:bg-blue-50 transition-colors"
                  title="Đổi tên hiển thị"
                >
                  <Pencil size={14} />
                </button>
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className={`text-xs font-medium px-2 py-1 rounded-full ${statusMeta.className}`}>{statusMeta.label}</span>
              {profile.roles.map((role) => (
                <span key={role} className="text-xs font-medium px-2 py-1 rounded-full bg-slate-100 text-slate-600">
                  {ROLE_LABELS[role] || role}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Change password */}
      <div className="bg-surface-main rounded-2xl border border-border-strong/60 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-muted">Đổi mật khẩu</p>
        {!canChangePassword ? (
          <p className="mt-3 text-sm text-slate-muted">
            Tài khoản đăng nhập bằng mạng xã hội nên không thể đổi mật khẩu tại đây.
          </p>
        ) : (
          <form onSubmit={handleChangePassword} className="mt-3 flex flex-col gap-3">
            <Input
              type="password"
              placeholder="Mật khẩu hiện tại"
              value={passwordForm.currentPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
              required
            />
            <Input
              type="password"
              placeholder="Mật khẩu mới"
              value={passwordForm.newPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
              required
            />
            <Input
              type="password"
              placeholder="Xác nhận mật khẩu mới"
              value={passwordForm.confirmPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              required
            />
            <p className="text-xs text-slate-muted -mt-1">
              Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.
            </p>
            <Button type="submit" disabled={isChangingPassword} className="self-start">
              {isChangingPassword ? 'Đang xử lý...' : 'Đổi mật khẩu'}
            </Button>
          </form>
        )}
      </div>
      </div>

      {/* Right column: contact info + enterprise */}
      <div className="flex flex-col gap-6">
        {/* Tài xế và doanh nghiệp không dùng email (2026-10-17); chỉ admin còn đăng nhập bằng email. */}
        {!profile.roles.includes('BUSINESS') && (
          <ContactChangeCard
            type="email"
            currentValue={profile.email}
            verified={profile.emailVerified}
            onRequestChange={(newEmail) => requestEmailChange({ newEmail }).unwrap()}
            onConfirmChange={(newEmail, otp) => confirmEmailChange({ newEmail, otp }).unwrap()}
          />
        )}
        <ContactChangeCard
          type="phone"
          currentValue={profile.phoneNumber}
          verified={profile.phoneVerified}
          onRequestChange={async (newPhoneNumber) => {
            // Backend kiểm số mới chưa ai dùng trước, tránh tốn SMS cho số không hợp lệ.
            await requestPhoneChange({ newPhoneNumber }).unwrap();
            phoneConfirmationRef.current = await sendPhoneCode(newPhoneNumber);
            return { status: 200, message: 'Đã gửi mã xác thực qua SMS' };
          }}
          onConfirmChange={async (_newPhoneNumber, otp) => {
            const firebaseIdToken = await confirmPhoneCode(phoneConfirmationRef.current, otp);
            return confirmPhoneChange({ firebaseIdToken }).unwrap();
          }}
          onRequestVerify={async () => {
            phoneConfirmationRef.current = await sendPhoneCode(profile.phoneNumber!);
            return { status: 200, message: 'Đã gửi mã xác thực qua SMS' };
          }}
          onConfirmVerify={async (otp) => {
            const firebaseIdToken = await confirmPhoneCode(phoneConfirmationRef.current, otp);
            return confirmPhoneVerification({ firebaseIdToken }).unwrap();
          }}
        />

        {/* Membership tier (business only) */}
        {profile.enterpriseProfile && <MembershipTierCard />}

        {/* Enterprise profile (business only) */}
        {profile.enterpriseProfile && <EnterpriseAddressCard enterprise={profile.enterpriseProfile} />}

        {/* Saved address book — for businesses to quick-pick when creating orders */}
        {profile.enterpriseProfile && <SavedAddressBookCard />}
      </div>
    </div>
  );
}
