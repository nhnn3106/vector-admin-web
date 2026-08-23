// Types for payment-service wallet & advance features

export interface Wallet {
  id: number;
  userId: number;
  balance: number;
  holdBalance: number;
  codHoldingBalance: number;
  codLimit: number;
  isCodLocked: boolean;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface DriverAdvanceT0 {
  id: number;
  advanceCode: string;
  driverId: number;
  manifestId: string;
  manifestCode: string;
  tripEarnings: number;
  feeRate: number;      // e.g. 0.015 = 1.5%
  feeAmount: number;
  netDisbursed: number;
  status: 'DISBURSED' | 'REVERSED' | string;
  disbursedAt: string;
}

export interface PaymentTransaction {
  id: number;
  amount: number;
  orderId?: string;
  transactionType:
    | 'DEPOSIT'
    | 'COD_COLLECTED'
    | 'COD_SETTLEMENT'
    | 'ADVANCE_T0_DISBURSEMENT'
    | 'WITHDRAWAL'
    | string;
  status: 'SUCCESS' | 'PENDING' | 'FAILED' | string;
  referenceCode?: string;
  description?: string;
  createdAt: string;
}

export interface CodSettlementQrDto {
  driverId: number;
  amountToSettle: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferContent: string;
  qrImageUrl: string;
}

export interface DriverAdvanceRequestDto {
  driverId: number;
  manifestId: string;
  manifestCode?: string;
  tripEarnings: number;
}
