export interface SavedPropertyRecord {
  id: string; // deterministic: {userId}_{propertyId}
  userId: string;
  propertyId: string;
  savedAt: string;
}

export interface LandlordContactInfo {
  landlordId: string;
  fullName: string;
  phoneNumber: string | null;
  isVerifiedLandlord: boolean;
  requiresCloudFunction?: boolean;
}

export interface ContactUnlockRecord {
  id: string; // deterministic: {userId}_{propertyId}
  userId: string;
  propertyId: string;
  landlordId: string;
  unlockedAt: string;
  unlockedAtMs: number;
  expiresAt: string;
  expiresAtMs: number;
  quotaWindowHours: number;
  source: "cloud_function" | "firestore_fallback" | "sandbox";
  landlordContact?: LandlordContactInfo;
}

export interface RollingQuotaSummary {
  dailyLimit: number;
  usedQuota: number;
  remainingQuota: number;
  nextResetAtMs: number | null;
  nextResetAt: string | null;
  activeUnlocks: ContactUnlockRecord[];
}

export interface UnlockContactResult {
  alreadyUnlocked: boolean;
  unlock: ContactUnlockRecord;
  landlordContact: LandlordContactInfo;
  quota: RollingQuotaSummary;
}
