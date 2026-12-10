import type { BillingCycle } from "../types/sprint2";
import type {
  ContactUnlockRecord,
  LandlordContactInfo,
  RollingQuotaSummary,
  UnlockContactResult,
} from "../types/sprint4";

export const DAILY_CONTACT_UNLOCK_LIMIT = 5;
export const ROLLING_WINDOW_HOURS = 24;
export const ROLLING_WINDOW_MS = ROLLING_WINDOW_HOURS * 60 * 60 * 1000;

export class DailyQuotaLimitError extends Error {
  code = "DAILY_LIMIT_REACHED" as const;
  quota: RollingQuotaSummary;

  constructor(message: string, quota: RollingQuotaSummary) {
    super(message);
    this.name = "DailyQuotaLimitError";
    this.quota = quota;
  }
}

export function getSavedPropertyDocId(userId: string, propertyId: string): string {
  return `${userId}_${propertyId}`;
}

export function getContactUnlockDocId(
  userId: string,
  propertyId: string
): string {
  return `${userId}_${propertyId}`;
}

export function normalizeUgandaPhone(rawPhone: string): {
  e164: string;
  waDigits: string;
} {
  const cleaned = rawPhone.replace(/[\s\-().]/g, "");
  if (!cleaned) {
    return { e164: "", waDigits: "" };
  }

  let e164 = cleaned;
  if (cleaned.startsWith("+")) {
    e164 = `+${cleaned.slice(1).replace(/\D/g, "")}`;
  } else if (cleaned.startsWith("256")) {
    e164 = `+${cleaned.replace(/\D/g, "")}`;
  } else if (cleaned.startsWith("0")) {
    e164 = `+256${cleaned.slice(1).replace(/\D/g, "")}`;
  } else {
    e164 = `+${cleaned.replace(/\D/g, "")}`;
  }

  return {
    e164,
    waDigits: e164.replace(/^\+/, ""),
  };
}

export function buildPhoneDialUrl(rawPhone: string): string {
  const { e164 } = normalizeUgandaPhone(rawPhone);
  return e164 ? `tel:${e164}` : "";
}

export function buildWhatsAppDeepLink(params: {
  phoneNumber: string;
  listingTitle: string;
  referenceId: string;
  priceUgx: number;
  billingCycle: BillingCycle;
  parishZone?: string;
}): string {
  const { waDigits } = normalizeUgandaPhone(params.phoneNumber);
  if (!waDigits) return "";

  const formattedPrice = `UGX ${params.priceUgx.toLocaleString("en-US")}`;
  const cycleText =
    params.billingCycle === "semester" ? "per semester" : "per month";
  const areaPart = params.parishZone ? ` in ${params.parishZone}` : "";

  const message =
    `Hello! I found your listing on Nyumba Direct and would like to arrange a viewing.\n` +
    `Property: ${params.listingTitle}${areaPart}\n` +
    `Price: ${formattedPrice} ${cycleText}\n` +
    `Ref ID: ${params.referenceId}`;

  return `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`;
}

export function evaluateRollingQuota(
  records: ContactUnlockRecord[],
  nowMs = Date.now(),
  limit = DAILY_CONTACT_UNLOCK_LIMIT
): RollingQuotaSummary {
  const windowStartMs = nowMs - ROLLING_WINDOW_MS;
  const activeMap = new Map<string, ContactUnlockRecord>();

  for (const rec of records) {
    if (rec.unlockedAtMs >= windowStartMs && rec.expiresAtMs > nowMs) {
      const prev = activeMap.get(rec.propertyId);
      if (!prev || rec.unlockedAtMs > prev.unlockedAtMs) {
        activeMap.set(rec.propertyId, rec);
      }
    }
  }

  const activeUnlocks = Array.from(activeMap.values()).sort(
    (a, b) => b.unlockedAtMs - a.unlockedAtMs
  );
  const usedQuota = activeUnlocks.length;
  const remainingQuota = Math.max(0, limit - usedQuota);

  const nextResetAtMs =
    activeUnlocks.length > 0
      ? activeUnlocks.reduce(
          (min, rec) => Math.min(min, rec.expiresAtMs),
          Infinity
        )
      : null;

  return {
    dailyLimit: limit,
    usedQuota,
    remainingQuota,
    nextResetAtMs: Number.isFinite(nextResetAtMs) ? nextResetAtMs : null,
    nextResetAt:
      nextResetAtMs && Number.isFinite(nextResetAtMs)
        ? new Date(nextResetAtMs).toISOString()
        : null,
    activeUnlocks,
  };
}

