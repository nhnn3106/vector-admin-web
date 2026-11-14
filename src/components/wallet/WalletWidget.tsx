'use client';

import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { ArrowCircleDown, ArrowCircleUp, Wallet as WalletIcon } from '@phosphor-icons/react';
import { useGetMeQuery } from '@/features/auth/api/authApi';
import { useGetWalletByUserIdQuery } from '@/store/api/paymentApi';

function fmtVnd(amount: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function WalletWidget() {
  const t = useTranslations('common.wallet');
  const { data: profile } = useGetMeQuery();
  const userId: string | undefined = profile?.data?.id;

  const prevBalanceRef = useRef<number | null>(null);

  const { data: wallet, isFetching } = useGetWalletByUserIdQuery(userId!, {
    skip: !userId,
    // NotificationBell invalidate tag Wallet khi có thông báo WALLET_TRANSACTION
    // (cập nhật gần như ngay lập tức); polling ở đây chỉ là lưới an toàn cho
    // lúc socket rớt hoặc biến động ví không kèm thông báo.
    pollingInterval: 30_000,
  });

  // Báo biến động số dư qua toast thay vì hoạt ảnh riêng trên widget.
  useEffect(() => {
    if (!wallet) return;
    const prev = prevBalanceRef.current;
    if (prev != null && wallet.balance !== prev) {
      const diff = wallet.balance - prev;
      if (diff < 0) {
        toast(t('debited', { amount: fmtVnd(-diff) }), { icon: <ArrowCircleUp size={20} weight="fill" className="text-slate-500" />, duration: 5000 });
      } else {
        toast(t('credited', { amount: fmtVnd(diff) }), { icon: <ArrowCircleDown size={20} weight="fill" className="text-emerald-600" />, duration: 5000 });
      }
    }
    prevBalanceRef.current = wallet.balance;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ báo khi số dư đổi, không khi đổi ngôn ngữ
  }, [wallet]);

  if (!userId) return null;

  return (
    <div className="flex items-center gap-2 h-9 pl-2.5 pr-3.5 rounded-full bg-primary-blue shadow-md shadow-slate-900/15">
      <WalletIcon size={16} weight="fill" className="text-white flex-shrink-0" />
      <span className="text-xs font-bold text-white tabular-nums whitespace-nowrap">
        {isFetching && !wallet ? '···' : fmtVnd(wallet?.balance ?? 0)}
      </span>
    </div>
  );
}
