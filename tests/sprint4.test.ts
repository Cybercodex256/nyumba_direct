import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DAILY_CONTACT_UNLOCK_LIMIT,
  DailyQuotaLimitError,
  ROLLING_WINDOW_HOURS,
  ROLLING_WINDOW_MS,
  buildPhoneDialUrl,
  buildWhatsAppDeepLink,
  evaluateAndApplyUnlock,
  evaluateRollingQuota,
  formatResetCountdown,
  getContactUnlockDocId,
  getSavedPropertyDocId,
  normalizeUgandaPhone,
} from "../src/utils/leadConnection";
import {
  DAILY_CONTACT_UNLOCK_LIMIT as EXPO_DAILY_CONTACT_UNLOCK_LIMIT,
  DailyQuotaLimitError as ExpoDailyQuotaLimitError,
  buildPhoneDialUrl as expoBuildPhoneDialUrl,
  buildWhatsAppDeepLink as expoBuildWhatsAppDeepLink,
  evaluateAndApplyUnlock as expoEvaluateAndApplyUnlock,
  evaluateRollingQuota as expoEvaluateRollingQuota,
  getSavedPropertyDocId as expoGetSavedPropertyDocId,
  normalizeUgandaPhone as expoNormalizeUgandaPhone,
} from "../expo/src/utils/leadConnection";
import type {
  ContactUnlockRecord,
  LandlordContactInfo,
} from "../src/types/sprint4";

const ROOT = process.cwd();

function makeLandlordContact(id = "usr_landlord_1"): LandlordContactInfo {
  return {
    landlordId: id,
    fullName: "Sarah Namukasa",
    phoneNumber: "+256772418902",
    isVerifiedLandlord: true,
  };
}

