import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { getFirebaseServices } from "../config/firebase";
import type { PropertyListing } from "../types/sprint2";
import type {
  ContactUnlockRecord,
  LandlordContactInfo,
  SavedPropertyRecord,
  UnlockContactResult,
} from "../types/sprint4";
import {
  DAILY_CONTACT_UNLOCK_LIMIT,
  DailyQuotaLimitError,
  ROLLING_WINDOW_HOURS,
  ROLLING_WINDOW_MS,
  evaluateRollingQuota,
  formatResetCountdown,
  getContactUnlockDocId,
  getSavedPropertyDocId,
} from "../utils/leadConnection";

const CLOUD_FUNCTIONS_BASE_URL =
  (import.meta.env.VITE_CLOUD_FUNCTIONS_URL as string | undefined) ?? "";

const SANDBOX_LANDLORD_DIRECTORY: Record<string, LandlordContactInfo> = {
  usr_edwin_256: {
    landlordId: "usr_edwin_256",
    fullName: "Kamugisha Edwin",
    phoneNumber: "+256770123456",
    isVerifiedLandlord: true,
  },
  usr_sarah_namukasa: {
    landlordId: "usr_sarah_namukasa",
    fullName: "Sarah Namukasa",
    phoneNumber: "+256772418902",
    isVerifiedLandlord: true,
  },
  usr_grace_okello: {
    landlordId: "usr_grace_okello",
    fullName: "Grace Okello",
    phoneNumber: "+256701884321",
    isVerifiedLandlord: true,
  },
  usr_peter_ssemakula: {
    landlordId: "usr_peter_ssemakula",
    fullName: "Peter Ssemakula",
    phoneNumber: "+256782559014",
    isVerifiedLandlord: true,
  },
  usr_other_landlord: {
    landlordId: "usr_other_landlord",
    fullName: "Moses Kigozi",
    phoneNumber: "+256752310488",
    isVerifiedLandlord: true,
  },
};

export function resolveSandboxLandlordContact(
  landlordId: string,
  currentUser?: { uid: string; fullName: string; phoneNumber: string; isLandlord: boolean }
): LandlordContactInfo {
  if (currentUser && currentUser.uid === landlordId) {
    return {
      landlordId,
      fullName: currentUser.fullName || "Verified Landlord",
      phoneNumber: currentUser.phoneNumber,
      isVerifiedLandlord: currentUser.isLandlord,
    };
  }
  return (
    SANDBOX_LANDLORD_DIRECTORY[landlordId] ?? {
      landlordId,
      fullName: "Verified Landlord",
      phoneNumber: "+256772000101",
      isVerifiedLandlord: true,
    }
  );
}

export function getCloudFunctionUnlockUrl(): string | null {
  const trimmed = CLOUD_FUNCTIONS_BASE_URL.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  if (trimmed.endsWith("/unlockLandlordContact")) return trimmed;
  return `${trimmed}/unlockLandlordContact`;
}

export async function fetchLiveSavedProperties(
  userId: string
): Promise<SavedPropertyRecord[]> {
  const { auth, db } = getFirebaseServices();
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    return [];
  }
  const q = query(
    collection(db, "savedProperties"),
    where("userId", "==", userId),
    limit(100)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SavedPropertyRecord, "id">),
    }))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function saveLiveProperty(
  userId: string,
  propertyId: string
): Promise<SavedPropertyRecord> {
  const { auth, db } = getFirebaseServices();
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    throw new Error("Sign in via WhatsApp OTP to save properties.");
  }
  const docId = getSavedPropertyDocId(userId, propertyId);
  const record: Omit<SavedPropertyRecord, "id"> = {
    userId,
    propertyId,
    savedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, "savedProperties", docId), record);
  return { id: docId, ...record };
}

export async function unsaveLiveProperty(
  userId: string,
  propertyId: string
): Promise<void> {
  const { auth, db } = getFirebaseServices();
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    throw new Error("Sign in via WhatsApp OTP to manage saved properties.");
  }
  const docId = getSavedPropertyDocId(userId, propertyId);
  await deleteDoc(doc(db, "savedProperties", docId));
}

export async function fetchLiveContactUnlocks(
  userId: string
): Promise<ContactUnlockRecord[]> {
  const { auth, db } = getFirebaseServices();
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    return [];
  }
  const q = query(
    collection(db, "contactUnlocks"),
    where("userId", "==", userId),
    limit(50)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ContactUnlockRecord, "id">),
    }))
    .sort((a, b) => b.unlockedAtMs - a.unlockedAtMs);
}

/**
 * Unlock Landlord Contact (Sprint 4 US-402)
 * 1. Primary: Calls Firebase Cloud Function `unlockLandlordContact` with Bearer ID token.
 * 2. Fallback: If Cloud Function URL is unconfigured or unavailable on Spark tier,
 *    evaluates the rolling 24h cap and writes `contactUnlocks/{userId}_{propertyId}` in Firestore.
 */
