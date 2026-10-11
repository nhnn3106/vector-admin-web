'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Building2, ShieldCheck, ShieldAlert, ShieldQuestion, Upload, Loader2 } from 'lucide-react';
import type { EnterpriseProfile, VerifyStatus } from '../../features/auth/types';
import { useResubmitEnterpriseMutation } from '../../features/auth/api/authApi';
import { API_CONFIG } from '../../config/api';
import { authFetch } from '../../lib/authFetch';
import { Input } from '../ui/Input/Input';
import { Button } from '../ui/Button/Button';

interface EnterpriseAddressCardProps {
  enterprise: EnterpriseProfile;
}

const VERIFY_META: Record<VerifyStatus, { label: string; className: string; icon: React.ElementType }> = {
  PENDING: { label: 'Đang chờ duyệt', className: 'bg-amber-50 text-amber-700 border-amber-200', icon: ShieldQuestion },
  APPROVED: { label: 'Đã xác minh', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: ShieldCheck },
  REJECTED: { label: 'Bị từ chối', className: 'bg-red-50 text-red-700 border-red-200', icon: ShieldAlert },
};

/** Tải PDF giấy phép lên S3 qua presigned URL (cần đăng nhập). */
async function uploadBusinessLicense(file: File): Promise<string> {
  const query = new URLSearchParams({ fileName: `license-${Date.now()}.pdf`, contentType: 'application/pdf' });
  const presignRes = await authFetch(`${API_CONFIG.apiBaseUrl}/v1/upload/enterprise/business-license/presigned-url?${query.toString()}`);
  if (!presignRes.ok) throw new Error('Không thể tạo đường dẫn tải giấy phép lên.');
  const { uploadUrl, fileUrl } = await presignRes.json();
  const uploadRes = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': 'application/pdf' } });
  if (!uploadRes.ok) throw new Error('Tải giấy phép lên thất bại.');
  return fileUrl as string;
}

export function EnterpriseAddressCard({ enterprise }: EnterpriseAddressCardProps) {
  const verifyMeta = VERIFY_META[enterprise.verifyStatus];
  const VerifyIcon = verifyMeta.icon;
  const isRejected = enterprise.verifyStatus === 'REJECTED';

  const [resubmitEnterprise] = useResubmitEnterpriseMutation();
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [companyLegalName, setCompanyLegalName] = useState(enterprise.companyLegalName);
  const [taxCode, setTaxCode] = useState(enterprise.taxCode);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);

  const handleResubmit = async () => {
    if (!licenseFile) {
      toast.error('Vui lòng chọn file PDF giấy phép kinh doanh');
      return;
    }
    if (licenseFile.type !== 'application/pdf') {
      toast.error('Giấy phép kinh doanh phải là file PDF');
      return;
    }
    if (!/^\d{10}(-\d{3})?$/.test(taxCode.trim())) {
      toast.error('Mã số thuế gồm 10 số, có thể kèm -xxx cho chi nhánh');
      return;
    }
    setIsResubmitting(true);
    try {
      const businessLicenseUrl = await uploadBusinessLicense(licenseFile);
      await resubmitEnterprise({
        businessLicenseUrl,
        companyLegalName: companyLegalName.trim(),
        taxCode: taxCode.trim(),
      }).unwrap();
      toast.success('Đã nộp lại hồ sơ, vui lòng chờ duyệt');
      setShowForm(false);
    } catch (error: any) {
      toast.error(error?.data?.message || error?.message || 'Không thể nộp lại hồ sơ');
    } finally {
      setIsResubmitting(false);
    }
  };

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

      {enterprise.verifyStatus === 'PENDING' && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Hồ sơ đang chờ đội ngũ Vector xét duyệt. Bạn chỉ có thể tạo đơn sau khi hồ sơ được duyệt.
        </p>
      )}

      {isRejected && (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
            <p className="text-xs font-semibold text-red-700">Lý do từ chối</p>
            <p className="mt-0.5 text-sm text-red-800">{enterprise.rejectReason || 'Không có lý do cụ thể.'}</p>
          </div>
          {!showForm ? (
            <Button type="button" onClick={() => setShowForm(true)} className="self-start">
              Nộp lại hồ sơ
            </Button>
          ) : (
            <div className="flex flex-col gap-3">
              <Input value={companyLegalName} onChange={(e) => setCompanyLegalName(e.target.value)} placeholder="Tên pháp lý" />
              <Input value={taxCode} onChange={(e) => setTaxCode(e.target.value)} placeholder="Mã số thuế" />
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border-strong px-3 py-2.5 text-sm text-slate-body hover:bg-slate-50">
                <Upload size={16} />
                <span className="truncate">{licenseFile ? licenseFile.name : 'Chọn file PDF giấy phép kinh doanh'}</span>
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => setLicenseFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <div className="flex gap-2">
                <Button type="button" onClick={handleResubmit} disabled={isResubmitting}>
                  {isResubmitting ? (
                    <span className="flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Đang gửi...</span>
                  ) : 'Gửi lại hồ sơ'}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setShowForm(false)} disabled={isResubmitting}>
                  Huỷ
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="mt-4 text-xs text-slate-muted">
        {enterprise.verifyStatus === 'APPROVED'
          ? 'Tên công ty và mã số thuế đã qua duyệt KYC nên không thể tự đổi. '
          : ''}
        Địa chỉ lấy hàng quản lý ở sổ địa chỉ bên dưới — đặt một địa chỉ làm mặc định để tự điền khi tạo đơn.
      </p>
    </div>
  );
}
