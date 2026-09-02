/**
 * Types mirroring payment-service (Spring Boot, cổng 8084).
 * Nguồn sự thật: fit.iuh.se.paymentservice.entity / .dto
 *
 * Các trường tiền là BigDecimal ở backend, về đây là number.
 * Các mốc thời gian là LocalDateTime, về đây là chuỗi ISO-8601.
 * userId / driverId là String ở backend — KHÔNG parse sang number.
 */

export type TransactionType =
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'PAYMENT'
  | 'REFUND'
  | 'COD_COLLECTED'
  | 'COD_SETTLEMENT'
  | 'ADVANCE_T0_DISBURSEMENT'
  | 'GROSS_EARNING'
  | 'PLATFORM_FEE_DEDUCTION'
  | 'OVERDUE_COD_DEDUCTION'
  | 'MARGIN_LOAN_DISBURSEMENT'
  | 'MARGIN_LOAN_REPAYMENT'
  | 'NET_PAYOUT';

export type TransactionStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';

export interface Wallet {
  id: number;
  userId: string;
  balance: number;
  /** Tiền đang giữ cho các đơn chưa hoàn thành. */
  holdBalance: number;
  /** Tiền mặt tài xế đã thu hộ nhưng chưa nộp lại. */
  codHoldingBalance: number;
  codLimit: number;
  isCodLocked: boolean;
  /** Ví ký quỹ của tài xế. */
  depositBalance: number;
  /** Dư nợ vay ký quỹ. */
  marginLoanBalance: number;
  creditLimit: number;
  /** Tỉ lệ cấn trừ tự động từ cước mỗi chuyến, 0..1. */
  autoDeductRate: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentTransaction {
  id: number;
  amount: number;
  balanceBefore: number | null;
  balanceAfter: number | null;
  referenceId: string | null;
  /** TRIP | MARGIN_LOAN | COD_SETTLEMENT | WITHDRAWAL … */
  referenceType: string | null;
  transactionType: TransactionType;
  status: TransactionStatus;
  orderId: string | null;
  description: string | null;
  /** Mã tham chiếu bên ngoài, ví dụ mã giao dịch Sepay. */
  referenceCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DriverAdvanceT0 {
  id: number;
  advanceCode: string;
  driverId: string;
  manifestId: string;
  manifestCode: string | null;
  /** Cước gộp của chuyến trước khi trừ phí ứng nhanh. */
  tripEarnings: number;
  /** Tỉ lệ phí ứng nhanh, mặc định 0.015. */
  feeRate: number;
  feeAmount: number;
  netDisbursed: number;
  status: string;
  disbursedAt: string;
}

export interface CodSettlementQr {
  driverId: string;
  amountToSettle: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferContent: string;
  /** Quick-link VietQR, dùng trực tiếp làm src của thẻ img. */
  qrImageUrl: string;
}

export interface DriverAdvanceRequest {
  driverId: string;
  manifestId: string;
  manifestCode?: string;
  tripEarnings: number;
}

export type WithdrawalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface WithdrawalRequest {
  id: number;
  requestCode: string;
  userId: string;
  /** Số tiền trừ khỏi ví, đã gồm phí. */
  amount: number;
  feeAmount: number;
  /** Số thực chuyển vào ngân hàng. */
  netAmount: number;
  status: WithdrawalStatus;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  rejectReason?: string | null;
  processedBy?: string | null;
  requestedAt: string;
  processedAt?: string | null;
}

/** Một dòng trong bảng COD chưa nộp của kế toán. */
export interface CodOutstanding {
  /** Khoá ví — id người dùng IAM, khớp với `Driver.userId` của fleet-service. */
  userId: string;
  /** Tiền mặt đã thu hộ nhưng chưa nộp lại. */
  codHoldingBalance: number;
  /** Trần thu hộ; chạm trần là khoá không nhận đơn COD mới. */
  codLimit: number;
  isCodLocked: boolean;
  balance: number;
  marginLoanBalance: number;
  /** Khoản thu hộ cũ nhất chưa được bù đắp; null khi số dư treo đến từ nguồn khác. */
  oldestUnsettledAt: string | null;
}

export interface WalletDepositQr {
  userId: string;
  suggestedAmount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferContent: string;
  qrImageUrl: string;
}
