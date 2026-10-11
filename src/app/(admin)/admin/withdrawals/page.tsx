'use client';

import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUp,
  Bank,
  QrCode,
  ShieldCheck,
  CheckCircle,
  Clock,
  Receipt,
  WarningCircle,
  X,
} from '@phosphor-icons/react';

import {
  useGetPendingWithdrawalsQuery,
  useApproveWithdrawalMutation,
  useRejectWithdrawalMutation,
} from '@/store/api/paymentApi';
import { WithdrawalRequest } from '@/types/payment';

function fmtVnd(amount: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Bao lâu rồi lệnh vẫn chưa được xử lý — cột đáng nhìn nhất của trang này. */
function waitingFor(iso: string) {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return { label: 'Vừa gửi', urgent: false };
  if (hours < 24) return { label: `${hours} giờ`, urgent: hours >= 8 };
  return { label: `${Math.floor(hours / 24)} ngày`, urgent: true };
}

export default function WithdrawalsPage() {
  const { data: requests = [], isFetching } = useGetPendingWithdrawalsQuery();
  const [approve, { isLoading: isApproving }] = useApproveWithdrawalMutation();
  const [reject, { isLoading: isRejecting }] = useRejectWithdrawalMutation();

  const [rejecting, setRejecting] = useState<WithdrawalRequest | null>(null);
  // "Đã chuyển khoản" ghi sổ không đảo ngược được (tiền rời ví hẳn) — luôn hỏi lại trước khi gửi.
  const [confirmingApprove, setConfirmingApprove] = useState<WithdrawalRequest | null>(null);
  // Lệnh đang mở mã VietQR để kế toán quét chuyển khoản.
  const [qrFor, setQrFor] = useState<WithdrawalRequest | null>(null);
  const [reason, setReason] = useState('');

  const totalPending = requests.reduce((sum, item) => sum + item.amount, 0);
  const isBusy = isApproving || isRejecting;

  const handleApprove = async (request: WithdrawalRequest) => {
    try {
      await approve(request.id).unwrap();
      toast.success(`Đã duyệt ${request.requestCode}. Chuyển ${fmtVnd(request.netAmount)}.`);
      setConfirmingApprove(null);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không duyệt được lệnh rút.');
    }
  };

  useEffect(() => {
    if (!confirmingApprove) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isApproving) setConfirmingApprove(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [confirmingApprove, isApproving]);

  const handleReject = async () => {
    if (!rejecting) return;
    if (reason.trim().length < 5) {
      toast.error('Vui lòng nêu lý do từ chối để người rút biết cần làm gì.');
      return;
    }
    try {
      await reject({ id: rejecting.id, rejectReason: reason.trim() }).unwrap();
      toast.success(`Đã từ chối ${rejecting.requestCode}. Tiền đã trả lại ví.`);
      setRejecting(null);
      setReason('');
    } catch (err: any) {
      toast.error(err?.data?.message || 'Không từ chối được lệnh rút.');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-800 dark:text-slate-100">Duyệt Lệnh Rút Tiền</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Tiền đã bị giữ khỏi số dư khả dụng (hoặc ký quỹ) từ lúc gửi lệnh. Quét mã QR để chuyển khoản,
            rồi bấm duyệt; từ chối sẽ trả lại nguyên vẹn.
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 px-5 py-3">
          <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Clock size={18} weight="bold" />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Đang chờ duyệt</p>
            <p className="text-lg font-black text-slate-800 dark:text-slate-100 tabular-nums">
              {fmtVnd(totalPending)}
              <span className="ml-2 text-xs font-semibold text-slate-400">{requests.length} lệnh</span>
            </p>
          </div>
        </div>
      </div>

      {/* Danh sách */}
      {isFetching && requests.length === 0 ? (
        <div className="py-24 text-center text-sm text-slate-400">Đang tải lệnh rút…</div>
      ) : requests.length === 0 ? (
        <div className="py-24 flex flex-col items-center gap-3 text-center">
          <span className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 flex items-center justify-center">
            <CheckCircle size={26} weight="duotone" />
          </span>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Không còn lệnh nào chờ duyệt</p>
          <p className="text-xs text-slate-400">Mọi yêu cầu rút tiền đã được xử lý.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {requests.map((request) => {
            const waiting = waitingFor(request.requestedAt);
            return (
              <div
                key={request.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-4"
              >
                <span className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-500 flex items-center justify-center flex-shrink-0">
                  <ArrowUp size={18} weight="bold" />
                </span>

                <div className="min-w-[180px] flex-1">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 font-mono flex items-center gap-2">
                    {request.requestCode}
                    {request.source === 'COLLATERAL' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 dark:bg-violet-950/40 px-2 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300 font-sans">
                        <ShieldCheck size={11} weight="bold" /> Hoàn ký quỹ
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono truncate">Ví: {request.userId}</p>
                </div>

                <div className="min-w-[200px] flex items-center gap-2">
                  <Bank size={16} className="text-slate-400 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {request.bankName}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono truncate">
                      {request.accountNumber} · {request.accountHolder}
                    </p>
                  </div>
                </div>

                <div className="min-w-[150px]">
                  <p className="text-sm font-black text-slate-800 dark:text-slate-100 tabular-nums">
                    {fmtVnd(request.netAmount)}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    Trừ ví {fmtVnd(request.amount)} · phí {fmtVnd(request.feeAmount)}
                  </p>
                </div>

                <div className="min-w-[110px]">
                  <p
                    className={`text-xs font-bold ${
                      waiting.urgent ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'
                    }`}
                  >
                    {waiting.label}
                  </p>
                  <p className="text-[11px] text-slate-400">{fmtDate(request.requestedAt)}</p>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  {request.transferQrUrl && (
                    <button
                      onClick={() => setQrFor(request)}
                      className="px-3 py-2 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-300 border border-blue-200 dark:border-blue-900 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors flex items-center gap-1.5"
                    >
                      <QrCode size={14} weight="bold" /> Mã QR
                    </button>
                  )}
                  <button
                    onClick={() => setRejecting(request)}
                    disabled={isBusy}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                  >
                    Từ chối
                  </button>
                  <button
                    onClick={() => setConfirmingApprove(request)}
                    disabled={isBusy}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                  >
                    Đã chuyển khoản
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="flex items-start gap-2 text-[11px] text-slate-400 max-w-2xl">
        <Receipt size={14} className="flex-shrink-0 mt-0.5" />
        Bấm &ldquo;Đã chuyển khoản&rdquo; sau khi thực sự chuyển tiền tại ngân hàng. Hệ thống chỉ ghi sổ,
        không tự động chuyển tiền.
      </p>

      {/* Mã VietQR chuyển khoản tới người rút */}
      <AnimatePresence>
        {qrFor && qrFor.transferQrUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            onClick={() => setQrFor(null)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-black text-slate-800 dark:text-slate-100">Quét để chuyển khoản</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {qrFor.requestCode} · {qrFor.source === 'COLLATERAL' ? 'Hoàn ký quỹ' : 'Rút tiền'}
                  </p>
                </div>
                <button onClick={() => setQrFor(null)} className="text-slate-400 hover:text-slate-600">
                  <X size={18} />
                </button>
              </div>
              <img
                src={qrFor.transferQrUrl}
                alt={`VietQR chuyển ${fmtVnd(qrFor.netAmount)} tới ${qrFor.accountHolder}`}
                className="mt-4 w-full rounded-xl border border-slate-100"
              />
              {/* Đối chiếu với màn xác nhận của app ngân hàng sau khi quét. */}
              <dl className="mt-3 space-y-1.5 text-xs">
                {[
                  ['Số tiền', fmtVnd(qrFor.netAmount)],
                  ['Ngân hàng', qrFor.bankName],
                  ['Số tài khoản', qrFor.accountNumber],
                  ['Chủ tài khoản', qrFor.accountHolder],
                  ['Nội dung', qrFor.transferContent],
                ]
                  .filter(([, value]) => !!value)
                  .map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3">
                      <dt className="text-slate-400 flex-shrink-0">{label}</dt>
                      <dd
                        className={`text-right break-all font-semibold ${
                          label === 'Số tiền' ? 'text-emerald-600' : 'text-slate-700 dark:text-slate-200'
                        } ${label === 'Số tài khoản' || label === 'Nội dung' ? 'font-mono' : ''}`}
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
              </dl>
              <p className="mt-3 text-[11px] text-slate-400">
                Quét bằng app ngân hàng để chuyển đúng số tiền và nội dung, rồi bấm &ldquo;Đã chuyển khoản&rdquo;.
              </p>
              <button
                onClick={() => {
                  setConfirmingApprove(qrFor);
                  setQrFor(null);
                }}
                disabled={isBusy}
                className="mt-4 w-full px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                Đã chuyển khoản
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Xác nhận đã chuyển khoản — cùng kiểu hộp "Xác nhận đăng xuất?" */}
      {confirmingApprove && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={() => {
            if (!isApproving) setConfirmingApprove(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="approve-withdrawal-title"
            aria-describedby="approve-withdrawal-description"
            className="w-full max-w-sm rounded-2xl border border-white/70 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)] dark:border-slate-700/80 dark:bg-slate-900"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
              Duyệt lệnh rút
            </p>
            <h2 id="approve-withdrawal-title" className="mt-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Xác nhận đã chuyển khoản?
            </h2>
            <div id="approve-withdrawal-description" className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
              <p>
                Bạn đã chuyển <strong className="text-emerald-600">{fmtVnd(confirmingApprove.netAmount)}</strong> tới{' '}
                <strong>{confirmingApprove.accountHolder}</strong> ({confirmingApprove.bankName} ·{' '}
                <span className="font-mono">{confirmingApprove.accountNumber}</span>) cho lệnh{' '}
                <span className="font-mono">{confirmingApprove.requestCode}</span>?
              </p>
              <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                Thao tác này ghi sổ {fmtVnd(confirmingApprove.amount)} rời ví và không hoàn tác được.
              </p>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmingApprove(null)}
                disabled={isApproving}
                className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition-all duration-200 hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={() => handleApprove(confirmingApprove)}
                disabled={isApproving}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isApproving ? 'Đang ghi sổ...' : 'Đã chuyển khoản'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Hộp thoại từ chối */}
      <AnimatePresence>
        {rejecting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setRejecting(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center">
                    <WarningCircle size={18} weight="bold" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Từ chối {rejecting.requestCode}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      {fmtVnd(rejecting.amount)} sẽ được trả lại số dư khả dụng.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setRejecting(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={18} />
                </button>
              </div>

              <label className="block mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Lý do từ chối
              </label>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                placeholder="Ví dụ: Tên chủ tài khoản không khớp với hồ sơ KYC."
                className="mt-2 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-blue-400"
              />

              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={() => setRejecting(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                >
                  Huỷ
                </button>
                <button
                  onClick={handleReject}
                  disabled={isRejecting}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
                >
                  Xác nhận từ chối
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
