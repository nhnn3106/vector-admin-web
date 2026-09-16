'use client';

import React from 'react';
import { Building2, ShieldCheck, ShieldAlert, ShieldQuestion } from 'lucide-react';
import type { EnterpriseProfile, VerifyStatus } from '@/features/auth/types';

interface EnterpriseAddressCardProps {
  enterprise: EnterpriseProfile;
}

const VERIFY_META: Record<VerifyStatus, { label: string; className: string; icon: React.ElementType }> = {
  PENDING: { label: 'Đang chờ duyệt', className: 'bg-amber-50 text-amber-700 border-amber-200', icon: ShieldQuestion },
  APPROVED: { label: 'Đã xác minh', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: ShieldCheck },
  REJECTED: { label: 'Bị từ chối', className: 'bg-red-50 text-red-700 border-red-200', icon: ShieldAlert },
};

export function EnterpriseAddressCard({ enterprise }: EnterpriseAddressCardProps) {
  const verifyMeta = VERIFY_META[enterprise.verifyStatus];
  const VerifyIcon = verifyMeta.icon;

  return (
    <div className="bg-surface-main rounded-2xl border border-border-strong/60 p-5">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center flex-shrink-0">
          <Building2 size={18} className="text-slate-body" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-muted">Hồ sơ doanh nghiệp</p>
            <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full border ${verifyMeta.className}`}>
              <VerifyIcon size={13} />
              {verifyMeta.label}
            </span>
          </div>
          <p className="mt-1 text-sm font-bold text-slate-heading">{enterprise.companyLegalName}</p>
          <p className="text-xs text-slate-muted mt-0.5">MST: {enterprise.taxCode}</p>
        </div>
      </div>

      <p className="mt-4 text-xs text-slate-muted">
        Tên công ty và mã số thuế đã qua duyệt KYC nên không thể tự đổi. Địa chỉ lấy hàng quản lý ở sổ địa chỉ bên dưới — đặt một địa chỉ làm mặc định để tự điền khi tạo đơn.
      </p>
    </div>
  );
}
