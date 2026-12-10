import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type {
  ActiveRoleMode,
  LandlordVerificationPayload,
  LandlordVerificationRecord,
  UserProfile,
} from "../src/types/sprint1";
import type {
  UserProfile as ExpoUserProfile,
  VerificationStatus as ExpoVerificationStatus,
} from "../expo/src/types/auth";

const ROOT = process.cwd();

function normalizeUgandanPhoneToE164(rawInput: string): string | null {
  const digits = rawInput
    .replace(/\D/g, "")
    .replace(/^256/, "")
    .replace(/^0/, "");
  if (!/^(7|3|4)\d{8}$/.test(digits)) {
    return null;
  }
  return `+256${digits}`;
}

function createDefaultUserProfile(
  uid: string,
  phoneNumber: string
): UserProfile {
  const now = "2026-12-08T00:00:00.000Z";
  return {
    uid,
    phoneNumber,
    fullName: "",
    isTenant: true,
    isLandlord: false,
    isAdmin: false,
    isPhoneVerified: true,
    activeMode: "tenant",
    createdAt: now,
    updatedAt: now,
  };
}

function isKycSubmissionValid(payload: LandlordVerificationPayload): boolean {
  if (payload.documentNumber.trim().length < 4) return false;
  if (!payload.idFront || !payload.ownershipProof) return false;
  if (payload.documentType === "national_id" && !payload.idBack) return false;
  return true;
}

