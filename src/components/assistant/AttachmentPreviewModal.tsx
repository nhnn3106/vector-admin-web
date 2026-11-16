'use client';

import React from 'react';
import { Loader2, X } from 'lucide-react';
import { fetchAssistantFile } from '../../lib/assistant-actions';
import { tr } from '@/i18n/runtime';

/**
 * Xem ảnh/PDF đã đính kèm ngay trong trang (không mở tab mới — trình duyệt hay
 * chặn popup) để người dùng đối chiếu với thẻ nháp AI đọc ra.
 */
export function AttachmentPreviewModal({
  fileId,
  fileName,
  onClose,
}: {
  fileId: string;
  fileName: string;
  onClose: () => void;
}) {
  const [file, setFile] = React.useState<{ url: string; isPdf: boolean } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let url: string | null = null;
    let current = true;
    fetchAssistantFile(fileId)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        if (current) setFile({ url, isPdf: blob.type === 'application/pdf' || /\.pdf$/i.test(fileName) });
      })
      .catch((failure: Error) => {
        if (current) setError(failure.message);
      });
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileId, fileName]);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Xem file ${fileName}`}
        className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{fileName}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('common.actions.close')}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={16} />
          </button>
        </header>
        <div className="flex min-h-[240px] flex-1 items-center justify-center overflow-auto bg-slate-50 dark:bg-slate-950">
          {error ? (
            <p className="px-4 text-sm text-red-600">{error}</p>
          ) : !file ? (
            <Loader2 size={20} className="animate-spin text-slate-400" />
          ) : file.isPdf ? (
            <iframe src={file.url} title={fileName} className="h-[75vh] w-full" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={file.url} alt={fileName} className="max-h-[75vh] w-auto object-contain" />
          )}
        </div>
      </section>
    </div>
  );
}
