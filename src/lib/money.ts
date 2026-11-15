const VND = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

/** Số tiền VND kiểu chung của app: "25.000đ" (hậu tố đ, không dấu cách). */
export const formatVnd = (value: number | null | undefined): string =>
  `${VND.format(Math.round(value ?? 0))}đ`;