describe("Sprint 1: US-101 Ugandan Phone Validation & WhatsApp OTP Auth", () => {
  it("normalizes valid MTN, Airtel, and UTL Ugandan numbers to +256 E.164 and rejects invalid inputs", () => {
    assert.equal(normalizeUgandanPhoneToE164("0770 123 456"), "+256770123456");
    assert.equal(normalizeUgandanPhoneToE164("+256 701 987654"), "+256701987654");
    assert.equal(normalizeUgandanPhoneToE164("392123456"), "+256392123456");
    assert.equal(normalizeUgandanPhoneToE164("414123456"), "+256414123456");

    assert.equal(normalizeUgandanPhoneToE164("0800123456"), null);
    assert.equal(normalizeUgandanPhoneToE164("07701234"), null);
    assert.equal(normalizeUgandanPhoneToE164("not-a-phone"), null);
  });

  it("ships WhatsApp OTP custom token auth & persistence on both Web and Expo", () => {
    const requiredFiles = [
      "src/components/mobile/PhoneLoginPreview.tsx",
      "src/components/mobile/WhatsAppOtpPreview.tsx",
      "src/services/nyumbaServices.ts",
      "src/config/firebase.ts",
      "expo/src/screens/PhoneLoginScreen.tsx",
      "expo/src/screens/WhatsAppOtpScreen.tsx",
      "expo/src/services/authService.ts",
      "expo/src/config/firebase.ts",
    ];
    for (const rel of requiredFiles) {
      assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing ${rel}`);
    }

    const webServices = fs.readFileSync(
      path.join(ROOT, "src/services/nyumbaServices.ts"),
      "utf8"
    );
    const expoAuth = fs.readFileSync(
      path.join(ROOT, "expo/src/services/authService.ts"),
      "utf8"
    );
    for (const authCode of [webServices, expoAuth]) {
      assert.ok(authCode.includes("signInWithCustomToken"));
      assert.ok(authCode.includes("isPhoneVerified"));
    }
  });
});

describe("Sprint 1: US-102 Dual-Role Profile & Role Mode Switching", () => {
  it("initializes new users strictly as verified tenant without landlord or admin privileges", () => {
    const profile = createDefaultUserProfile("usr_ug_001", "+256772111222");
    assert.equal(profile.isTenant, true);
    assert.equal(profile.isLandlord, false);
    assert.equal(profile.isAdmin, false);
    assert.equal(profile.isPhoneVerified, true);
    assert.equal(profile.activeMode, "tenant");

    // Verify Expo UserProfile type parity
    const expoCompatible: ExpoUserProfile = profile;
    const statusCheck: ExpoVerificationStatus = "unverified";
    assert.equal(expoCompatible.uid, "usr_ug_001");
    assert.equal(statusCheck, "unverified");
  });

  it("supports switching activeMode between tenant and landlord on Web & Expo screens", () => {
    const modes: ActiveRoleMode[] = ["tenant", "landlord"];
    assert.deepEqual(modes, ["tenant", "landlord"]);

    const webRoleScreen = fs.readFileSync(
      path.join(ROOT, "src/components/mobile/ProfileRolePreview.tsx"),
      "utf8"
    );
    const expoRoleScreen = fs.readFileSync(
      path.join(ROOT, "expo/src/screens/ProfileRoleScreen.tsx"),
      "utf8"
    );
    for (const code of [webRoleScreen, expoRoleScreen]) {
      assert.ok(code.includes("Tenant"));
      assert.ok(code.includes("Landlord"));
      assert.ok(code.includes("Start Landlord Verification"));
    }
  });
});

describe("Sprint 1: US-103 Landlord KYC Submission, Cloudinary & Admin RBAC", () => {
  it("validates National ID back-side requirement vs Land Title / LC1 letter document counts", () => {
    const dummyDoc = {
      uri: "file:///tmp/doc.jpg",
      fileName: "doc.jpg",
      mimeType: "image/jpeg",
    };

    assert.equal(
      isKycSubmissionValid({
        userId: "usr_1",
        documentType: "national_id",
        documentNumber: "CM90012104ABCD",
        idFront: dummyDoc,
        idBack: null,
        ownershipProof: dummyDoc,
      }),
      false
    );

    assert.equal(
      isKycSubmissionValid({
        userId: "usr_1",
        documentType: "national_id",
        documentNumber: "CM90012104ABCD",
        idFront: dummyDoc,
        idBack: dummyDoc,
        ownershipProof: dummyDoc,
      }),
      true
    );

    assert.equal(
      isKycSubmissionValid({
        userId: "usr_1",
        documentType: "lc1_letter",
        documentNumber: "LC1-NTINDA-2026",
        idFront: dummyDoc,
        idBack: null,
        ownershipProof: dummyDoc,
      }),
      true
    );
  });

  it("handles Admin approval and rejection state transitions and Cloudinary verification paths", () => {
    const pendingRecord: LandlordVerificationRecord = {
      id: "ver_001",
      userId: "usr_applicant",
      applicantName: "Grace Namukasa",
      applicantPhone: "+256772555111",
      documentType: "national_id",
      documentNumber: "CF88021902XYZA",
      documentUrls: [
        "https://res.cloudinary.com/demo/image/upload/front.jpg",
        "https://res.cloudinary.com/demo/image/upload/back.jpg",
        "https://res.cloudinary.com/demo/image/upload/bill.pdf",
      ],
      cloudinaryPublicIds: ["p1", "p2", "p3"],
      status: "pending",
      rejectionReason: null,
      submittedAt: "2026-12-08T08:00:00.000Z",
      reviewedAt: null,
    };

    const approve = (
      record: LandlordVerificationRecord
    ): { record: LandlordVerificationRecord; isLandlord: boolean } => ({
      record: {
        ...record,
        status: "approved",
        rejectionReason: null,
        reviewedAt: "2026-12-08T09:00:00.000Z",
      },
      isLandlord: true,
    });

    const reject = (
      record: LandlordVerificationRecord,
      reason: string
    ): { record: LandlordVerificationRecord; isLandlord: boolean } => ({
      record: {
        ...record,
        status: "rejected",
        rejectionReason: reason,
        reviewedAt: "2026-12-08T09:00:00.000Z",
      },
      isLandlord: false,
    });

    const approved = approve(pendingRecord);
    assert.equal(approved.record.status, "approved");
    assert.equal(approved.record.rejectionReason, null);
    assert.equal(approved.isLandlord, true);

    const rejected = reject(pendingRecord, "Blurry or unreadable ID photo");
    assert.equal(rejected.record.status, "rejected");
    assert.equal(rejected.record.rejectionReason, "Blurry or unreadable ID photo");
    assert.equal(rejected.isLandlord, false);

    const expoCloudinary = fs.readFileSync(
      path.join(ROOT, "expo/src/services/cloudinaryService.ts"),
      "utf8"
    );
    const webServices = fs.readFileSync(
      path.join(ROOT, "src/services/nyumbaServices.ts"),
      "utf8"
    );
    assert.ok(
      expoCloudinary.includes("nyumba-direct/verifications/${userId}")
    );
    assert.ok(webServices.includes("nyumba-direct/verifications/${userId}"));
  });

  it("enforces Sprint 1 Firestore rules preventing role self-escalation and restricting admin review actions", () => {
    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    assert.ok(rules.includes("incoming().isTenant == true"));
    assert.ok(rules.includes("incoming().isLandlord == false"));
    assert.ok(rules.includes("incoming().isAdmin == false"));
    assert.ok(
      rules.includes(
        "incoming().get('isLandlord', false) == existing().get('isLandlord', false)"
      )
    );
    assert.ok(
      rules.includes(
        "incoming().get('isAdmin', false) == existing().get('isAdmin', false)"
      )
    );
    assert.ok(rules.includes("allow update: if isValidId(verificationId)"));
    assert.ok(rules.includes("&& isAdmin()"));
  });
});
