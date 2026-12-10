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
import { auth, db } from "../config/firebase";
import type { PropertyListing } from "../types/property";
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
  process.env.EXPO_PUBLIC_CLOUD_FUNCTIONS_URL ?? "";

function getCloudFunctionUnlockUrl(): string | null {
  const trimmed = CLOUD_FUNCTIONS_BASE_URL.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  if (trimmed.endsWith("/unlockLandlordContact")) return trimmed;
  return `${trimmed}/unlockLandlordContact`;
}

export async function fetchSavedProperties(
  userId: string
): Promise<SavedPropertyRecord[]> {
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

export async function savePropertyToWishlist(
  userId: string,
  propertyId: string
): Promise<SavedPropertyRecord> {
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

export async function removePropertyFromWishlist(
  userId: string,
  propertyId: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    throw new Error("Sign in via WhatsApp OTP to manage saved properties.");
  }
  const docId = getSavedPropertyDocId(userId, propertyId);
  await deleteDoc(doc(db, "savedProperties", docId));
}

export async function fetchContactUnlocks(
  userId: string
): Promise<ContactUnlockRecord[]> {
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

export async function unlockLandlordContact(params: {
  userId: string;
  property: PropertyListing;
}): Promise<UnlockContactResult> {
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
        const unlocks = await fetchContactUnlocks(params.userId).catch(() => [
          data.unlock as ContactUnlockRecord,
        ]);
        const quota = evaluateRollingQuota(unlocks, Date.now());
        return {
          alreadyUnlocked: Boolean(data.alreadyUnlocked),
          unlock: {
            id:
              data.unlock.id ??
              getContactUnlockDocId(params.userId, params.property.id),
            ...data.unlock,
            landlordContact: data.landlordContact,
          },
          landlordContact: data.landlordContact,
          quota,
        };
      }

      if (response.status === 429 || data?.code === "DAILY_LIMIT_REACHED") {
        const unlocks = await fetchContactUnlocks(params.userId).catch(() => []);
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
    } catch (err) {
      if (err instanceof DailyQuotaLimitError) {
        throw err;
      }
      // Fall back to Firestore ledger if Cloud Function is not deployed on Spark tier
    }
  }

  const nowMs = Date.now();
  const existingUnlocks = await fetchContactUnlocks(params.userId);
  const quotaBefore = evaluateRollingQuota(existingUnlocks, nowMs);
  const alreadyActive = quotaBefore.activeUnlocks.find(
    (u) => u.propertyId === params.property.id
  );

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
      // Blocked by Pillar 6 PII rules without Cloud Function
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
