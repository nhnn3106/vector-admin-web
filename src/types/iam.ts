export type VerifyStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface DriverKycResponse {
  id: string;
  userId: string;
  phoneNumber?: string;
  email?: string;
  fullName: string;
  /** Ảnh chân dung (selfie khi đăng ký). */
  avatarUrl?: string | null;
  nationalId: string;
  nationalIdFrontUrl: string;
  nationalIdBackUrl: string;
  licenseNumber: string;
  licenseClass: string;
  licenseFrontUrl: string;
  licenseBackUrl: string;
  /** Self-declared vehicle (giấy đăng kiểm), joined 1:1 from DriverVehicleDocument. Null when the driver hasn't submitted a vehicle yet. */
  vehicleImageUrl: string | null;
  vehiclePlateNumber: string | null;
  vehicleType: string | null;
  vehicleBrand: string | null;
  vehicleMaxWeightKg: number | null;
  vehicleBoxLengthCm: number | null;
  vehicleBoxWidthCm: number | null;
  vehicleBoxHeightCm: number | null;
  vehicleInspectionExpiryDate: string | null;
  /** Năng lực lạnh iam suy từ "Loại phương tiện" trên đăng kiểm. */
  vehicleRefrigeration?: Refrigeration | null;
  /** Quyết định riêng của admin về năng lực lạnh; null = chưa duyệt. */
  refrigerationApproved?: boolean | null;
  refrigerationRejectReason?: string | null;
  verifyStatus: VerifyStatus;
  rejectReason?: string;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EnterpriseKycResponse {
  id: string;
  userId: string;
  phoneNumber?: string;
  email?: string;
  companyLegalName: string;
  taxCode: string;
  businessLicenseUrl: string;
  longitude?: number;
  latitude?: number;
  streetAddress: string;
  verifyStatus: VerifyStatus;
  rejectReason?: string;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VerifyRequest {
  status: VerifyStatus;
  rejectReason?: string;
  /** Bắt buộc khi duyệt tài xế có xe lạnh. */
  refrigerationApproved?: boolean;
  refrigerationRejectReason?: string;
}

export type Refrigeration = 'NONE' | 'CHILLED' | 'FROZEN';

// Pagination generic response
export interface PageResponse<T> {
  content: T[];
  pageable: {
    pageNumber: number;
    pageSize: number;
  };
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}
