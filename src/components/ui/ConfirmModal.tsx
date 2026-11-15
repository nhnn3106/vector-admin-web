'use client';

import React, { useEffect, useId } from 'react';
import { CircleNotch, X } from '@phosphor-icons/react';
import { AnimatePresence, m } from 'framer-motion';
import { dialogMotion, overlayMotion } from '@/lib/motion';
import { tr } from '@/i18n/runtime';

export type ConfirmTone = 'primary' | 'success' | 'warning' | 'danger';

const CONFIRM_BUTTON: Record<ConfirmTone, string> = {
  primary: 'bg-blue-600 hover:bg-blue-700',
  success: 'bg-emerald-600 hover:bg-emerald-700',
  warning: 'bg-amber-500 hover:bg-amber-600',
  danger: 'bg-rose-600 hover:bg-rose-700',
};

const EYEBROW: Record<ConfirmTone, string> = {
  primary: 'text-blue-600 dark:text-blue-400',
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  danger: 'text-rose-600 dark:text-rose-400',
};

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description?: React.ReactNode;
  eyebrow?: string;
  confirmLabel: string;
  pendingLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  icon?: React.ReactNode;
  isPending?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/** Hộp thoại xác nhận thay cho window.confirm. Esc hoặc bấm nền để đóng (trừ khi đang xử lý). */
export function ConfirmModal({
  isOpen,
  title,
  description,
  eyebrow,
  confirmLabel,
  pendingLabel,
  cancelLabel = tr('common.actions.cancel'),
  tone = 'primary',
  icon,
  isPending = false,
  onClose,
  onConfirm,
}: ConfirmModalProps) {
  const titleId = useId();
  const descriptionId = useId();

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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 px-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={() => {
        if (!isPending) onClose();
      }}
    >
      <m.section
        {...dialogMotion}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="w-full max-w-md rounded-2xl border border-white/70 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)] dark:border-slate-700/80 dark:bg-slate-900"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          {icon && <div className={`mt-0.5 flex-shrink-0 ${EYEBROW[tone]}`}>{icon}</div>}
          <div className="min-w-0 flex-1">
            {eyebrow && (
              <p className={`text-xs font-semibold tracking-[0.16em] ${EYEBROW[tone]}`}>{eyebrow}</p>
            )}
            <h2 id={titleId} className={`${eyebrow ? 'mt-2' : ''} text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100`}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label={tr('common.actions.close')}
            className="-mr-1 -mt-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>
        {description && (
          <div id={descriptionId} className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">
            {description}
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition duration-200 hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            autoFocus
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${CONFIRM_BUTTON[tone]}`}
          >
            {isPending && <CircleNotch size={16} className="animate-spin" />}
            {isPending ? pendingLabel ?? tr('ui.confirm.pending') : confirmLabel}
          </button>
        </div>
      </m.section>
    </m.div>
    )}
    </AnimatePresence>
  );
}
