'use client';

import React from 'react';
import { LazyMotion, MotionConfig } from 'framer-motion';

const loadFeatures = () => import('./features').then((module) => module.default);

/**
 * Bọc toàn app một lần ở root layout.
 * - `LazyMotion` + `m.*`: bundle đầu trang chỉ chứa phần lõi nhỏ của Motion, phần
 *   animation tải lười. `strict` chặn việc lỡ import `motion.*` (kéo cả thư viện vào).
 * - `reducedMotion="user"`: tôn trọng cài đặt "giảm chuyển động" của hệ điều hành
 *   (bỏ transform, giữ fade), khớp với quy tắc CSS trong globals.css.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
