'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowsOut, ImageBroken, X } from '@phosphor-icons/react';
import { getEvidenceViewUrl } from '../../lib/evidenceViewUrl';
import { tr } from '@/i18n/runtime';

interface EvidenceImageProps {
  src: string;
  alt: string;
}

type ImageState = 'loading' | 'loaded' | 'error';

const ImageFailure = ({ message }: { message: string }) => (
  <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-slate-600 dark:text-slate-300" role="status">
    <ImageBroken size={24} aria-hidden="true" />
    <p className="text-xs leading-5">{message}</p>
  </div>
);

const EvidenceImageContent = ({ src, alt }: EvidenceImageProps) => {
  const [thumbnailState, setThumbnailState] = useState<ImageState>('loading');
  const [previewState, setPreviewState] = useState<ImageState>('loading');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const thumbnailRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      // Removing a timeline row or changing its source must also close its preview.
      if (dialog?.open) dialog.close();
    };
  }, []);

  const openPreview = () => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open || thumbnailState !== 'loaded') return;
    setPreviewState('loading');
    setIsPreviewOpen(true);
    dialog.showModal();
    closeButtonRef.current?.focus();
  };

  const closePreview = () => {
    dialogRef.current?.close();
  };

  return (
    <div className="mt-3 w-48 max-w-full">
      {thumbnailState === 'error' ? (
        <div className="aspect-[4/3] rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
          <ImageFailure message={tr('ui.evidence.loadFailed')} />
        </div>
      ) : (
        <button
          ref={thumbnailRef}
          type="button"
          onClick={openPreview}
          disabled={thumbnailState !== 'loaded'}
          aria-label={tr('ui.evidence.zoom', { alt })}
          aria-haspopup="dialog"
          aria-busy={thumbnailState === 'loading'}
          className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-slate-900 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-blue active:scale-[0.98] disabled:cursor-wait dark:border-slate-700 dark:bg-slate-800"
        >
          {thumbnailState === 'loading' && (
            <span className="absolute inset-0 animate-pulse bg-slate-200 motion-reduce:animate-none dark:bg-slate-700" role="status">
              <span className="sr-only">{tr('ui.evidence.loading')}</span>
            </span>
          )}
          {/* Keep storage URLs and signed queries intact; no Next image proxy or global remotePatterns. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            width={192}
            height={144}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setThumbnailState('loaded')}
            onError={() => setThumbnailState('error')}
            className={`h-full w-full object-cover ${thumbnailState === 'loaded' ? 'opacity-100' : 'opacity-0'}`}
          />
          {thumbnailState === 'loaded' && (
            <span className="absolute bottom-2 right-2 rounded-lg bg-white/90 p-1.5 shadow-sm" aria-hidden="true">
              <ArrowsOut size={16} />
            </span>
          )}
        </button>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          closePreview();
        }}
        onClose={() => {
          setIsPreviewOpen(false);
          // Native modal focus containment is retained; return to this exact thumbnail.
          if (thumbnailRef.current?.isConnected) thumbnailRef.current.focus();
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
            closePreview();
          }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-5xl overflow-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <h2 id={titleId} className="text-base font-semibold">{tr('ui.evidence.title')}</h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closePreview}
            aria-label={tr('ui.evidence.close')}
            className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-blue dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {isPreviewOpen && (
          <div className="relative h-[min(65dvh,42rem)] bg-slate-50 dark:bg-slate-950" aria-busy={previewState === 'loading'}>
            {previewState === 'loading' && (
              <div className="absolute inset-0 animate-pulse bg-slate-200 motion-reduce:animate-none dark:bg-slate-800" role="status">
                <span className="sr-only">{tr('ui.evidence.loadingLarge')}</span>
              </div>
            )}
            {previewState === 'error' ? (
              <ImageFailure message={tr('ui.evidence.largeFailed')} />
            ) : (
              // The original evidence file is displayed directly without attaching API credentials.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={src}
                alt={alt}
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setPreviewState('loaded')}
                onError={() => setPreviewState('error')}
                className={`h-full w-full object-contain ${previewState === 'loaded' ? 'opacity-100' : 'opacity-0'}`}
              />
            )}
          </div>
        )}
      </dialog>
    </div>
  );
};

const isValidHttpUrl = (value: string) => {
  try {
    return /^https?:\/\//i.test(value) && ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const InvalidEvidence = ({ message }: { message: string }) => (
  <div className="mt-3 aspect-[4/3] w-48 max-w-full rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
    <ImageFailure message={message} />
  </div>
);

export const EvidenceImage = ({ src, alt }: EvidenceImageProps) => {
  const imageUrl = src.trim();
  const isValid = imageUrl !== '' && isValidHttpUrl(imageUrl);
  const [signed, setSigned] = useState<{ source: string; url: string | null } | null>(null);

  useEffect(() => {
    if (!isValid) return;
    let cancelled = false;
    getEvidenceViewUrl(imageUrl)
      .then((url) => !cancelled && setSigned({ source: imageUrl, url }))
      .catch(() => !cancelled && setSigned({ source: imageUrl, url: null }));
    return () => {
      cancelled = true;
    };
  }, [imageUrl, isValid]);

  if (!imageUrl) return null;
  if (!isValid) return <InvalidEvidence message={tr('ui.evidence.invalidUrl')} />;

  // Chưa ký xong (hoặc đang ký lại cho nguồn mới): hiện khung chờ.
  if (!signed || signed.source !== imageUrl) {
    return (
      <div className="mt-3 aspect-[4/3] w-48 max-w-full animate-pulse rounded-xl bg-slate-200 motion-reduce:animate-none dark:bg-slate-700" role="status">
        <span className="sr-only">{tr('ui.evidence.loading')}</span>
      </div>
    );
  }
  if (!signed.url) return <InvalidEvidence message={tr('ui.evidence.loadFailed')} />;

  // A new row/source starts with its own loading state and cannot retain an old dialog.
  return <EvidenceImageContent key={JSON.stringify([imageUrl, alt])} src={signed.url} alt={alt} />;
};
