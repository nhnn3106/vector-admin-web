'use client';

import React, { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import { ArrivalExceptionRequest } from '@/types/dispatch';
import { WarningOctagon, CheckCircle, XCircle } from '@phosphor-icons/react';
import toast from 'react-hot-toast';

export default function ArrivalExceptionsPage() {
  const [exceptions, setExceptions] = useState<ArrivalExceptionRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'PENDING' | 'ALL'>('PENDING');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const fetchExceptions = async () => {
    try {
      setIsLoading(true);
      const res = await authFetch(`/api/v1/arrival-exceptions${filter === 'PENDING' ? '?status=PENDING' : ''}`);
      if (res.ok) {
        const body = await res.json();
        setExceptions(body.data || []);
      } else {
        toast.error('Failed to load exceptions');
      }
    } catch (e) {
      console.error(e);
      toast.error('Network error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchExceptions();
  }, [filter]);

  const handleDecide = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      setActionLoadingId(id);
      let note = '';
      if (decision === 'REJECTED') {
        const reason = window.prompt('Nhập lý do từ chối (bắt buộc):');
        if (reason === null) return;
        if (!reason.trim()) {
          toast.error('Cần nhập lý do từ chối');
          return;
        }
        note = reason;
      }
      const res = await authFetch(`/api/v1/arrival-exceptions/${id}/decide`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, decisionNote: note }),
      });
      if (res.ok) {
        toast.success(`Đã ${decision === 'APPROVED' ? 'chấp thuận' : 'từ chối'}`);
        fetchExceptions();
      } else {
        const err = await res.json();
        toast.error(err.message || 'Lỗi khi xử lý');
      }
    } catch (e) {
      console.error(e);
      toast.error('Lỗi mạng');
    } finally {
      setActionLoadingId(null);
    }
  };

  const getReasonLabel = (code: string) => {
    const map: Record<string, string> = {
      PIN_LOCATION_INACCURATE: 'Vị trí ghim không chính xác',
      ACCESS_RESTRICTED: 'Khu vực hạn chế ra vào',
      LARGE_BUILDING_OR_COMPLEX: 'Tòa nhà/Khu phức hợp lớn',
      SAFE_STOPPING_POINT: 'Điểm dừng an toàn',
      GPS_DRIFT: 'Trôi GPS',
      ROAD_ACCESS_BLOCKED: 'Đường bị cấm/chặn',
      OTHER: 'Khác',
    };
    return map[code] || code;
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <WarningOctagon className="w-8 h-8 text-orange-500" />
            Ngoại Lệ Vị Trí
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Duyệt yêu cầu ngoại lệ khoảng cách vị trí điểm dừng từ tài xế
          </p>
        </div>
        <div className="flex bg-white dark:bg-slate-800 rounded-lg p-1 border border-slate-200 dark:border-slate-700">
          <button
            onClick={() => setFilter('PENDING')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              filter === 'PENDING' ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Chờ duyệt
          </button>
          <button
            onClick={() => setFilter('ALL')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              filter === 'ALL' ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Tất cả
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 font-semibold uppercase text-xs tracking-wider">
              <tr>
                <th className="px-6 py-4">Tài xế</th>
                <th className="px-6 py-4">Lý do</th>
                <th className="px-6 py-4">Khoảng cách</th>
                <th className="px-6 py-4">Thời gian</th>
                <th className="px-6 py-4">Trạng thái</th>
                <th className="px-6 py-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : exceptions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Không có dữ liệu ngoại lệ vị trí.
                  </td>
                </tr>
              ) : (
                exceptions.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900 dark:text-white">ID: {ex.driverId.slice(0, 8)}...</div>
                      <div className="text-xs text-slate-500">Stop: {ex.stopId.slice(0, 8)}...</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900 dark:text-white">{getReasonLabel(ex.reasonCode)}</div>
                      {ex.reasonNote && <div className="text-xs text-slate-500 truncate max-w-xs" title={ex.reasonNote}>{ex.reasonNote}</div>}
                    </td>
                    <td className="px-6 py-4 font-mono">
                      {Math.round(ex.requestDistanceMeters)}m
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(ex.requestedAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                        ex.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' :
                        ex.status === 'REJECTED' ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300' :
                        'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                      }`}>
                        {ex.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {ex.status === 'PENDING' ? (
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => handleDecide(ex.id, 'APPROVED')}
                            disabled={actionLoadingId === ex.id}
                            className="flex items-center gap-1 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-md transition-colors disabled:opacity-50"
                          >
                            <CheckCircle weight="bold" /> Duyệt
                          </button>
                          <button
                            onClick={() => handleDecide(ex.id, 'REJECTED')}
                            disabled={actionLoadingId === ex.id}
                            className="flex items-center gap-1 px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded-md transition-colors disabled:opacity-50"
                          >
                            <XCircle weight="bold" /> Từ chối
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-sm italic">Đã xử lý</span>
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
