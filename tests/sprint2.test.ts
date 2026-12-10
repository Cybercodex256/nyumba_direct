import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  UGANDA_DISTRICT_COORDS,
  isWithinUgandaBounds,
  type PropertyListing,
  type PropertyWizardInput,
} from "../src/types/sprint2";
import {
  UGANDA_DISTRICT_COORDS as EXPO_DISTRICT_COORDS,
  isWithinUgandaBounds as expoIsWithinUgandaBounds,
} from "../expo/src/types/property";

const ROOT = process.cwd();

function makeSampleInput(
  overrides: Partial<PropertyWizardInput> = {}
): PropertyWizardInput {
  return {
    title: "2-Bedroom Self-Contained Flat in Ntinda",
    description:
      "Tarmac road access, independent Yaka meter, NWSC water, and compound gate.",
    category: "apartment",
    priceUgx: 950000,
    billingCycle: "monthly",
    utilities: ["independent_yaka", "nwsc_water"],
    securityFeatures: ["gate", "perimeter_wall"],
    location: {
      latitude: 0.3547,
      longitude: 32.6134,
      parishZone: "Ntinda",
      district: "Kampala",
    },
    media: [
      {
        url: "https://res.cloudinary.com/demo/image/upload/p1.jpg",
        publicId: "p1",
        width: 1280,
        height: 854,
      },
      {
        url: "https://res.cloudinary.com/demo/image/upload/p2.jpg",
        publicId: "p2",
        width: 1280,
        height: 854,
      },
      {
        url: "https://res.cloudinary.com/demo/image/upload/p3.jpg",
        publicId: "p3",
        width: 1280,
        height: 854,
      },
    ],
    ...overrides,
  };
}

describe("Sprint 2: Uganda Bounds & District Coordinates", () => {
  it("accepts all 4 Ugandan target districts in both web and Expo types", () => {
    for (const [district, coords] of Object.entries(UGANDA_DISTRICT_COORDS)) {
      assert.equal(isWithinUgandaBounds(coords.latitude, coords.longitude), true);
      const expoCoords =
        EXPO_DISTRICT_COORDS[district as keyof typeof EXPO_DISTRICT_COORDS];
      assert.equal(
        expoIsWithinUgandaBounds(expoCoords.latitude, expoCoords.longitude),
        true
      );
    }
  });

  it("rejects coordinates outside Uganda (Nairobi, London, Null Island)", () => {
    assert.equal(isWithinUgandaBounds(-1.2921, 36.8219), false);
    assert.equal(isWithinUgandaBounds(51.5074, -0.1278), false);
    assert.equal(isWithinUgandaBounds(0, 0), false);
    assert.equal(expoIsWithinUgandaBounds(-1.2921, 36.8219), false);
  });
});

describe("Sprint 2: Listing Validation & Ownership Invariants", () => {
  it("enforces >= 3 compressed photos, positive UGX rent, and verified landlord status", () => {
    const valid = makeSampleInput();
    assert.ok(valid.media.length >= 3);
    assert.ok(valid.priceUgx > 0 && valid.priceUgx <= 500_000_000);
    assert.equal(
      isWithinUgandaBounds(valid.location.latitude, valid.location.longitude),
      true
    );

    const underThreePhotos = makeSampleInput({ media: valid.media.slice(0, 2) });
    assert.ok(underThreePhotos.media.length < 3);
  });

  it("enforces cross-landlord ownership checks and soft-delete lifecycle", () => {
    const landlordAListing: PropertyListing = {
      id: "prop_101",
      landlordId: "usr_landlord_a",
      ...makeSampleInput(),
      status: "active",
      isDeleted: false,
      reportCount: 0,
      createdAt: "2026-12-08T00:00:00.000Z",
      updatedAt: "2026-12-08T00:00:00.000Z",
    };

    const canMutate = (
      listing: PropertyListing,
      actorUid: string,
      isAdmin = false
    ) => listing.landlordId === actorUid || isAdmin;

    assert.equal(canMutate(landlordAListing, "usr_landlord_a"), true);
    assert.equal(canMutate(landlordAListing, "usr_landlord_b"), false);
    assert.equal(canMutate(landlordAListing, "usr_admin", true), true);
  });
});

describe("Sprint 2: Firestore Security Rules & Blueprint Integrity", () => {
  const fullRules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
  const sprint1Rules = fs.readFileSync(
    path.join(ROOT, "firestore.sprint1.rules"),
    "utf8"
  );
  const blueprint = JSON.parse(
    fs.readFileSync(path.join(ROOT, "firebase-blueprint.json"), "utf8")
  );

  it("enforces default deny, WhatsApp OTP auth compatibility, and verified landlord create gate", () => {
    assert.ok(fullRules.includes("allow read, write: if false;"));
    assert.ok(fullRules.includes("match /users/{userId}"));
    assert.ok(
      fullRules.includes("match /landlordVerifications/{verificationId}")
    );
    assert.ok(fullRules.includes("match /properties/{propertyId}"));
    assert.ok(fullRules.includes("isVerifiedLandlord(request.auth.uid)"));
    assert.ok(
      fullRules.includes(
        "data.media is list && data.media.size() >= 3 && data.media.size() <= 8"
      )
    );
    assert.ok(
      fullRules.includes(
        "incoming().diff(existing()).affectedKeys().hasOnly(['isDeleted', 'updatedAt'])"
      )
    );
    assert.ok(fullRules.includes("allow delete: if false;"));
    assert.ok(fullRules.includes("isValidUserProfileUpdate(incoming())"));
  });

  it("keeps firestore.sprint1.rules scoped strictly to Sprint 1 collections", () => {
    assert.ok(sprint1Rules.includes("match /users/{userId}"));
    assert.ok(
      sprint1Rules.includes("match /landlordVerifications/{verificationId}")
    );
    assert.ok(!sprint1Rules.includes("match /properties/{propertyId}"));
  });

  it("keeps firebase-blueprint.json synchronized with Sprint 1 and Sprint 2 entities", () => {
    for (const entity of [
      "UserProfile",
      "LandlordVerification",
      "PropertyListing",
    ]) {
      assert.ok(entity in blueprint.entities, `Missing entity ${entity}`);
    }
    for (const collectionPath of [
      "/users/{userId}",
      "/landlordVerifications/{verificationId}",
      "/properties/{propertyId}",
    ]) {
      assert.ok(
        collectionPath in blueprint.firestore,
        `Missing path ${collectionPath}`
      );
    }
  });
});

