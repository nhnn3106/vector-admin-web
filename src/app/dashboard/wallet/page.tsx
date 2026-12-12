'use client';

import { PageLayout } from '../../../components/layout/PageLayout';
import React, { useMemo, useState } from 'react';
import { useGetMeQuery } from '@/features/auth/api/authApi';
import {
  useGetWalletByUserIdQuery,
  useGetTransactionsByUserIdQuery,
  useGetDepositQrQuery,
} from '@/store/api/paymentApi';
import { PaymentTransaction } from '@/types/payment';
import { STATUS_TONE_CLASS, walletTransactionStatus } from '../../../lib/walletTransactionStatus';
import { WithdrawSection } from './WithdrawSection';
import { tr } from '@/i18n/runtime';
import { formatVnd } from '@/lib/money';

const QUICK_AMOUNTS = [200_000, 500_000, 1_000_000, 5_000_000];
const MIN_DEPOSIT_AMOUNT = 10_000;
const CUSTOM_AMOUNT_DEBOUNCE_MS = 500;

function fmtVnd(amount: number) {
  return formatVnd(amount);
}

/** Đếm ngược tới khi mã ngắn trong nội dung CK hết hạn (xem WalletService#DEPOSIT_CODE_TTL, hiện 24h). */
function useCountdown(expiresAt: string | undefined) {
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  React.useEffect(() => {
    if (!expiresAt) {
      setRemainingMs(null);
      return;
    }
    const target = new Date(expiresAt).getTime();
    const tick = () => setRemainingMs(target - Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  return remainingMs;
}

function fmtCountdown(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Chiều tiền theo góc nhìn của doanh nghiệp, không phải của hệ thống.
 * Đủ toàn bộ TransactionType phía payment-service — thiếu loại nào thì dòng
 * đó rơi về hiển thị tên kỹ thuật (vd. "COD_REMITTANCE_TO_BUSINESS") thay vì
 * nhãn tiếng Việt, nên khi payment-service thêm loại mới phải cập nhật cả ở
 * đây và {@code (admin)/admin/finance/page.tsx} (map tương tự cho phía ví
 * tài xế).
 */
const TX_META: Record<string, { label: string; sign: '+' | '-' | '' }> = {
  DEPOSIT: { label: tr('bizWallet.tx.DEPOSIT'), sign: '+' },
  PAYMENT: { label: tr('adminFinance.tx.holdShipping'), sign: '-' },
  REFUND: { label: tr('adminFinance.tx.refundShipping'), sign: '+' },
  COD_REMITTANCE_TO_BUSINESS: { label: tr('bizWallet.tx.COD_REMITTANCE'), sign: '+' },
  WITHDRAWAL: { label: tr('adminFinance.tx.withdraw'), sign: '-' },
  SHIPPING_FEE_CHARGE: { label: tr('bizWallet.tx.SHIPPING_FEE_CHARGE'), sign: '-' },
  RETURN_FEE_CHARGE: { label: tr('adminFees.returnFee'), sign: '-' },
  PARCEL_CLAIM_COMPENSATION: { label: tr('bizWallet.tx.PARCEL_CLAIM_COMPENSATION'), sign: '+' },
  PARCEL_CLAIM_FARE_REFUND: { label: tr('bizWallet.tx.PARCEL_CLAIM_FARE_REFUND'), sign: '+' },
};

/**
 * PAYMENT SUCCESS là bút toán tất toán (WalletService#releaseFunds SETTLE): chỉ
 * chuyển tiền từ "đang giữ" sang "đã trả", số dư khả dụng không đổi vì đã bị
 * trừ lúc giữ (PAYMENT PENDING). Hiện dấu "-" ở đây thì một đơn trả trước trông
 * như bị trừ cước hai lần.
 */
function txMeta(tx: PaymentTransaction) {
  if (tx.transactionType === 'PAYMENT' && tx.status === 'SUCCESS') {
    return { label: tr('bizWallet.tx.settled'), sign: '' as const };
  }
  return TX_META[tx.transactionType] ?? { label: tx.transactionType, sign: '+' as const };
}

/**
 * Cước thực sự đã chi: phí ship đã tất toán + cước/phí hoàn bị thu khi giao
 * thất bại. Không tính PAYMENT PENDING (mới giữ, còn có thể được hoàn).
 */
function isFeeSpent(tx: PaymentTransaction) {
  if (tx.transactionType === 'PAYMENT') return tx.status === 'SUCCESS';
  return tx.transactionType === 'SHIPPING_FEE_CHARGE' || tx.transactionType === 'RETURN_FEE_CHARGE';
}

export default function EnterpriseWalletPage() {
  const { data: profile } = useGetMeQuery();
  const userId: string | undefined = profile?.data?.id;

  const [depositAmount, setDepositAmount] = useState<number>(QUICK_AMOUNTS[1]);
  const [customAmountInput, setCustomAmountInput] = useState('');
  const [customAmountError, setCustomAmountError] = useState<string | null>(null);

  const handleCustomAmountChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '');
    setCustomAmountInput(digitsOnly);
  };

  // Debounce commit vào depositAmount: gõ xong mới bắn query lấy QR mới, tránh
  // sinh hàng loạt mã nạp (mỗi lần đổi amount là một mã dùng-một-lần mới, xem
  // WalletService#generateDepositCode) khi người dùng còn đang gõ dở.
  React.useEffect(() => {
    if (customAmountInput === '') {
      setCustomAmountError(null);
      return;
    }
    const parsed = Number(customAmountInput);
    const timer = setTimeout(() => {
      if (!Number.isFinite(parsed) || parsed < MIN_DEPOSIT_AMOUNT) {
        setCustomAmountError(tr('bizWallet.minAmount', { amount: fmtVnd(MIN_DEPOSIT_AMOUNT) }));
        return;
      }
      setCustomAmountError(null);
      setDepositAmount(parsed);
    }, CUSTOM_AMOUNT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [customAmountInput]);

  // NotificationBell invalidate tag Wallet khi có thông báo WALLET_TRANSACTION
  // (giống WalletWidget) — poll ở đây chỉ là lưới an toàn khi socket rớt.
  const { data: wallet, isFetching: walletLoading } = useGetWalletByUserIdQuery(userId!, {
    skip: !userId,
    pollingInterval: 30_000,
  });
  const { data: transactions = [], isFetching: txLoading } = useGetTransactionsByUserIdQuery(userId!, {
    skip: !userId,
    pollingInterval: 30_000,
  });
  const { data: depositQr } = useGetDepositQrQuery(
    { userId: userId!, amount: depositAmount },
    { skip: !userId },
  );
  const depositRemainingMs = useCountdown(depositQr?.expiresAt);

  const spentThisMonth = useMemo(() => {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    return transactions
      .filter((tx) => isFeeSpent(tx) && new Date(tx.createdAt) >= startOfMonth)
      .reduce((sum, tx) => sum + tx.amount, 0);
  }, [transactions]);

  if (!userId) {
    return <div className="p-8 text-sm text-slate-500">{tr('bizWallet.loadingProfile')}</div>;
  }

  return (
    <PageLayout
      variant="business"
      title={tr('bizWallet.title')}
      description={tr('bizWallet.description')}
    >

      {/* Số dư */}
      <section className="grid gap-4 sm:grid-cols-2 mb-8">
        <div className="rounded-2xl bg-brand-navy text-white p-5">
          <p className="text-xs font-semibold text-blue-100">{tr('bizWallet.available')}</p>
          <p className="text-2xl font-black mt-2 tabular-nums">
            {walletLoading && !wallet ? '…' : fmtVnd(wallet?.balance ?? 0)}
          </p>
          <p className="text-xs text-blue-100 mt-2">
            {tr('bizWallet.holding', { amount: fmtVnd(wallet?.holdBalance ?? 0) })}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">
            {tr('bizWallet.spentThisMonth')}
          </p>
          <p className="text-2xl font-black mt-2 text-slate-800 tabular-nums">{fmtVnd(spentThisMonth)}</p>
          <p className="text-xs text-slate-400 mt-2">
            {tr('bizWallet.payments', { count: transactions.filter(isFeeSpent).length })}
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <div className="flex flex-col gap-6">
        {/* Nạp tiền */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 h-fit">
          <h2 className="text-sm font-bold text-slate-800">{tr('bizWallet.tx.DEPOSIT')}</h2>
          <p className="text-xs text-slate-500 mt-1">
            {tr('bizWallet.topUpHint')}
          </p>

          <div className="flex flex-wrap gap-2 mt-4">
            {QUICK_AMOUNTS.map((amount) => (
              <button
                key={amount}
                onClick={() => {
                  setCustomAmountInput('');
                  setCustomAmountError(null);
                  setDepositAmount(amount);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  depositAmount === amount && customAmountInput === ''
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                }`}
              >
                {new Intl.NumberFormat('vi-VN').format(amount)}
              </button>
            ))}
          </div>

          <div className="mt-3">
            <label className="text-[11px] text-slate-500" htmlFor="custom-deposit-amount">
              {tr('bizWallet.otherAmount')}
            </label>
            <div className="relative mt-1">
              <input
                id="custom-deposit-amount"
                type="text"
                inputMode="numeric"
                placeholder={tr('bizWallet.fromAmount', { amount: new Intl.NumberFormat('vi-VN').format(MIN_DEPOSIT_AMOUNT) })}
                value={customAmountInput === '' ? '' : new Intl.NumberFormat('vi-VN').format(Number(customAmountInput))}
                onChange={(e) => handleCustomAmountChange(e.target.value)}
                className={`w-full rounded-lg border px-3 py-1.5 pr-10 text-xs font-bold text-slate-700 outline-none transition-colors focus:border-blue-400 ${
                  customAmountError ? 'border-red-300' : 'border-slate-200'
                }`}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                đ
              </span>
            </div>
            {customAmountError && (
              <p className="mt-1 text-xs text-red-500">{customAmountError}</p>
            )}
          </div>

          {depositQr && (
            <>
              <div className="mt-5 flex justify-center rounded-xl bg-slate-50 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={depositQr.qrImageUrl}
                  alt={tr('bizWallet.qrAlt', { amount: fmtVnd(depositAmount) })}
                  className="w-52 h-52 object-contain"
                />
              </div>

              <dl className="mt-4 space-y-2 text-xs">
                {[
                  [tr('adminWithdrawals.field.amount'), fmtVnd(Number(depositQr.suggestedAmount) || depositAmount)],
                  [tr('adminWithdrawals.field.bank'), depositQr.bankName],
                  [tr('adminWithdrawals.field.account'), depositQr.accountNumber],
                  [tr('adminWithdrawals.field.holder'), depositQr.accountHolder],
                  [tr('adminWithdrawals.field.content'), depositQr.transferContent],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-slate-400 flex-shrink-0">{label}</dt>
                    <dd className="font-semibold text-slate-700 text-right break-all">{value}</dd>
                  </div>
                ))}
              </dl>

              <p className="mt-3 rounded-lg bg-white px-3 py-2 text-xs text-amber-700 border border-slate-200">
                {tr.rich('bizWallet.keepContent', { content: depositQr.transferContent, b: (chunks) => <strong className="font-mono">{chunks}</strong> })}
                
              </p>

              {depositRemainingMs !== null && (
                <p
                  className={`mt-2 rounded-lg px-3 py-2 text-[11px] ${
                    depositRemainingMs > 0 ? 'bg-slate-50 text-slate-500' : 'bg-white text-red-700 border border-slate-200'
                  }`}
                >
                  {depositRemainingMs > 0 ? (
                    <>
                      {tr.rich('bizWallet.expiresIn', { time: fmtCountdown(depositRemainingMs), b: (chunks) => <strong className="font-mono">{chunks}</strong> })}
                      
                    </>
                  ) : (
                    tr('bizWallet.expired')
                  )}
                </p>
              )}
            </>
          )}
        </section>

        <WithdrawSection />
        </div>

        {/* Sổ giao dịch */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-800 mb-3">{tr('bizWallet.ledger')}</h2>

          {txLoading && transactions.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">{tr('bizWallet.ledgerLoading')}</p>
          ) : transactions.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">
              {tr('bizWallet.ledgerEmpty')}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </PageLayout>
  );
}

function TransactionRow({ tx }: { tx: PaymentTransaction }) {
  const meta = txMeta(tx);
  const status = walletTransactionStatus(tx);
  const amountColor =
    meta.sign === '+' ? 'text-emerald-600' : meta.sign === '-' ? 'text-red-500' : 'text-slate-500';

  return (
    <li className="flex items-center gap-3 py-3">
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-slate-700">{meta.label}</p>
        <p className="text-xs text-slate-400 truncate">
          {tx.description || tx.referenceCode || '—'}
        </p>
      </div>
      <div className="text-right flex-shrink-0">
        <p className={`text-xs font-bold tabular-nums ${amountColor}`}>
          {meta.sign}
          {fmtVnd(tx.amount)}
        </p>
        <p className="text-xs text-slate-400">{fmtDate(tx.createdAt)}</p>
      </div>
      <span className={`min-w-[84px] px-2 py-0.5 rounded text-center text-[11px] font-semibold whitespace-nowrap flex-shrink-0 ${STATUS_TONE_CLASS[status.tone]}`}>
        {status.label}
      </span>
    </li>
  );
}