describe("Sprint 4: Lead Connection & Anti-Spam Guardrails (V2)", () => {
  describe("US-401: Saved Properties & Wishlist Persistence", () => {
    it("generates deterministic user-property keys across Web & Expo", () => {
      assert.equal(
        getSavedPropertyDocId("usr_edwin_256", "prop_ntinda_101"),
        "usr_edwin_256_prop_ntinda_101"
      );
      assert.equal(
        expoGetSavedPropertyDocId("usr_edwin_256", "prop_ntinda_101"),
        "usr_edwin_256_prop_ntinda_101"
      );
      assert.equal(
        getContactUnlockDocId("usr_edwin_256", "prop_ntinda_101"),
        "usr_edwin_256_prop_ntinda_101"
      );
    });

    it("wires Saved Wishlist entry points in both Browse header and Tenant Account screen", () => {
      const webFiles = [
        "src/components/mobile/SavedWishlistPreview.tsx",
        "src/components/mobile/PropertyDetailSheet.tsx",
        "src/components/mobile/TenantBrowsePreview.tsx",
        "src/components/mobile/ProfileRolePreview.tsx",
        "src/App.tsx",
      ];
      const expoFiles = [
        "expo/src/screens/SavedWishlistScreen.tsx",
        "expo/src/components/PropertyDetailModal.tsx",
        "expo/src/screens/TenantBrowseScreen.tsx",
        "expo/src/screens/ProfileRoleScreen.tsx",
        "expo/App.tsx",
      ];

      for (const rel of [...webFiles, ...expoFiles]) {
        assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing ${rel}`);
      }

      const webProfile = fs.readFileSync(
        path.join(ROOT, "src/components/mobile/ProfileRolePreview.tsx"),
        "utf8"
      );
      const expoProfile = fs.readFileSync(
        path.join(ROOT, "expo/src/screens/ProfileRoleScreen.tsx"),
        "utf8"
      );
      const webBrowse = fs.readFileSync(
        path.join(ROOT, "src/components/mobile/TenantBrowsePreview.tsx"),
        "utf8"
      );
      const expoBrowse = fs.readFileSync(
        path.join(ROOT, "expo/src/screens/TenantBrowseScreen.tsx"),
        "utf8"
      );
      const webWishlist = fs.readFileSync(
        path.join(ROOT, "src/components/mobile/SavedWishlistPreview.tsx"),
        "utf8"
      );
      const expoWishlist = fs.readFileSync(
        path.join(ROOT, "expo/src/screens/SavedWishlistScreen.tsx"),
        "utf8"
      );

      for (const code of [webProfile, expoProfile]) {
        assert.ok(code.includes("Saved Wishlist"));
        assert.ok(code.includes("onNavigateWishlist"));
      }
      for (const code of [webBrowse, expoBrowse]) {
        assert.ok(code.includes("onOpenWishlist"));
        assert.ok(code.includes("onToggleSave"));
      }
      for (const code of [webWishlist, expoWishlist]) {
        assert.ok(code.includes("No saved homes yet"));
        assert.ok(code.includes("Explore Rentals"));
        assert.ok(code.includes("No longer active ("));
      }
    });
  });

  describe("US-402: Rolling 24h Quota Enforcement, Idempotency & Deep Links", () => {
    it("configures daily cap at 5 properties per 24 rolling hours on Web & Expo", () => {
      assert.equal(DAILY_CONTACT_UNLOCK_LIMIT, 5);
      assert.equal(EXPO_DAILY_CONTACT_UNLOCK_LIMIT, 5);
      assert.equal(ROLLING_WINDOW_HOURS, 24);
      assert.equal(ROLLING_WINDOW_MS, 24 * 60 * 60 * 1000);
    });

    it("allows 1..5 distinct unlocks, stays idempotent on revisit, rejects 6th, and resets after 24h", () => {
      const t0 = Date.UTC(2026, 11, 8, 9, 0, 0);
      let ledger: ContactUnlockRecord[] = [];

      // Unlock 5 distinct properties spaced 1 hour apart
      for (let i = 1; i <= 5; i++) {
        const now = t0 + (i - 1) * 60 * 60 * 1000;
        const { result, nextRecords } = evaluateAndApplyUnlock({
          existingRecords: ledger,
          userId: "usr_tenant_a",
          propertyId: `prop_${i}`,
          landlordId: `usr_landlord_${i}`,
          landlordContact: makeLandlordContact(`usr_landlord_${i}`),
          nowMs: now,
        });
        ledger = nextRecords;
        assert.equal(result.alreadyUnlocked, false);
        assert.equal(result.quota.usedQuota, i);
        assert.equal(result.quota.remainingQuota, 5 - i);
      }

      // Idempotency: Re-opening property #2 within 24h costs 0 quota and succeeds
      const revisitTime = t0 + 4 * 60 * 60 * 1000 + 5 * 60 * 1000;
      const revisit = evaluateAndApplyUnlock({
        existingRecords: ledger,
        userId: "usr_tenant_a",
        propertyId: "prop_2",
        landlordId: "usr_landlord_2",
        landlordContact: makeLandlordContact("usr_landlord_2"),
        nowMs: revisitTime,
      });
      assert.equal(revisit.result.alreadyUnlocked, true);
      assert.equal(revisit.result.quota.usedQuota, 5);
      assert.equal(revisit.result.quota.remainingQuota, 0);
      assert.equal(revisit.nextRecords.length, 5);

      // Quota Rejection: 6th distinct property within rolling 24h must throw DailyQuotaLimitError
      assert.throws(
        () =>
          evaluateAndApplyUnlock({
            existingRecords: ledger,
            userId: "usr_tenant_a",
            propertyId: "prop_6",
            landlordId: "usr_landlord_6",
            landlordContact: makeLandlordContact("usr_landlord_6"),
            nowMs: revisitTime,
          }),
        (err: unknown) => {
          assert.ok(err instanceof DailyQuotaLimitError);
          assert.equal(err.code, "DAILY_LIMIT_REACHED");
          assert.equal(err.quota.usedQuota, 5);
          assert.equal(err.quota.remainingQuota, 0);
          return true;
        }
      );

      // Multi-tenant isolation: Tenant B still has full 5/5 quota at the exact same timestamp
      const tenantB = evaluateAndApplyUnlock({
        existingRecords: ledger,
        userId: "usr_tenant_b",
        propertyId: "prop_6",
        landlordId: "usr_landlord_6",
        landlordContact: makeLandlordContact("usr_landlord_6"),
        nowMs: revisitTime,
      });
      assert.equal(tenantB.result.quota.usedQuota, 1);
      assert.equal(tenantB.result.quota.remainingQuota, 4);

      // Rolling 24h reset: 1ms after prop_1 expires, slot #1 becomes available again!
      const afterFirstExpiry = t0 + ROLLING_WINDOW_MS + 1;
      const summaryAfterExpiry = evaluateRollingQuota(
        ledger.filter((r) => r.userId === "usr_tenant_a"),
        afterFirstExpiry
      );
      assert.equal(summaryAfterExpiry.usedQuota, 4);
      assert.equal(summaryAfterExpiry.remainingQuota, 1);

      const sixthUnlock = evaluateAndApplyUnlock({
        existingRecords: ledger,
        userId: "usr_tenant_a",
        propertyId: "prop_6",
        landlordId: "usr_landlord_6",
        landlordContact: makeLandlordContact("usr_landlord_6"),
        nowMs: afterFirstExpiry,
      });
      assert.equal(sixthUnlock.result.alreadyUnlocked, false);
      assert.equal(sixthUnlock.result.quota.usedQuota, 5);
      assert.equal(sixthUnlock.result.quota.remainingQuota, 0);

      // Verify Expo parity helper produces identical quota & rejection semantics
      assert.throws(
        () =>
          expoEvaluateAndApplyUnlock({
            existingRecords: ledger,
            userId: "usr_tenant_a",
            propertyId: "prop_7",
            landlordId: "usr_landlord_7",
            landlordContact: makeLandlordContact("usr_landlord_7"),
            nowMs: revisitTime,
          }),
        (err: unknown) => err instanceof ExpoDailyQuotaLimitError
      );
      assert.equal(
        expoEvaluateRollingQuota(
          ledger.filter((r) => r.userId === "usr_tenant_a"),
          afterFirstExpiry
        ).remainingQuota,
        1
      );
    });

    it("formats countdown labels cleanly and generates valid Ugandan tel: and wa.me deep links", () => {
      const base = Date.UTC(2026, 11, 8, 9, 0, 0);
      assert.equal(formatResetCountdown(base + 3 * 60 * 60 * 1000 + 25 * 60 * 1000, base), "3h 25m");
      assert.equal(formatResetCountdown(base + 45 * 60 * 1000, base), "45m");
      assert.equal(formatResetCountdown(base - 1000, base), "available now");

      assert.deepEqual(normalizeUgandaPhone("0772 418-902"), {
        e164: "+256772418902",
        waDigits: "256772418902",
      });
      assert.deepEqual(expoNormalizeUgandaPhone("256 701 884321"), {
        e164: "+256701884321",
        waDigits: "256701884321",
      });

      assert.equal(buildPhoneDialUrl("0772418902"), "tel:+256772418902");
      assert.equal(expoBuildPhoneDialUrl("+256772418902"), "tel:+256772418902");

      const specialTitle = "2-Bed Flat & Garden #4 / Ntinda (Phase II)";
      const waWeb = buildWhatsAppDeepLink({
        phoneNumber: "0772418902",
        listingTitle: specialTitle,
        referenceId: "prop_ntinda_101",
        priceUgx: 950000,
        billingCycle: "monthly",
        parishZone: "Ntinda",
      });
      const waExpo = expoBuildWhatsAppDeepLink({
        phoneNumber: "+256772418902",
        listingTitle: specialTitle,
        referenceId: "prop_ntinda_101",
        priceUgx: 950000,
        billingCycle: "monthly",
        parishZone: "Ntinda",
      });

      assert.equal(waWeb, waExpo);
      assert.ok(waWeb.startsWith("https://wa.me/256772418902?text="));

      const parsed = new URL(waWeb);
      const decodedText = parsed.searchParams.get("text") ?? "";
      assert.ok(decodedText.includes(specialTitle));
      assert.ok(decodedText.includes("prop_ntinda_101"));
      assert.ok(decodedText.includes("UGX 950,000"));
      assert.ok(decodedText.includes("per month"));
    });

    it("enforces authentication gate before saving or unlocking in both Web & Expo UI", () => {
      const webDetail = fs.readFileSync(
        path.join(ROOT, "src/components/mobile/PropertyDetailSheet.tsx"),
        "utf8"
      );
      const expoDetail = fs.readFileSync(
        path.join(ROOT, "expo/src/components/PropertyDetailModal.tsx"),
        "utf8"
      );

      for (const code of [webDetail, expoDetail]) {
        assert.ok(code.includes("!isAuthenticated"));
        assert.ok(code.includes("onRequireSignIn"));
        assert.ok(code.includes("Sign in via WhatsApp OTP"));
        assert.ok(code.includes("Unlock Landlord Contact"));
        assert.ok(code.includes("Call Landlord"));
        assert.ok(code.includes("Message on WhatsApp"));
        // Out of scope guard: no in-app real-time chat or mobile money checkout
        assert.equal(code.includes("Mobile Money"), false);
        assert.equal(code.includes("MTN MoMo"), false);
      }
    });
  });

  describe("Security Hardening: Firestore Rules, Indexes, Blueprint & Cloud Function", () => {
    it("hardens savedProperties and contactUnlocks rules and prevents quota log deletion", () => {
      const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
      const indexes = fs.readFileSync(
        path.join(ROOT, "firestore.indexes.json"),
        "utf8"
      );
      const blueprint = fs.readFileSync(
        path.join(ROOT, "firebase-blueprint.json"),
        "utf8"
      );

      assert.ok(rules.includes("match /savedProperties/{savedId}"));
      assert.ok(rules.includes("savedId == request.auth.uid + '_' + incoming().propertyId"));
      assert.ok(rules.includes("match /contactUnlocks/{unlockId}"));
      assert.ok(rules.includes("unlockId == request.auth.uid + '_' + incoming().propertyId"));
      assert.ok(rules.includes("allow delete: if false;"));
      assert.ok(rules.includes("data.quotaWindowHours == 24"));

      const parsedIndexes = JSON.parse(indexes) as {
        indexes: Array<{ collectionGroup: string; fields: Array<{ fieldPath: string }> }>;
      };
      assert.ok(
        parsedIndexes.indexes.some(
          (idx) =>
            idx.collectionGroup === "savedProperties" &&
            idx.fields.some((f) => f.fieldPath === "userId") &&
            idx.fields.some((f) => f.fieldPath === "savedAt")
        )
      );
      assert.ok(
        parsedIndexes.indexes.some(
          (idx) =>
            idx.collectionGroup === "contactUnlocks" &&
            idx.fields.some((f) => f.fieldPath === "userId") &&
            idx.fields.some((f) => f.fieldPath === "unlockedAtMs")
        )
      );

      const parsedBlueprint = JSON.parse(blueprint) as {
        entities: Record<string, unknown>;
        firestore: Record<string, unknown>;
      };
      assert.ok("SavedProperty" in parsedBlueprint.entities);
      assert.ok("ContactUnlock" in parsedBlueprint.entities);
      assert.ok("/savedProperties/{savedId}" in parsedBlueprint.firestore);
      assert.ok("/contactUnlocks/{unlockId}" in parsedBlueprint.firestore);
    });

    it("implements atomic rolling 24h Cloud Function unlockLandlordContact with ID token auth & 429 limit", () => {
      const fnIndex = fs.readFileSync(
        path.join(ROOT, "functions/src/index.ts"),
        "utf8"
      );
      assert.ok(fnIndex.includes("unlockLandlordContact"));
      assert.ok(fnIndex.includes("verifyIdToken"));
      assert.ok(fnIndex.includes("runTransaction"));
      assert.ok(fnIndex.includes("DAILY_CONTACT_UNLOCK_LIMIT = 5"));
      assert.ok(fnIndex.includes("DAILY_LIMIT_REACHED"));
      assert.ok(fnIndex.includes("res.status(429)"));
      assert.ok(fnIndex.includes("txResult.status === \"already_unlocked\""));
    });
  });
});
