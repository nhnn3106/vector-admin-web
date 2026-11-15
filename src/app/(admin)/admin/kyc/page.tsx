'use client';

import { PageLayout } from '../../../../components/layout/PageLayout';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetKycDriversQuery,
  useGetKycEnterprisesQuery,
  useVerifyKycDriverMutation,
  useVerifyKycEnterpriseMutation,
} from '@/store/api/iamApi';
import { Check, X, Eye, User, Buildings, IdentificationCard, Truck, ArrowSquareOut } from '@phosphor-icons/react';
import toast from 'react-hot-toast';
import type { VerifyStatus } from '../../../../types/iam';
import { documentExpiryStatus, type DocumentExpiryStatus } from '../../../../lib/documentExpiry';

const STATUS_META: Record<VerifyStatus, { label: string; filterLabel: string; className: string }> = {
  PENDING: { label: tr('adminKyc.status.PENDING'), filterLabel: tr('adminKyc.status.PENDING'), className: 'bg-white border-slate-200 text-amber-700 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400' },
  APPROVED: { label: tr('adminKyc.status.APPROVED'), filterLabel: tr('adminKyc.status.APPROVED'), className: 'bg-white border-slate-200 text-emerald-700 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400' },
  REJECTED: { label: tr('adminKyc.status.REJECTED'), filterLabel: tr('adminKyc.filterRejected'), className: 'bg-white border-slate-200 text-rose-700 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400' },
};

const StatusBadge = ({ status }: { status: VerifyStatus }) => (
  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${STATUS_META[status].className}`}>
    {STATUS_META[status].label}
  </span>
);

const EXPIRY_TONE_CLASS: Record<DocumentExpiryStatus['tone'], string> = {
  expired: 'bg-white border-slate-200 text-rose-700 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400',
  soon: 'bg-white border-slate-200 text-amber-700 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400',
  ok: 'bg-white border-slate-200 text-emerald-700 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400',
  missing: 'bg-slate-500/10 border-slate-500/20 text-slate-500',
};

/** Hạn GPLX / đăng kiểm kèm nhãn đã hết hạn / sắp hết hạn để admin không duyệt nhầm. */
const ExpiryValue = ({ value }: { value: string | null | undefined }) => {
  const status = documentExpiryStatus(value);
  return (
    <p className="font-mono text-slate-800 dark:text-slate-200 flex items-center gap-2 flex-wrap">
      {value || '—'}
      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border font-sans ${EXPIRY_TONE_CLASS[status.tone]}`}>
        {status.label}
      </span>
    </p>
  );
};

/** Kết quả duyệt trước đó (người/lúc duyệt, lý do từ chối) cho hồ sơ không còn chờ duyệt. */
const ReviewInfo = ({ status, verifiedAt, rejectReason }: { status: VerifyStatus; verifiedAt?: string | null; rejectReason?: string | null }) => {
  if (status === 'PENDING') return null;
  return (
    <div className={`rounded-lg border p-3 text-xs ${status === 'REJECTED' ? 'border-slate-200 bg-white text-rose-800 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-300' : 'border-slate-200 bg-white text-emerald-800'}`}>
      <p className="font-bold">
        {status === 'REJECTED' ? tr('adminKyc.rejectedAt') : tr('adminKyc.status.APPROVED')}
        {verifiedAt ? tr('adminKyc.at', { time: new Date(verifiedAt).toLocaleString('vi-VN') }) : ''}
      </p>
      {status === 'REJECTED' && rejectReason && <p className="mt-1">{tr('adminKyc.reason', { reason: rejectReason })}</p>}
    </div>
  );
};
import { KycDocumentImage } from '../../../../components/ui/KycDocumentImage';
import { KycDocumentPdf } from '../../../../components/ui/KycDocumentPdf';
import { tr } from '@/i18n/runtime';

