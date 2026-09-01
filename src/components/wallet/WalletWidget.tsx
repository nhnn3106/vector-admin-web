'use client';

import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { Wallet as WalletIcon } from '@phosphor-icons/react';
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
  const { data: profile } = useGetMeQuery();
  const userId: string | undefined = profile?.data?.id;

  const prevBalanceRef = useRef<number | null>(null);

  const { data: wallet, isFetching } = useGetWalletByUserIdQuery(userId!, {
    skip: !userId,
    // Không có socket riêng cho ví: polling để widget tự cập nhật khi số dư đổi ở nơi khác.
    pollingInterval: 30_000,
  });

  // Báo biến động số dư qua toast thay vì hoạt ảnh riêng trên widget.
  useEffect(() => {
    if (!wallet) return;
    const prev = prevBalanceRef.current;
    if (prev != null && wallet.balance !== prev) {
      const diff = wallet.balance - prev;
      if (diff < 0) {
        toast(`Đã trừ ${fmtVnd(-diff)} từ ví của bạn`, { icon: '💸', duration: 5000 });
      } else {
        toast(`Ví vừa được cộng ${fmtVnd(diff)}`, { icon: '💰', duration: 5000 });
      }
    }
    prevBalanceRef.current = wallet.balance;
  }, [wallet]);

  if (!userId) return null;

  return (
    <div className="flex items-center gap-2 h-9 pl-2.5 pr-3.5 rounded-full bg-[#0056D2] shadow-lg shadow-blue-600/30">
      <WalletIcon size={16} weight="fill" className="text-white flex-shrink-0" />
      <span className="text-xs font-bold text-white tabular-nums whitespace-nowrap">
        {isFetching && !wallet ? '···' : fmtVnd(wallet?.balance ?? 0)}
      </span>
    </div>
  );
}
