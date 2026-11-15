'use client';

import React from 'react';
import { Check, Link2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { absoluteTrackingUrl, copyToClipboard, fetchTrackingLink } from '../../lib/orderTracking';
import { tr } from '@/i18n/runtime';

interface CopyTrackingLinkButtonProps {
  orderId: string;
  orderCode?: string;
  /** `icon`: nút nhỏ trong hàng của bảng; `full`: nút có chữ (modal chi tiết). */
  variant?: 'icon' | 'full';
}

const LABEL = tr('ui.trackingLink.copy');

/**
 * Doanh nghiệp tự gửi link cho người nhận (Zalo, tin nhắn...) — hệ thống không
 * tự gửi. Link mở trang /track/{token}, không cần đăng nhập.
 */
export function CopyTrackingLinkButton({ orderId, orderCode, variant = 'icon' }: CopyTrackingLinkButtonProps) {
  const [state, setState] = React.useState<'idle' | 'loading' | 'copied'>('idle');

  React.useEffect(() => {
    if (state !== 'copied') return;
    const timer = window.setTimeout(() => setState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [state]);

  const handleCopy = async () => {
    if (state === 'loading') return;
    setState('loading');
    try {
      const link = await fetchTrackingLink(orderId);
      const url = absoluteTrackingUrl(link.path);
      if (await copyToClipboard(url)) {
        setState('copied');
        toast.success(tr('ui.trackingLink.copiedToast', { code: orderCode || link.orderCode }));
      } else {
        setState('idle');
        // Trình duyệt chặn clipboard: đưa link ra để doanh nghiệp tự chép.
        window.prompt(tr('ui.trackingLink.prompt'), url);
      }
    } catch (error) {
      setState('idle');
      toast.error(error instanceof Error ? error.message : tr('lib.orderTracking.linkFailed'));
    }
  };

  const Icon = state === 'loading' ? Loader2 : state === 'copied' ? Check : Link2;
  const iconClass = `w-4 h-4 ${state === 'loading' ? 'animate-spin' : ''}`;

  if (variant === 'full') {
    return (
      <button
        type="button"
        onClick={handleCopy}
        disabled={state === 'loading'}
        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-primary-blue border border-slate-200 bg-white rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-60"
      >
        <Icon className={iconClass} />
        {state === 'copied' ? tr('ui.trackingLink.copied') : LABEL}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={state === 'loading'}
      title={LABEL}
      aria-label={LABEL}
      className="inline-flex items-center justify-center p-2 text-primary-blue border border-slate-200 bg-white rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-60"
    >
      <Icon className={iconClass} />
    </button>
  );
}
