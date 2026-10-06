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
  | 'ADVANCE_T0_DISBURSEMENT'
  | 'GROSS_EARNING'
  | 'PLATFORM_FEE_DEDUCTION'
  | 'MARGIN_LOAN_DISBURSEMENT'
  | 'MARGIN_LOAN_REPAYMENT'
  | 'NET_PAYOUT'
  | 'DRIVER_ESCROW_HOLD'
  | 'DRIVER_ESCROW_REFUND'
  | 'DRIVER_ESCROW_REMITTED'
  | 'COD_REMITTANCE_TO_BUSINESS'
  | 'SHIPPING_FEE_PAYOUT'
  | 'UNMATCHED_SEPAY_TRANSFER'
  | 'RETURN_FEE_CHARGE'
  | 'SHIPPING_FEE_CHARGE';

export type TransactionStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'NEEDS_REVIEW';

export interface Wallet {
  id: number;
  userId: string;
  balance: number;
  /** Tiền đang giữ cho các đơn chưa hoàn thành (escrow ký quỹ theo đơn). */
  holdBalance: number;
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
  /** BALANCE = rút tiền thường; COLLATERAL = hoàn ký quỹ (không thu phí). */
  source?: 'BALANCE' | 'COLLATERAL';
  /** Ảnh VietQR để quét chuyển khoản tới người rút (chỉ có trong danh sách chờ duyệt). */
  transferQrUrl?: string | null;
  /** Nội dung chuyển khoản gắn trong transferQrUrl. */
  transferContent?: string | null;
  rejectReason?: string | null;
  processedBy?: string | null;
  requestedAt: string;
  processedAt?: string | null;
}

export interface BankAccount {
  id: number;
  userId: string;
  /** Mã ngân hàng theo chuẩn VietQR, ví dụ MB, VCB, TCB. */
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BankAccountCreate {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  isDefault?: boolean;
}

export interface WithdrawalCreate {
  amount: number;
  bankAccountId?: number;
}

export interface WalletDepositQr {
  userId: string;
  suggestedAmount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferContent: string;
  qrImageUrl: string;
  /** Mã ngắn trong transferContent hết hạn sau mốc này (ISO-8601, LocalDateTime backend không có 'Z'). */
  expiresAt: string;
}
