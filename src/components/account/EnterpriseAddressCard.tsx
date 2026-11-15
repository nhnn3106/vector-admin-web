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
import { tr } from '@/i18n/runtime';

interface EnterpriseAddressCardProps {
  enterprise: EnterpriseProfile;
}

const VERIFY_META: Record<VerifyStatus, { label: string; className: string; icon: React.ElementType }> = {
  PENDING: { label: tr('account.enterprise.status.PENDING'), className: 'bg-white text-amber-700 border-slate-200', icon: ShieldQuestion },
  APPROVED: { label: tr('account.enterprise.status.APPROVED'), className: 'bg-white text-emerald-700 border-slate-200', icon: ShieldCheck },
  REJECTED: { label: tr('account.enterprise.status.REJECTED'), className: 'bg-white text-red-700 border-slate-200', icon: ShieldAlert },
};

/** Tải PDF giấy phép lên S3 qua presigned URL (cần đăng nhập). */
async function uploadBusinessLicense(file: File): Promise<string> {
  const query = new URLSearchParams({ fileName: `license-${Date.now()}.pdf`, contentType: 'application/pdf' });
  const presignRes = await authFetch(`${API_CONFIG.apiBaseUrl}/v1/upload/enterprise/business-license/presigned-url?${query.toString()}`);
  if (!presignRes.ok) throw new Error(tr('account.enterprise.presignFailed'));
  const { uploadUrl, fileUrl } = await presignRes.json();
  const uploadRes = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': 'application/pdf' } });
  if (!uploadRes.ok) throw new Error(tr('account.enterprise.uploadFailed'));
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
      toast.error(tr('account.enterprise.pickPdf'));
      return;
    }
    if (licenseFile.type !== 'application/pdf') {
      toast.error(tr('account.enterprise.mustBePdf'));
      return;
    }
    if (!/^\d{10}(-\d{3})?$/.test(taxCode.trim())) {
      toast.error(tr('account.enterprise.taxCodeFormat'));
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
      toast.success(tr('account.enterprise.resubmitted'));
      setShowForm(false);
    } catch (error: any) {
      toast.error(error?.data?.message || error?.message || tr('account.enterprise.resubmitFailed'));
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
            <p className="text-xs font-semibold text-slate-muted">{tr('account.enterprise.title')}</p>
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
        <p className="mt-4 rounded-lg bg-white px-3 py-2 text-xs text-amber-800 border border-slate-200">
          {tr('account.enterprise.pendingNote')}
        </p>
      )}

      {isRejected && (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <p className="text-xs font-semibold text-red-700">{tr('account.enterprise.rejectReason')}</p>
            <p className="mt-0.5 text-sm text-red-800">{enterprise.rejectReason || tr('account.enterprise.noReason')}</p>
          </div>
          {!showForm ? (
            <Button type="button" onClick={() => setShowForm(true)} className="self-start">
              {tr('account.enterprise.resubmit')}
            </Button>
          ) : (
            <div className="flex flex-col gap-3">
              <Input value={companyLegalName} onChange={(e) => setCompanyLegalName(e.target.value)} placeholder={tr('account.enterprise.legalName')} />
              <Input value={taxCode} onChange={(e) => setTaxCode(e.target.value)} placeholder={tr('account.enterprise.taxCode')} />
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border-strong px-3 py-2.5 text-sm text-slate-body hover:bg-slate-50">
                <Upload size={16} />
                <span className="truncate">{licenseFile ? licenseFile.name : tr('account.enterprise.choosePdf')}</span>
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
                    <span className="flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> {tr('account.enterprise.sending')}</span>
                  ) : tr('account.enterprise.send')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setShowForm(false)} disabled={isResubmitting}>
                  {tr('common.actions.cancel')}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="mt-4 text-xs text-slate-muted">
        {enterprise.verifyStatus === 'APPROVED'
          ? tr('account.enterprise.lockedNote')
          : ''}
        {tr('account.enterprise.addressNote')}
      </p>
    </div>
  );
}