export function formatResetCountdown(
  nextResetAtMs: number | null,
  nowMs = Date.now()
): string {
  if (!nextResetAtMs || nextResetAtMs <= nowMs) {
    return "available now";
  }
  const diffMs = nextResetAtMs - nowMs;
  const totalMinutes = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

/**
 * Pure deterministic unlock & quota evaluator shared by Sandbox simulation and Shift-Left QA tests.
 * Enforces:
 * 1. Idempotent access for already-unlocked property within 24h (0 extra quota deducted).
 * 2. Hard cap of `DAILY_CONTACT_UNLOCK_LIMIT` (5) distinct properties per rolling 24h window.
 * 3. Automatic capacity recovery as unlocks age past 24 hours.
 */
export function evaluateAndApplyUnlock(params: {
  existingRecords: ContactUnlockRecord[];
  userId: string;
  propertyId: string;
  landlordId: string;
  landlordContact: LandlordContactInfo;
  source?: ContactUnlockRecord["source"];
  nowMs?: number;
  limit?: number;
}): {
  result: UnlockContactResult;
  nextRecords: ContactUnlockRecord[];
} {
  const nowMs = params.nowMs ?? Date.now();
  const limit = params.limit ?? DAILY_CONTACT_UNLOCK_LIMIT;
  const userRecords = params.existingRecords.filter(
    (r) => r.userId === params.userId
  );
  const currentQuota = evaluateRollingQuota(userRecords, nowMs, limit);

  const existingActive = currentQuota.activeUnlocks.find(
    (r) => r.propertyId === params.propertyId
  );

  if (existingActive) {
    return {
      result: {
        alreadyUnlocked: true,
        unlock: existingActive,
        landlordContact:
          existingActive.landlordContact ?? params.landlordContact,
        quota: currentQuota,
      },
      nextRecords: params.existingRecords,
    };
  }

  if (currentQuota.usedQuota >= limit) {
    const countdown = formatResetCountdown(currentQuota.nextResetAtMs, nowMs);
    throw new DailyQuotaLimitError(
      `Daily limit reached (${limit}/${limit} landlord contacts in 24h). Next unlock available in ${countdown}.`,
      currentQuota
    );
  }

  const unlockDocId = getContactUnlockDocId(params.userId, params.propertyId);
  const newUnlock: ContactUnlockRecord = {
    id: unlockDocId,
    userId: params.userId,
    propertyId: params.propertyId,
    landlordId: params.landlordId,
    unlockedAt: new Date(nowMs).toISOString(),
    unlockedAtMs: nowMs,
    expiresAt: new Date(nowMs + ROLLING_WINDOW_MS).toISOString(),
    expiresAtMs: nowMs + ROLLING_WINDOW_MS,
    quotaWindowHours: ROLLING_WINDOW_HOURS,
    source: params.source ?? "sandbox",
    landlordContact: params.landlordContact,
  };

  const nextRecords = [
    newUnlock,
    ...params.existingRecords.filter((r) => r.id !== unlockDocId),
  ];

  const nextQuota = evaluateRollingQuota(
    nextRecords.filter((r) => r.userId === params.userId),
    nowMs,
    limit
  );

  return {
    result: {
      alreadyUnlocked: false,
      unlock: newUnlock,
      landlordContact: params.landlordContact,
      quota: nextQuota,
    },
    nextRecords,
  };
}