export default function KycApprovalsPage() {
  const [activeTab, setActiveTab] = useState<'DRIVERS' | 'ENTERPRISES'>('DRIVERS');
  // Xem lại cả hồ sơ đã duyệt / đã từ chối để thu hồi hoặc duyệt lại.
  const [statusFilter, setStatusFilter] = useState<VerifyStatus>('PENDING');

  // IAM Queries for Drivers and Enterprises
  const { data: driversData, isLoading: isLoadingDrivers } = useGetKycDriversQuery({ status: statusFilter, size: 100 });
  const { data: enterprisesData, isLoading: isLoadingEnterprises } = useGetKycEnterprisesQuery({ status: statusFilter, size: 100 });

  // Mutations
  const [verifyDriver, { isLoading: isVerifyingDriver }] = useVerifyKycDriverMutation();
  const [verifyEnterprise, { isLoading: isVerifyingEnterprise }] = useVerifyKycEnterpriseMutation();

  const isSaving = isVerifyingDriver || isVerifyingEnterprise;

  // Modal State
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [inspectType, setInspectType] = useState<'DRIVER' | 'ENTERPRISE' | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [selectedEnterpriseId, setSelectedEnterpriseId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isRejecting, setIsRejecting] = useState(false);

  const pendingDrivers = driversData?.content || [];
  const pendingEnterprises = enterprisesData?.content || [];

  const selectedDriver = pendingDrivers.find((d) => d.id === selectedDriverId);
  const selectedEnterprise = pendingEnterprises.find((e) => e.id === selectedEnterpriseId);

  // DRIVER ACTIONS
  const handleApproveDriver = async (driverId: string) => {
    try {
      await verifyDriver({ id: driverId, body: { status: 'APPROVED' } }).unwrap();
      toast.success(tr('adminKyc.driverApproved'));
      setIsDetailOpen(false);
      setIsRejecting(false);
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || tr('adminKyc.driverApproveFailed'));
    }
  };

  const handleRejectDriver = async (driverId: string) => {
    if (!rejectReason.trim()) {
      toast.error(tr('adminKyc.reasonRequired'));
      return;
    }
    try {
      await verifyDriver({ id: driverId, body: { status: 'REJECTED', rejectReason } }).unwrap();
      toast.success(tr('adminKyc.driverRejected'));
      setIsDetailOpen(false);
      setIsRejecting(false);
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || tr('adminKyc.driverRejectFailed'));
    }
  };

  // ENTERPRISE ACTIONS
  const handleApproveEnterprise = async (enterpriseId: string) => {
    try {
      await verifyEnterprise({ id: enterpriseId, body: { status: 'APPROVED' } }).unwrap();
      toast.success(tr('adminKyc.enterpriseApproved'));
      setIsDetailOpen(false);
      setIsRejecting(false);
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || tr('adminKyc.enterpriseApproveFailed'));
    }
  };

  const handleRejectEnterprise = async (enterpriseId: string) => {
    if (!rejectReason.trim()) {
      toast.error(tr('adminKyc.reasonRequired'));
      return;
    }
    try {
      await verifyEnterprise({ id: enterpriseId, body: { status: 'REJECTED', rejectReason } }).unwrap();
      toast.success(tr('adminKyc.enterpriseRejected'));
      setIsDetailOpen(false);
      setIsRejecting(false);
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || tr('adminKyc.enterpriseRejectFailed'));
    }
  };

  const handleInspectDriver = (driverId: string) => {
    setSelectedDriverId(driverId);
    setInspectType('DRIVER');
    setIsDetailOpen(true);
    setIsRejecting(false);
    setRejectReason('');
  };

  const handleInspectEnterprise = (enterpriseId: string) => {
    setSelectedEnterpriseId(enterpriseId);
    setInspectType('ENTERPRISE');
    setIsDetailOpen(true);
    setIsRejecting(false);
    setRejectReason('');
  };

  return (
    <PageLayout
      variant="admin"
      title={tr('adminKyc.title')}
      description={tr('adminKyc.description')}
      contentClassName="space-y-8"
    >

      {/* Tabs */}
      <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 overflow-x-auto">
        <button
          onClick={() => setActiveTab('ENTERPRISES')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition select-none whitespace-nowrap ${
            activeTab === 'ENTERPRISES'
              ? 'bg-blue-500 text-white shadow-md shadow-slate-900/10'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Buildings size={16} />
          {tr('adminKyc.enterpriseTab', { count: pendingEnterprises.length })}
        </button>

        <button
          onClick={() => setActiveTab('DRIVERS')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition select-none whitespace-nowrap ${
            activeTab === 'DRIVERS'
              ? 'bg-blue-500 text-white shadow-md shadow-slate-900/10'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <User size={16} />
          {tr('adminKyc.driverTab', { count: pendingDrivers.length })}
        </button>
      </div>

      {/* Status filter */}
      <div className="flex items-center gap-2 -mt-4">
        {(Object.keys(STATUS_META) as VerifyStatus[]).map((status) => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              statusFilter === status
                ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-100 dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800 hover:text-slate-800'
            }`}
          >
            {STATUS_META[status].filterLabel}
          </button>
        ))}
      </div>

      {/* ENTERPRISES TABLE */}
      {activeTab === 'ENTERPRISES' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">{tr('adminKyc.col.business')}</th>
                  <th className="px-6 py-4">{tr('account.enterprise.taxCode')}</th>
                  <th className="px-6 py-4">{tr('adminKyc.col.phone')}</th>
                  <th className="px-6 py-4">{tr('adminPromotions.col.status')}</th>
                  <th className="px-6 py-4 text-center">{tr('adminKyc.col.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLoadingEnterprises ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-400 animate-pulse">
                      {tr('adminKyc.loading')}
                    </td>
                  </tr>
                ) : pendingEnterprises.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                      {tr('adminKyc.noEnterprise', { status: STATUS_META[statusFilter].filterLabel })}
                    </td>
                  </tr>
                ) : (
                  pendingEnterprises.map((enterprise) => (
                    <tr
                      key={enterprise.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-950/40 transition-colors"
                    >
                      <td onClick={() => handleInspectEnterprise(enterprise.id)} className="px-6 py-4 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-white text-blue-700 flex items-center justify-center font-bold dark:bg-slate-900 dark:text-blue-400">
                            <Buildings size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-100 hover:text-blue-500">
                              {enterprise.companyLegalName}
                            </p>
                            <p className="text-xs text-slate-400 font-mono">ID: {enterprise.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {enterprise.taxCode}
                      </td>
                      <td className="px-6 py-4 text-slate-500">
                        <p>{enterprise.phoneNumber}</p>
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={enterprise.verifyStatus} />
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleInspectEnterprise(enterprise.id)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                          >
                            <Eye size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DRIVERS TABLE */}
      {activeTab === 'DRIVERS' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">{tr('enums.role.DRIVER')}</th>
                  <th className="px-6 py-4">{tr('adminKyc.col.nationalId')}</th>
                  <th className="px-6 py-4">{tr('adminDrivers.col.license')}</th>
                  <th className="px-6 py-4">{tr('adminKyc.col.declaredPlate')}</th>
                  <th className="px-6 py-4">{tr('adminPromotions.col.status')}</th>
                  <th className="px-6 py-4 text-center">{tr('adminKyc.col.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLoadingDrivers ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-400 animate-pulse">
                      {tr('adminKyc.loadingDrivers')}
                    </td>
                  </tr>
                ) : pendingDrivers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                      {tr('adminKyc.noDriver', { status: STATUS_META[statusFilter].filterLabel })}
                    </td>
                  </tr>
                ) : (
                  pendingDrivers.map((driver) => (
                    <tr
                      key={driver.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-950/40 transition-colors"
                    >
                      <td onClick={() => handleInspectDriver(driver.id)} className="px-6 py-4 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-white text-blue-700 flex items-center justify-center font-bold dark:bg-slate-900 dark:text-blue-400">
                            <User size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-100 hover:text-blue-500">
                              {driver.fullName}
                            </p>
                            <p className="text-xs text-slate-400 font-mono">{tr('adminKyc.phone', { phone: driver.phoneNumber ?? '—' })}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {driver.nationalId}
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500">
                        {tr('adminKyc.licenseWithClass', { number: driver.licenseNumber, cls: driver.licenseClass })}
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500">
                        {driver.vehiclePlateNumber ? (
                          <span className="px-2 py-1 rounded bg-white text-blue-700 dark:text-blue-400 font-bold border border-slate-200 dark:bg-slate-900 dark:border-slate-700">
                            {driver.vehiclePlateNumber}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic font-sans">{tr('adminKyc.noVehicle')}</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={driver.verifyStatus} />
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleInspectDriver(driver.id)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                          >
                            <Eye size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Lazy Loaded Modal Detail */}
      <AnimatePresence>
        {isDetailOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDetailOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10 space-y-6 max-h-[90vh] overflow-y-auto no-scrollbar"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <IdentificationCard size={24} className="text-blue-500" />
                  {tr('adminKyc.detailTitle')}
                </h3>
                <button
                  onClick={() => setIsDetailOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={20} />
                </button>
              </div>

              {/* ENTERPRISE DETAILS */}
              {inspectType === 'ENTERPRISE' && selectedEnterprise && (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.companyName')}</p>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{selectedEnterprise.companyLegalName}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">{tr('account.enterprise.taxCode')}</p>
                      <p className="font-mono text-slate-800 dark:text-slate-200">{selectedEnterprise.taxCode}</p>
                    </div>
                  </div>
                  <div className="mt-4">
                    <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.address')}</p>
                    <p className="text-slate-800 dark:text-slate-200 text-sm">
                      {selectedEnterprise.streetAddress}
                    </p>
                    {(selectedEnterprise.latitude && selectedEnterprise.longitude) && (
                      <p className="text-slate-500 text-xs mt-1">
                        {tr('adminKyc.coords', { lat: selectedEnterprise.latitude ?? '', lng: selectedEnterprise.longitude ?? '' })}
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-4 mt-4">
                    <div>
                      <KycDocumentPdf label={tr('adminKyc.licensePdf')} fileUrl={selectedEnterprise.businessLicenseUrl} />
                    </div>
                  </div>
                  <div className="mt-4">
                    <ReviewInfo status={selectedEnterprise.verifyStatus} verifiedAt={selectedEnterprise.verifiedAt} rejectReason={selectedEnterprise.rejectReason} />
                  </div>
                  
                  {isRejecting ? (
                    <div className="space-y-2 pt-4">
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-400">{tr('adminKyc.reasonLabel')}</label>
                      <textarea 
                        className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-rose-500 outline-none"
                        rows={3}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder={tr('adminKyc.reasonPlaceholder')}
                      />
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => setIsRejecting(false)} className="px-4 py-2 text-slate-500 text-sm font-semibold hover:bg-slate-100 rounded-lg">{tr('common.actions.cancel')}</button>
                        <button onClick={() => handleRejectEnterprise(selectedEnterprise.id)} disabled={isSaving} className="px-4 py-2 bg-rose-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50">{tr('adminKyc.confirmReject')}</button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                      {selectedEnterprise.verifyStatus !== 'REJECTED' && (
                        <button
                          onClick={() => setIsRejecting(true)}
                          className="px-5 py-2.5 rounded-xl bg-white text-rose-700 hover:bg-slate-50 font-semibold transition-colors border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400"
                        >
                          {selectedEnterprise.verifyStatus === 'APPROVED' ? tr('adminKyc.revokeApproval') : tr('adminKyc.reject')}
                        </button>
                      )}
                      {selectedEnterprise.verifyStatus !== 'APPROVED' && (
                        <button
                          onClick={() => handleApproveEnterprise(selectedEnterprise.id)}
                          disabled={isSaving}
                          className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold flex items-center gap-2 hover:bg-emerald-600 transition-colors"
                        >
                          <Check size={18} /> {selectedEnterprise.verifyStatus === 'REJECTED' ? tr('adminKyc.reapprove') : tr('adminKyc.approve')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* DRIVER DETAILS */}
              {inspectType === 'DRIVER' && selectedDriver && (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.driverName')}</p>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{selectedDriver.fullName}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.col.phone')}</p>
                      <p className="text-slate-800 dark:text-slate-200">{selectedDriver.phoneNumber}</p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.declaredId')}</p>
                      <p className="font-mono text-slate-800 dark:text-slate-200">{selectedDriver.nationalId}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.licenseHeading', { cls: selectedDriver.licenseClass })}</p>
                      <p className="font-mono text-slate-800 dark:text-slate-200">{selectedDriver.licenseNumber}</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.licenseExpiry')}</p>
                    <ExpiryValue value={selectedDriver.licenseExpiryDate} />
                  </div>

                  {/* Chân dung đặt cạnh GPLX để đối chiếu khuôn mặt với ảnh trên bằng lái. */}
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <KycDocumentImage label={tr('adminKyc.portrait')} fileUrl={selectedDriver.avatarUrl} />
                    <KycDocumentImage label={tr('adminKyc.licenseFront')} fileUrl={selectedDriver.licenseFrontUrl} />
                  </div>

                  {/* Ảnh CCCD để đối chiếu số CCCD tài xế tự khai. */}
                  <div className="grid grid-cols-2 gap-4">
                    <KycDocumentImage label={tr('adminKyc.idFront')} fileUrl={selectedDriver.nationalIdFrontUrl} />
                    <KycDocumentImage label={tr('adminKyc.idBack')} fileUrl={selectedDriver.nationalIdBackUrl} />
                  </div>

                  {/* SELF-DECLARED VEHICLE */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 mt-4">
                    <p className="text-slate-500 text-xs font-bold flex items-center gap-2 mb-3">
                      <Truck size={16} className="text-blue-500" />
                      {tr('adminKyc.declaredVehicle')}
                    </p>

                    {selectedDriver.vehiclePlateNumber ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-slate-500 text-xs font-semibold">{tr('adminIncidents.col.plate')}</p>
                            <p className="font-mono font-bold text-slate-800 dark:text-slate-200">{selectedDriver.vehiclePlateNumber}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.typeBrand')}</p>
                            <p className="text-slate-800 dark:text-slate-200">
                              {selectedDriver.vehicleType || '—'}{selectedDriver.vehicleBrand ? ` · ${selectedDriver.vehicleBrand}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.payload')}</p>
                            <p className="tabular-nums text-slate-800 dark:text-slate-200">
                              {selectedDriver.vehicleMaxWeightKg != null ? `${selectedDriver.vehicleMaxWeightKg} kg` : '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.boxSize')}</p>
                            <p className="font-mono text-slate-800 dark:text-slate-200">
                              {selectedDriver.vehicleBoxLengthCm != null && selectedDriver.vehicleBoxWidthCm != null && selectedDriver.vehicleBoxHeightCm != null
                                ? `${selectedDriver.vehicleBoxLengthCm} x ${selectedDriver.vehicleBoxWidthCm} x ${selectedDriver.vehicleBoxHeightCm}`
                                : '—'}
                            </p>
                          </div>
                        </div>
                        <div>
                          <p className="text-slate-500 text-xs font-semibold">{tr('adminKyc.inspectionExpiry')}</p>
                          <ExpiryValue value={selectedDriver.vehicleInspectionExpiryDate} />
                        </div>
                        <KycDocumentImage label={tr('adminKyc.inspectionPhoto')} fileUrl={selectedDriver.vehicleImageUrl} />
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">
                        {tr('adminKyc.noVehicleDeclared')}
                      </div>
                    )}
                  </div>

                  <div className="mt-4">
                    <ReviewInfo status={selectedDriver.verifyStatus} verifiedAt={selectedDriver.verifiedAt} rejectReason={selectedDriver.rejectReason} />
                  </div>

                  {isRejecting ? (
                    <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800 mt-4">
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-400">{tr('adminKyc.reasonLabel')}</label>
                      <textarea 
                        className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-rose-500 outline-none"
                        rows={3}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder={tr('adminKyc.reasonPlaceholder')}
                      />
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => setIsRejecting(false)} className="px-4 py-2 text-slate-500 text-sm font-semibold hover:bg-slate-100 rounded-lg">{tr('common.actions.cancel')}</button>
                        <button onClick={() => handleRejectDriver(selectedDriver.id)} disabled={isSaving} className="px-4 py-2 bg-rose-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50">{tr('adminKyc.confirmReject')}</button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800 mt-4">
                      {selectedDriver.verifyStatus !== 'REJECTED' && (
                        <button
                          onClick={() => setIsRejecting(true)}
                          className="px-5 py-2.5 rounded-xl bg-white text-rose-700 hover:bg-slate-50 font-semibold transition-colors border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400"
                        >
                          {selectedDriver.verifyStatus === 'APPROVED' ? tr('adminKyc.revokeApproval') : tr('adminKyc.reject')}
                        </button>
                      )}
                      {selectedDriver.verifyStatus !== 'APPROVED' && (
                        <button
                          onClick={() => handleApproveDriver(selectedDriver.id)}
                          disabled={isSaving}
                          className="px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold flex items-center gap-2 hover:bg-emerald-600 transition-colors"
                        >
                          <Check size={18} /> {selectedDriver.verifyStatus === 'REJECTED' ? tr('adminKyc.reapprove') : tr('adminKyc.approve')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </PageLayout>
  );
}