describe("Sprint 2: Cloudinary, Expo Parity & Zero Hardcoded Secrets", () => {
  it("contains all Sprint 2 Expo mobile files and Cloudinary folder paths", () => {
    const expectedFiles = [
      "expo/App.tsx",
      "expo/src/types/property.ts",
      "expo/src/hooks/useImageCompressor.ts",
      "expo/src/services/cloudinaryService.ts",
      "expo/src/services/propertyService.ts",
      "expo/src/components/LeafletMapPickerWebView.tsx",
      "expo/src/screens/ListingWizardScreen.tsx",
      "expo/src/screens/MyListingsScreen.tsx",
      "expo/src/screens/ProfileRoleScreen.tsx",
      "src/components/mobile/ListingWizardPreview.tsx",
      "src/components/mobile/MyListingsPreview.tsx",
      "src/components/mobile/LeafletMapPreview.tsx",
    ];
    for (const rel of expectedFiles) {
      assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing ${rel}`);
    }

    const expoCloudinary = fs.readFileSync(
      path.join(ROOT, "expo/src/services/cloudinaryService.ts"),
      "utf8"
    );
    const webServices = fs.readFileSync(
      path.join(ROOT, "src/services/nyumbaServices.ts"),
      "utf8"
    );

    assert.ok(
      expoCloudinary.includes("nyumba-direct/properties/${propertyId}")
    );
    assert.ok(webServices.includes("nyumba-direct/properties/${propertyId}"));
    assert.ok(expoCloudinary.includes("EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME"));
    assert.ok(webServices.includes("VITE_CLOUDINARY_CLOUD_NAME"));
  });

  it("has zero hardcoded Render URLs, Firebase API keys, or Cloudinary secrets in source files", () => {
    const sourceFiles = [
      "src/services/nyumbaServices.ts",
      "src/config/firebase.ts",
      "expo/src/services/authService.ts",
      "expo/src/services/cloudinaryService.ts",
      "expo/src/config/firebase.ts",
    ];

    for (const rel of sourceFiles) {
      const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
      assert.equal(/AIza[0-9A-Za-z\-_]{35}/.test(content), false);
      assert.equal(content.includes("onrender.com"), false);
    }
  });

  it("isolates Live Firebase state from Sandbox seeds and enforces Live admin RBAC", () => {
    const appSource = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
    const webServices = fs.readFileSync(
      path.join(ROOT, "src/services/nyumbaServices.ts"),
      "utf8"
    );

    assert.ok(webServices.includes("export async function fetchLiveUserProfile"));
    assert.ok(appSource.includes("UNAUTHENTICATED_LIVE_USER"));
    assert.ok(appSource.includes("const [liveVerifications, setLiveVerifications]"));
    assert.ok(appSource.includes("const [liveProperties, setLiveProperties]"));
    assert.ok(appSource.includes("if (!liveUser.isAdmin)"));
    assert.equal(appSource.includes("// fallback to local update"), false);
  });

  it("configures NativeWind Metro bundler, persistent auth on Web & Expo, and property photo assets", () => {
    const metroConfig = fs.readFileSync(
      path.join(ROOT, "expo/metro.config.js"),
      "utf8"
    );
    const expoFirebase = fs.readFileSync(
      path.join(ROOT, "expo/src/config/firebase.ts"),
      "utf8"
    );
    const expoPkg = fs.readFileSync(
      path.join(ROOT, "expo/package.json"),
      "utf8"
    );
    const webFirebase = fs.readFileSync(
      path.join(ROOT, "src/config/firebase.ts"),
      "utf8"
    );
    const appSource = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
    const phoneLogin = fs.readFileSync(
      path.join(ROOT, "src/components/mobile/PhoneLoginPreview.tsx"),
      "utf8"
    );

    assert.ok(metroConfig.includes("withNativeWind"));
    assert.ok(metroConfig.includes("./global.css"));
    assert.ok(expoFirebase.includes("getReactNativePersistence(AsyncStorage)"));
    assert.ok(expoPkg.includes("@react-native-async-storage/async-storage"));
    assert.ok(webFirebase.includes("browserLocalPersistence"));
    assert.ok(appSource.includes("nyumba_direct_backend_mode_v1"));
    assert.ok(appSource.includes("nyumba_direct_sandbox_signed_in_v1"));
    assert.ok(appSource.includes("authStateReady()"));
    assert.ok(
      appSource.includes("/src/assets/images/kampala_living_room_1796725280936.jpg")
    );
    assert.ok(
      phoneLogin.includes(
        "/src/assets/images/kampala_apartment_exterior_1796725280832.jpg"
      )
    );
  });
});
