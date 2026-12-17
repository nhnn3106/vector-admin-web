'use client';

import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { tr } from '@/i18n/runtime';
import { uploadClaimEvidence } from '../../lib/parcelClaims';

const ACCEPT = 'image/jpeg,image/png,image/webp';

interface Photo {
  /** Ảnh xem trước tại máy (object URL), không cần gọi storage để xem. */
  preview: string;
  /** fileUrl S3 sau khi tải xong; null khi đang tải. */
  fileUrl: string | null;
}

/**
 * Chọn ảnh bằng chứng cho hồ sơ báo thiếu kiện: ảnh được tải lên ngay khi chọn,
 * cha chỉ nhận danh sách fileUrl đã tải xong (onChange) và biết còn ảnh đang tải
 * hay không (onUploadingChange) để khoá nút gửi.
 */
export function EvidencePhotoPicker({
  max = 10,
  disabled = false,
  onChange,
  onUploadingChange,
}: {
  max?: number;
  disabled?: boolean;
  onChange: (fileUrls: string[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);

  useEffect(() => {
    onChange(photos.flatMap((photo) => (photo.fileUrl ? [photo.fileUrl] : [])));
    onUploadingChange?.(photos.some((photo) => photo.fileUrl === null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos]);

  // Giải phóng object URL khi rời form.
  const previewsRef = useRef<string[]>([]);
  previewsRef.current = photos.map((photo) => photo.preview);
  useEffect(() => () => previewsRef.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const room = max - photos.length;
    const picked = Array.from(files).slice(0, Math.max(room, 0));
    if (files.length > picked.length) toast.error(tr('claims.photoLimit', { max }));
    picked.forEach((file) => {
      const preview = URL.createObjectURL(file);
      setPhotos((current) => [...current, { preview, fileUrl: null }]);
      uploadClaimEvidence(file)
        .then((fileUrl) =>
          setPhotos((current) => current.map((photo) => (photo.preview === preview ? { ...photo, fileUrl } : photo))),
        )
        .catch((error: Error) => {
          toast.error(error.message || tr('claims.photoUploadFailed'));
          URL.revokeObjectURL(preview);
          setPhotos((current) => current.filter((photo) => photo.preview !== preview));
        });
    });
  };

  const remove = (preview: string) => {
    URL.revokeObjectURL(preview);
    setPhotos((current) => current.filter((photo) => photo.preview !== preview));
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {photos.map((photo) => (
          <div key={photo.preview} className="relative h-20 w-20 overflow-hidden rounded-lg border border-slate-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.preview} alt="" className="h-full w-full object-cover" />
            {photo.fileUrl === null ? (
              <span className="absolute inset-0 flex items-center justify-center bg-white/60" aria-label={tr('claims.photoUploading')}>
                <Loader2 className="h-5 w-5 animate-spin text-slate-600" />
              </span>
            ) : (
              <button
                type="button"
                disabled={disabled}
                onClick={() => remove(photo.preview)}
                aria-label={tr('claims.removePhoto')}
                className="absolute right-1 top-1 rounded-full bg-slate-900/70 p-0.5 text-white hover:bg-slate-900 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
        {photos.length < max && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-slate-500 hover:border-blue-400 hover:text-blue-600 disabled:opacity-50"
          >
            <ImagePlus className="h-5 w-5" />
            {tr('claims.addPhoto')}
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-muted">{tr('claims.photoLimit', { max })}</p>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        onChange={(event) => {
          addFiles(event.target.files);
          event.target.value = '';
        }}
      />
    </div>
  );
}
