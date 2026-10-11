'use client';

import React, { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import { Gift, CheckCircle, WarningCircle, XCircle } from '@phosphor-icons/react';
import toast from 'react-hot-toast';

export interface LoyaltyVoucherResponse {
  id: string;
  code: string;
  enterpriseId: string;
  ownerUserId: string;
  sourcePeriodStart: string;
  sourcePeriodEnd: string;
  deliveredOrderCount: number;
  historicalAverageBaseShippingFee: number;
  milestoneOrderCount: number;
  milestoneRate: number;
  voucherAmount: number;
  minimumEligibleBaseShippingFee: number;
  status: string;
  issuedAt: string;
  expiresAt: string;
  usedAt: string | null;
  usedOrderId: string | null;
}

export default function LoyaltyVouchersPage() {
  const [vouchers, setVouchers] = useState<LoyaltyVoucherResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchVouchers = async () => {
    try {
      setIsLoading(true);
      const res = await authFetch(`/api/v1/enterprise-loyalty/vouchers/admin?page=0&size=100`);
      if (res.ok) {
        const body = await res.json();
        setVouchers(body.data || []);
      } else {
        toast.error('Lỗi tải danh sách voucher');
      }
    } catch (e) {
      console.error(e);
      toast.error('Lỗi mạng');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchVouchers();
  }, []);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
  };

  const formatDate = (d: string) => new Date(d).toLocaleDateString('vi-VN');

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Gift className="w-8 h-8 text-pink-500" />
            Voucher Khách Hàng Doanh Nghiệp
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Quản lý voucher thưởng theo tháng (Loyalty Vouchers)
          </p>
        </div>
        <div className="flex bg-white dark:bg-slate-800 rounded-lg p-1 border border-slate-200 dark:border-slate-700">
          <button
            onClick={() => fetchVouchers()}
            className="px-4 py-2 rounded-md text-sm font-medium transition-colors bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
          >
            Làm mới
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 font-semibold uppercase text-xs tracking-wider">
              <tr>
                <th className="px-6 py-4">Mã Voucher</th>
                <th className="px-6 py-4">Khách Hàng (Ent ID)</th>
                <th className="px-6 py-4">Kỳ xét duyệt</th>
                <th className="px-6 py-4 text-right">Mức thưởng</th>
                <th className="px-6 py-4 text-right">Trị giá</th>
                <th className="px-6 py-4">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : vouchers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Không có voucher nào.
                  </td>
                </tr>
              ) : (
                vouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900 dark:text-white">{v.code}</div>
                      <div className="text-xs text-slate-500">ID: {v.id.slice(0, 8)}...</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-mono text-slate-900 dark:text-slate-300">
                        {v.enterpriseId.slice(0, 8)}...
                      </div>
                      <div className="text-xs text-slate-500">Đơn: {v.deliveredOrderCount}</div>
                    </td>
                    <td className="px-6 py-4 text-slate-700 dark:text-slate-300 text-xs">
                      {formatDate(v.sourcePeriodStart)} - {formatDate(v.sourcePeriodEnd)}
                    </td>
                    <td className="px-6 py-4 text-right font-medium text-slate-700 dark:text-slate-300">
                      {v.milestoneRate * 100}%
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="font-semibold text-pink-600 dark:text-pink-400">
                        {formatCurrency(v.voucherAmount)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Min cước: {formatCurrency(v.minimumEligibleBaseShippingFee)}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                        v.status === 'AVAILABLE' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' :
                        v.status === 'USED' ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' :
                        'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300'
                      }`}>
                        {v.status === 'AVAILABLE' && <CheckCircle weight="fill" />}
                        {v.status === 'USED' && <CheckCircle weight="fill" />}
                        {v.status === 'EXPIRED' && <XCircle weight="fill" />}
                        {v.status === 'SUPERSEDED' && <WarningCircle weight="fill" />}
                        {v.status}
                      </span>
                      {v.status === 'AVAILABLE' && (
                        <div className="text-[10px] text-slate-500 mt-1">
                          HSD: {formatDate(v.expiresAt)}
                        </div>
                      )}
                      {v.status === 'USED' && (
                        <div className="text-[10px] text-slate-500 mt-1">
                          Ord: {v.usedOrderId?.slice(0, 8)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
