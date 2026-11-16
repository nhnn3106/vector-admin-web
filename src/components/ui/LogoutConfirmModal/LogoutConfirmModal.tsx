'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, m } from 'framer-motion';
import { dialogMotion, overlayMotion } from '@/lib/motion';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  isPending?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function LogoutConfirmModal({
  isOpen,
  isPending = false,
  onClose,
  onConfirm,
}: LogoutConfirmModalProps) {
  const t = useTranslations('common.logout');
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPending) onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isPending, onClose]);

  return (
    <AnimatePresence>
    {isOpen && (
    <m.div
      {...overlayMotion}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={() => {
        if (!isPending) onClose();
      }}
    >
      <m.section
        {...dialogMotion}
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-confirm-title"
        aria-describedby="logout-confirm-description"
        className="w-full max-w-sm rounded-2xl border border-white/70 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)] dark:border-slate-700/80 dark:bg-slate-900"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="logout-confirm-title" className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t('title')}
        </h2>
        <p id="logout-confirm-description" className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
          {t('body')}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition duration-200 hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition duration-200 hover:bg-red-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? t('pending') : t('confirm')}
          </button>
        </div>
      </m.section>
    </m.div>
    )}
    </AnimatePresence>
  );
}
