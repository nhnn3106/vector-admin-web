'use client';

import React, { useEffect, useState } from 'react';
import { ArrowSquareOut } from '@phosphor-icons/react';
import { getKycDocumentViewUrl, isPlaceholderDocumentUrl } from '../../lib/kycDocumentViewUrl';
import { tr } from '@/i18n/runtime';

interface KycDocumentPdfProps {
  label: string;
  fileUrl: string | null | undefined;
}

/** PDF giấy tờ KYC (giấy phép kinh doanh): mở qua link đọc tạm thời vì bucket private. */
export function KycDocumentPdf({ label, fileUrl }: KycDocumentPdfProps) {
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
            {tr('ui.kycDoc.openNewTab')}
          </a>
        )}
      </div>
      {!hasDocument ? (
        <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">
          {tr('ui.kycDoc.noLicense')}
        </div>
      ) : failed ? (
        <div className="p-4 bg-white dark:bg-slate-900 text-rose-700 rounded-lg text-center border border-slate-200 dark:border-slate-700 dark:text-rose-400">{tr('ui.kycDoc.licenseFailed')}</div>
      ) : viewUrl ? (
        <iframe
          src={viewUrl}
          title={label}
          className="w-full h-[500px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
        />
      ) : (
        <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center animate-pulse">{tr('common.state.loading')}</div>
      )}
    </div>
  );
}
