'use client';

import React, { useEffect, useState } from 'react';
import { ArrowSquareOut } from '@phosphor-icons/react';
import { getKycDocumentViewUrl, isPlaceholderDocumentUrl } from '../../lib/kycDocumentViewUrl';
import { tr } from '@/i18n/runtime';

interface KycDocumentImageProps {
  label: string;
  fileUrl: string | null | undefined;
  /** Chữ hiện khi chưa có ảnh thật. */
  emptyText?: string;
}

/**
 * Ảnh giấy tờ KYC: đổi URL S3 private sang link đọc tạm thời trước khi hiển thị,
 * và coi link giả (chưa nộp) là trống thay vì hiện ảnh vỡ.
 */
export function KycDocumentImage({ label, fileUrl, emptyText = tr('ui.kycDoc.noImage') }: KycDocumentImageProps) {
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const hasDocument = !isPlaceholderDocumentUrl(fileUrl);

  useEffect(() => {
    setViewUrl(null);
    setFailed(false);
    if (!hasDocument || !fileUrl) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    getKycDocumentViewUrl(fileUrl)
      .then((url) => {
        if (cancelled) { URL.revokeObjectURL(url); return; }
        objectUrl = url;
        setViewUrl(url);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileUrl, hasDocument]);

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-slate-500 text-xs font-semibold">{label}</p>
        {viewUrl && (
          <a
            href={viewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-blue-500 hover:text-blue-600 text-[11px] font-semibold"
          >
            <ArrowSquareOut size={14} />
            {tr('ui.kycDoc.openOriginal')}
          </a>
        )}
      </div>
      {!hasDocument ? (
        <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">{emptyText}</div>
      ) : failed ? (
        <div className="p-4 bg-white dark:bg-slate-900 text-rose-700 rounded-lg text-center border border-slate-200 dark:border-slate-700 dark:text-rose-400">{tr('ui.kycDoc.imageFailed')}</div>
      ) : viewUrl ? (
        <img
          src={viewUrl}
          alt={label}
          onError={() => setFailed(true)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 w-full"
        />
      ) : (
        <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center animate-pulse">{tr('ui.kycDoc.imageLoading')}</div>
      )}
    </div>
  );
}
