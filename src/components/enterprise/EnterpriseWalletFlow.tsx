'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Wallet, 
  QrCode, 
  CheckCircle, 
  WarningCircle, 
  Plus, 
  X, 
  LockKey 
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';

// ── Helpers ───────────────────────────────────────────────────────────────
function fmtVnd(amount: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

// ── 1. Enterprise Wallet Dashboard Card ──────────────────────────────────
interface EnterpriseWalletCardProps {
  balance: number;
  holdBalance: number;
  onTopUpClick: () => void;
}

export function EnterpriseWalletCard({ balance, holdBalance, onTopUpClick }: EnterpriseWalletCardProps) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm overflow-hidden relative group">
      {/* Background Accent */}
      <div className="absolute -right-4 -top-4 w-24 h-24 rounded-full bg-emerald-500/10 group-hover:scale-150 transition-transform duration-500" />
      
      <div className="flex items-center justify-between mb-4 relative z-10">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Wallet size={20} weight="duotone" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Ví Doanh Nghiệp</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Thanh toán trả trước (Pre-paid)</p>
          </div>
        </div>
        <button
          onClick={onTopUpClick}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-500/25 transition-all active:scale-95"
        >
          <Plus size={14} weight="bold" />
          Nạp Tiền
        </button>
      </div>

      <div className="relative z-10 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <div className="flex justify-between items-end">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">
              Số dư khả dụng
            </p>
            <h2 className="text-3xl font-black text-emerald-600 dark:text-emerald-400 leading-tight">
              {fmtVnd(balance)}
            </h2>
          </div>
        </div>

        {holdBalance > 0 && (
          <div className="mt-3 flex items-center gap-1.5 px-3 py-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-lg w-fit">
            <LockKey size={14} className="text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">Tiền đang giữ (Escrow)</p>
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400 leading-none">{fmtVnd(holdBalance)}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── 2. QR Code Top-Up Modal ──────────────────────────────────────────────
interface TopUpQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  enterpriseId: string;
  onSimulateSuccess: () => void;
}

export function TopUpQRModal({ isOpen, onClose, enterpriseId, onSimulateSuccess }: TopUpQRModalProps) {
  const qrData = `NAP VECTOR ${enterpriseId}`;
  // Using a public QR generator for the demo placeholder
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrData)}`;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 10 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-0 max-w-sm w-full shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="bg-emerald-600 p-5 text-white relative">
              <div className="relative flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <QrCode size={16} weight="bold" />
                    <span className="text-[10px] font-bold text-emerald-200 uppercase tracking-wider">VietQR Top-up</span>
                  </div>
                  <h3 className="text-lg font-extrabold">Nạp Tiền Vào Ví</h3>
                </div>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 flex flex-col items-center">
              <p className="text-xs text-center text-slate-500 dark:text-slate-400 mb-4">
                Mở ứng dụng ngân hàng và quét mã QR bên dưới để nạp tiền. Hệ thống sẽ tự động cập nhật số dư.
              </p>
              
              <div className="p-3 bg-white border-2 border-emerald-100 rounded-2xl shadow-sm mb-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img 
                  src={qrImageUrl} 
                  alt="Top Up QR Code" 
                  className="w-48 h-48 object-contain"
                />
              </div>

              <div className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl p-3 text-center mb-5">
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mb-1">Nội dung chuyển khoản chính xác:</p>
                <p className="text-sm font-black text-slate-800 dark:text-slate-100 font-mono select-all">
                  NAP VECTOR {enterpriseId}
                </p>
              </div>

              {/* Demo Action */}
              <button
                onClick={() => {
                  toast.success('Nạp tiền thành công!');
                  onSimulateSuccess();
                  onClose();
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold transition-all active:scale-95"
              >
                <CheckCircle size={16} weight="fill" />
                Giả lập thanh toán thành công
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

// ── 3. Order Checkout Validation UI ──────────────────────────────────────
interface OrderCheckoutValidationProps {
  balance: number;
  totalShippingFee: number;
  onConfirmOrder: () => void;
  onTopUpClick: () => void;
  isSubmitting?: boolean;
}

export function OrderCheckoutValidation({ 
  balance, 
  totalShippingFee, 
  onConfirmOrder, 
  onTopUpClick,
  isSubmitting = false 
}: OrderCheckoutValidationProps) {
  const isInsufficient = balance < totalShippingFee;
  const missingAmount = totalShippingFee - balance;

  return (
    <div className="w-full border-t border-slate-200 dark:border-slate-800 pt-4 mt-4">
      <div className="flex flex-col gap-3">
        {/* Validation Alert */}
        {isInsufficient ? (
          <div className="flex items-start justify-between gap-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50">
            <div className="flex gap-2">
              <WarningCircle size={18} weight="fill" className="text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-red-700 dark:text-red-400">Số dư ví không đủ</p>
                <p className="text-[11px] text-red-600/80 dark:text-red-400/80 mt-0.5">
                  Cần nạp thêm <strong className="font-mono">{fmtVnd(missingAmount)}</strong> để tạo lô đơn này.
                </p>
              </div>
            </div>
            <button
              onClick={onTopUpClick}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold shadow-sm transition-all whitespace-nowrap active:scale-95"
            >
              Quét QR Nạp Tiền Ngay
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-[11px] text-emerald-700 dark:text-emerald-400">
            <CheckCircle size={15} weight="fill" />
            <span>Số dư ví hợp lệ để thanh toán cước phí.</span>
          </div>
        )}

        {/* Action Button */}
        <button
          onClick={onConfirmOrder}
          disabled={isInsufficient || isSubmitting}
          className={`w-full py-3 rounded-xl text-sm font-bold shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 ${
            isInsufficient 
              ? 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed shadow-none'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/25'
          }`}
        >
          {isSubmitting ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Đang xử lý...
            </>
          ) : (
            'Xác nhận tạo đơn'
          )}
        </button>
      </div>
    </div>
  );
}
