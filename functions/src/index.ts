import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";

const ROLLING_WINDOW_HOURS = 24;
const ROLLING_WINDOW_MS = ROLLING_WINDOW_HOURS * 60 * 60 * 1000;
const DAILY_CONTACT_UNLOCK_LIMIT = 5;

const adminApp = getApps().length > 0 ? getApp() : initializeApp();
const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp);

interface PropertyDoc {
  landlordId: string;
  title: string;
  priceUgx: number;
  billingCycle: "monthly" | "semester";
  status: string;
  isDeleted: boolean;
}

interface LandlordDoc {
  fullName?: string;
  phoneNumber?: string;
  isLandlord?: boolean;
}

interface UnlockDoc {
  userId: string;
  propertyId: string;
  landlordId: string;
  unlockedAt: string;
  unlockedAtMs: number;
  expiresAt: string;
  expiresAtMs: number;
  quotaWindowHours: number;
  source: "cloud_function" | "firestore_fallback";
}

function setCorsHeaders(res: { set: (k: string, v: string) => void }): void {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

/**
 * Cloud Function: unlockLandlordContact (Sprint 4 US-402)
 *
 * Security & Anti-Scraping Guarantees:
 * 1. Verifies caller Firebase ID token via Admin Auth.
 * 2. Checks prior unlock for `(userId, propertyId)` within 24h (idempotent — zero extra quota charged).
 * 3. Counts unlocks within the rolling 24h window and enforces max 5 distinct properties per 24h.
 * 4. Reads landlord phoneNumber server-side from `users/{landlordId}` without exposing user PII in Firestore list rules.
 */
export const unlockLandlordContact = onRequest(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    res.status(204).send("");
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!idToken) {
    res.status(401).json({
      code: "UNAUTHENTICATED",
      error: "Sign in via WhatsApp OTP before unlocking landlord contacts.",
    });
    return;
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    res.status(401).json({
      code: "UNAUTHENTICATED",
      error: "Invalid or expired authentication session. Please sign in again.",
    });
    return;
  }

  const propertyId =
    typeof req.body?.propertyId === "string" ? req.body.propertyId.trim() : "";

  if (!propertyId || !/^[a-zA-Z0-9_\-:+]{1,128}$/.test(propertyId)) {
    res.status(400).json({
      code: "INVALID_ARGUMENT",
      error: "A valid propertyId is required.",
    });
    return;
  }

  const nowMs = Date.now();
  const windowStartMs = nowMs - ROLLING_WINDOW_MS;

  try {
    const propertySnap = await adminDb
      .collection("properties")
      .doc(propertyId)
      .get();

    if (!propertySnap.exists) {
      res.status(404).json({
        code: "NOT_FOUND",
        error: "Property listing no longer exists.",
      });
      return;
    }

    const property = propertySnap.data() as PropertyDoc;
    if (property.isDeleted || property.status !== "active") {
      res.status(409).json({
        code: "FAILED_PRECONDITION",
        error: "Contact unlocks are only available for active property listings.",
      });
      return;
    }

    const landlordSnap = await adminDb
      .collection("users")
      .doc(property.landlordId)
      .get();

    const landlordData = (landlordSnap.data() ?? {}) as LandlordDoc;
    if (!landlordSnap.exists || !landlordData.phoneNumber) {
      res.status(404).json({
        code: "NOT_FOUND",
        error: "Landlord verified contact number is unavailable.",
      });
      return;
    }

    const unlockDocId = `${uid}_${propertyId}`;
    const unlockDocRef = adminDb.collection("contactUnlocks").doc(unlockDocId);

    const txResult = await adminDb.runTransaction(async (tx) => {
      const existingUnlockSnap = await tx.get(unlockDocRef);
      const windowQuery = adminDb
        .collection("contactUnlocks")
        .where("userId", "==", uid)
        .where("unlockedAtMs", ">=", windowStartMs);
      const windowSnap = await tx.get(windowQuery);

      const activeRecords = windowSnap.docs
        .map((d) => d.data() as UnlockDoc)
        .filter((rec) => rec.expiresAtMs > nowMs);

      const existingUnlock = existingUnlockSnap.exists
        ? (existingUnlockSnap.data() as UnlockDoc)
        : null;

      // Idempotent path: property already unlocked within the active 24h window
      if (existingUnlock && existingUnlock.expiresAtMs > nowMs) {
        const oldestExpiresAtMs = activeRecords.reduce(
          (min, item) => Math.min(min, item.expiresAtMs),
          existingUnlock.expiresAtMs
        );
        return {
          status: "already_unlocked" as const,
          unlock: existingUnlock,
          usedQuota: activeRecords.length,
          remainingQuota: Math.max(
            0,
            DAILY_CONTACT_UNLOCK_LIMIT - activeRecords.length
          ),
          nextResetAt: new Date(oldestExpiresAtMs).toISOString(),
        };
      }

      // Rolling 24-hour anti-scraping limit reached
      if (activeRecords.length >= DAILY_CONTACT_UNLOCK_LIMIT) {
        const oldestExpiresAtMs = activeRecords.reduce(
          (min, item) => Math.min(min, item.expiresAtMs),
          nowMs + ROLLING_WINDOW_MS
        );
        return {
          status: "limit_reached" as const,
          unlock: null,
          usedQuota: activeRecords.length,
          remainingQuota: 0,
          nextResetAt: new Date(oldestExpiresAtMs).toISOString(),
        };
      }

      const newUnlock: UnlockDoc = {
        userId: uid,
        propertyId,
        landlordId: property.landlordId,
        unlockedAt: new Date(nowMs).toISOString(),
        unlockedAtMs: nowMs,
        expiresAt: new Date(nowMs + ROLLING_WINDOW_MS).toISOString(),
        expiresAtMs: nowMs + ROLLING_WINDOW_MS,
        quotaWindowHours: ROLLING_WINDOW_HOURS,
        source: "cloud_function",
      };

      tx.set(unlockDocRef, newUnlock);

      const nextUsed = activeRecords.length + 1;
      const oldestExpiresAtMs = activeRecords.reduce(
        (min, item) => Math.min(min, item.expiresAtMs),
        newUnlock.expiresAtMs
      );

      return {
        status: "unlocked" as const,
        unlock: newUnlock,
        usedQuota: nextUsed,
        remainingQuota: Math.max(0, DAILY_CONTACT_UNLOCK_LIMIT - nextUsed),
        nextResetAt: new Date(oldestExpiresAtMs).toISOString(),
      };
    });

    if (txResult.status === "limit_reached") {
      res.status(429).json({
        code: "DAILY_LIMIT_REACHED",
        error: `Daily limit reached: you can unlock up to ${DAILY_CONTACT_UNLOCK_LIMIT} landlord contacts per 24 hours.`,
        dailyLimit: DAILY_CONTACT_UNLOCK_LIMIT,
        usedQuota: txResult.usedQuota,
        remainingQuota: 0,
        nextResetAt: txResult.nextResetAt,
      });
      return;
    }

    res.status(200).json({
      alreadyUnlocked: txResult.status === "already_unlocked",
      unlock: txResult.unlock,
      landlordContact: {
        landlordId: property.landlordId,
        fullName: landlordData.fullName?.trim() || "Verified Landlord",
        phoneNumber: landlordData.phoneNumber,
        isVerifiedLandlord: Boolean(landlordData.isLandlord ?? true),
      },
      dailyLimit: DAILY_CONTACT_UNLOCK_LIMIT,
      usedQuota: txResult.usedQuota,
      remainingQuota: txResult.remainingQuota,
      nextResetAt: txResult.nextResetAt,
    });
  } catch (err) {
    console.error("unlockLandlordContact failed:", err);
    res.status(500).json({
      code: "INTERNAL",
      error: "Could not verify contact unlock quota right now. Please retry.",
    });
  }
});