export async function unlockLiveLandlordContact(params: {
  userId: string;
  property: PropertyListing;
}): Promise<UnlockContactResult> {
  const { auth, db } = getFirebaseServices();
  if (!auth.currentUser || auth.currentUser.uid !== params.userId) {
    throw new Error("Sign in via WhatsApp OTP before unlocking landlord contacts.");
  }

  const fnUrl = getCloudFunctionUnlockUrl();
  if (fnUrl) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const response = await fetch(fnUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ propertyId: params.property.id }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok && data?.unlock) {
        const unlocks = await fetchLiveContactUnlocks(params.userId).catch(
          () => [data.unlock as ContactUnlockRecord]
        );
        const quota = evaluateRollingQuota(unlocks, Date.now());
        return {
          alreadyUnlocked: Boolean(data.alreadyUnlocked),
          unlock: {
            id: data.unlock.id ?? getContactUnlockDocId(params.userId, params.property.id),
            ...data.unlock,
            landlordContact: data.landlordContact,
          },
          landlordContact: data.landlordContact,
          quota,
        };
      }

      if (response.status === 429 || data?.code === "DAILY_LIMIT_REACHED") {
        const unlocks = await fetchLiveContactUnlocks(params.userId).catch(
          () => []
        );
        const quota = evaluateRollingQuota(unlocks, Date.now());
        throw new DailyQuotaLimitError(
          data?.error ||
            `Daily limit reached (${DAILY_CONTACT_UNLOCK_LIMIT}/${DAILY_CONTACT_UNLOCK_LIMIT} properties per 24h).`,
          quota
        );
      }

      if (response.status === 401 || response.status === 403) {
        throw new Error(data?.error || "Authentication required to unlock contact.");
      }
      // On 404/500/not deployed yet, fall through cleanly to Spark Firestore fallback
    } catch (err) {
      if (err instanceof DailyQuotaLimitError) {
        throw err;
      }
      // Network error or Cloud Function not deployed yet -> fall back to Firestore ledger
    }
  }

  // -------------------- Spark / Firestore Fallback Path --------------------
  const nowMs = Date.now();
  const existingUnlocks = await fetchLiveContactUnlocks(params.userId);
  const quotaBefore = evaluateRollingQuota(existingUnlocks, nowMs);

  const alreadyActive = quotaBefore.activeUnlocks.find(
    (u) => u.propertyId === params.property.id
  );

  // Attempt owner/admin user lookup; if blocked by Pillar 6 PII rules, keep phone null and flag Blaze function
  const resolveContactFallback = async (): Promise<LandlordContactInfo> => {
    try {
      const landlordSnap = await getDoc(
        doc(db, "users", params.property.landlordId)
      );
      if (landlordSnap.exists()) {
        const lData = landlordSnap.data() as {
          fullName?: string;
          phoneNumber?: string;
          isLandlord?: boolean;
        };
        if (lData.phoneNumber) {
          return {
            landlordId: params.property.landlordId,
            fullName: lData.fullName || "Verified Landlord",
            phoneNumber: lData.phoneNumber,
            isVerifiedLandlord: Boolean(lData.isLandlord ?? true),
          };
        }
      }
    } catch {
      // Expected on Spark without Cloud Function when non-owner reads users/{landlordId}
    }
    return {
      landlordId: params.property.landlordId,
      fullName: "Verified Landlord",
      phoneNumber: null,
      isVerifiedLandlord: true,
      requiresCloudFunction: true,
    };
  };

  if (alreadyActive) {
    const landlordContact =
      alreadyActive.landlordContact ?? (await resolveContactFallback());
    return {
      alreadyUnlocked: true,
      unlock: alreadyActive,
      landlordContact,
      quota: quotaBefore,
    };
  }

  if (quotaBefore.usedQuota >= DAILY_CONTACT_UNLOCK_LIMIT) {
    const countdown = formatResetCountdown(quotaBefore.nextResetAtMs, nowMs);
    throw new DailyQuotaLimitError(
      `Daily limit reached (${DAILY_CONTACT_UNLOCK_LIMIT}/${DAILY_CONTACT_UNLOCK_LIMIT} landlord contacts in 24h). Next unlock available in ${countdown}.`,
      quotaBefore
    );
  }

  const unlockId = getContactUnlockDocId(params.userId, params.property.id);
  const recordPayload = {
    userId: params.userId,
    propertyId: params.property.id,
    landlordId: params.property.landlordId,
    unlockedAt: new Date(nowMs).toISOString(),
    unlockedAtMs: nowMs,
    expiresAt: new Date(nowMs + ROLLING_WINDOW_MS).toISOString(),
    expiresAtMs: nowMs + ROLLING_WINDOW_MS,
    quotaWindowHours: ROLLING_WINDOW_HOURS,
    source: "firestore_fallback" as const,
  };

  await setDoc(doc(db, "contactUnlocks", unlockId), recordPayload);
  const landlordContact = await resolveContactFallback();

  const createdUnlock: ContactUnlockRecord = {
    id: unlockId,
    ...recordPayload,
    landlordContact,
  };

  const quotaAfter = evaluateRollingQuota(
    [createdUnlock, ...existingUnlocks.filter((u) => u.id !== unlockId)],
    nowMs
  );

  return {
    alreadyUnlocked: false,
    unlock: createdUnlock,
    landlordContact,
    quota: quotaAfter,
  };
}
