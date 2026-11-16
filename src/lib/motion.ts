import type { Transition } from 'framer-motion';

/**
 * Bộ chuyển động dùng chung của cả web admin lẫn web doanh nghiệp.
 *
 * Quy ước để các lớp chuyển động không giẫm lên nhau:
 * - Mỗi thuộc tính của một phần tử chỉ có MỘT chủ. Phần tử do Motion điều khiển
 *   `opacity`/`transform` thì không gắn thêm `transition-all`, `animate-in`,
 *   `hover:scale-*`... của Tailwind lên chính phần tử đó (đặt vào phần tử con).
 * - Xuất hiện đơn giản, không cần hiệu ứng lúc biến mất: dùng class CSS
 *   `animate-in fade-in ...` (tw-animate-css) — không tốn JavaScript.
 * - Cần hiệu ứng lúc đóng (modal, ngăn kéo, popover) hoặc phần tử trượt giữa các
 *   vị trí (`layoutId`): dùng `m.*` của Motion với các preset dưới đây.
 * - Chỉ animate `opacity` và `transform` (chạy trên compositor); không animate
 *   width/height/top/left bằng Motion.
 * - Luôn import `m`, không import `motion`: MotionProvider bật `strict` để gói
 *   tính năng được tải lười, `motion.*` sẽ báo lỗi ngay khi dev.
 */

/** Ra nhanh, hãm êm — dùng cho mọi thứ đi vào màn hình. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const DURATION = {
  fast: 0.15,
  base: 0.2,
  slow: 0.28,
} as const;

/** Lò xo cho phần tử trượt giữa hai vị trí (viên chỉ báo mục đang chọn). */
export const SPRING_SNAPPY: Transition = { type: 'spring', stiffness: 520, damping: 40, mass: 0.8 };

const enter: Transition = { duration: DURATION.base, ease: EASE_OUT };
const leave: Transition = { duration: DURATION.fast, ease: 'easeIn' };

/** Lớp nền mờ phía sau modal / ngăn kéo. */
export const overlayMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DURATION.fast } },
  exit: { opacity: 0, transition: { duration: DURATION.fast } },
} as const;

/** Hộp thoại giữa màn hình. */
export const dialogMotion = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0, transition: enter },
  exit: { opacity: 0, scale: 0.98, y: 4, transition: leave },
} as const;

/** Ngăn kéo trượt từ mép phải. */
export const drawerRightMotion = {
  initial: { opacity: 0, x: 32 },
  animate: { opacity: 1, x: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } },
  exit: { opacity: 0, x: 32, transition: leave },
} as const;

/** Popover / menu thả xuống neo ở góc phải trên (chuông thông báo...). */
export const popoverMotion = {
  initial: { opacity: 0, scale: 0.96, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { duration: DURATION.fast, ease: EASE_OUT } },
  exit: { opacity: 0, scale: 0.98, y: -4, transition: { duration: 0.1, ease: 'easeIn' } },
} as const;

/** Khung nổi mở lên từ nút ở góc phải dưới (trợ lý AI). */
export const floatingPanelMotion = {
  initial: { opacity: 0, scale: 0.94, y: 12 },
  animate: { opacity: 1, scale: 1, y: 0, transition: enter },
  exit: { opacity: 0, scale: 0.96, y: 8, transition: leave },
} as const;
