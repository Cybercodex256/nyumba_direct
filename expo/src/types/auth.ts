export type ActiveRoleMode = "tenant" | "landlord";

export type VerificationStatus =
  | "unverified"
  | "pending"
  | "approved"
  | "rejected";

export type VerificationDocumentType =
  | "national_id"
  | "land_title"
  | "lc1_letter";

export interface UserProfile {
  uid: string;
  phoneNumber: string;
  fullName: string;
  isTenant: boolean;
  isLandlord: boolean;
  isAdmin: boolean;
  isPhoneVerified: boolean;
  activeMode: ActiveRoleMode;
  createdAt: string;
  updatedAt: string;
}

export interface UploadedDocumentFile {
  uri: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  cloudinaryUrl?: string;
  cloudinaryPublicId?: string;
}

export interface LandlordVerificationPayload {
  userId: string;
  documentType: VerificationDocumentType;
  documentNumber: string;
  idFront: UploadedDocumentFile;
  idBack: UploadedDocumentFile | null;
  ownershipProof: UploadedDocumentFile;
}

export interface LandlordVerificationRecord {
  id: string;
  userId: string;
  applicantName: string;
  applicantPhone: string;
  documentType: VerificationDocumentType;
  documentNumber: string;
  documentUrls: string[];
  cloudinaryPublicIds: string[];
  status: Exclude<VerificationStatus, "unverified">;
  rejectionReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}
