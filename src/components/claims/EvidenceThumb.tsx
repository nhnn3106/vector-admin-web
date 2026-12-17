'use client';

import React, { useEffect, useState } from 'react';
import { getEvidenceViewUrl } from '../../lib/evidenceViewUrl';

/**
 * Ảnh bằng chứng của hồ sơ nằm trong bucket private: đổi sang URL xem có hạn
 * trước khi hiện. Link https cũ (dán tay trước khi có chọn ảnh) không phải ảnh
 * của mình nên storage từ chối ký: khi đó hiện thẳng link gốc.
 */
export function EvidenceThumb({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getEvidenceViewUrl(url)
      .then((signed) => alive && setSrc(signed))
      .catch(() => alive && setSrc(url));
    return () => {
      alive = false;
    };
  }, [url]);

  if (!src) {
    return <span className="block h-20 w-20 animate-pulse rounded-lg bg-slate-100" />;
  }
  return (
    <a href={src} target="_blank" rel="noreferrer noopener">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="h-20 w-20 rounded-lg border border-border-strong object-cover" />
    </a>
  );
}
