import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_DISCOVERY_FILTERS,
  DISCOVERY_PAGE_SIZE,
  filterDiscoveryListings,
  inferBedroomCount,
  isActivePublicListing,
  paginateListings,
} from "../src/utils/tenantDiscovery";
import {
  filterDiscoveryListings as expoFilterDiscoveryListings,
  inferBedroomCount as expoInferBedroomCount,
  isActivePublicListing as expoIsActivePublicListing,
  paginateListings as expoPaginateListings,
} from "../expo/src/utils/tenantDiscovery";
import type { PropertyListing } from "../src/types/sprint2";

const ROOT = process.cwd();

function makeListing(
  overrides: Partial<PropertyListing> = {}
): PropertyListing {
  return {
    id: "prop_test_1",
    landlordId: "usr_landlord_1",
    title: "2-Bedroom Self-Contained Flat in Ntinda",
    description:
      "Independent Yaka meter, NWSC water, lockable gate off Kiwatule Road.",
    category: "apartment",
    priceUgx: 950_000,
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
        url: "/src/assets/images/kampala_living_room_1796725280936.jpg",
        publicId: "p1",
      },
      {
        url: "/src/assets/images/kampala_kitchen_interior_1796725281339.jpg",
        publicId: "p2",
      },
      {
        url: "/src/assets/images/kampala_compound_gate_1796725283333.jpg",
        publicId: "p3",
      },
    ],
    status: "active",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 2,
    createdAt: "2026-12-08T10:00:00Z",
    updatedAt: "2026-12-08T10:00:00Z",
    ...overrides,
  };
}

describe("Sprint 3 QA: Status Isolation (US-301 / Section 3)", () => {
  it("strictly excludes pending_review, rented, rejected, and soft-deleted properties from Web & Expo discovery", () => {
    const active = makeListing({ id: "prop_active", status: "active" });
    const pending = makeListing({
      id: "prop_pending",
      status: "pending_review",
    });
    const rented = makeListing({ id: "prop_rented", status: "rented" });
    const rejected = makeListing({ id: "prop_rejected", status: "rejected" });
    const deleted = makeListing({
      id: "prop_deleted",
      status: "active",
      isDeleted: true,
    });

    const pool = [active, pending, rented, rejected, deleted];

    assert.equal(isActivePublicListing(active), true);
    assert.equal(isActivePublicListing(pending), false);
    assert.equal(isActivePublicListing(rented), false);
    assert.equal(isActivePublicListing(rejected), false);
    assert.equal(isActivePublicListing(deleted), false);

    const webFiltered = filterDiscoveryListings(pool, DEFAULT_DISCOVERY_FILTERS);
    const expoFiltered = expoFilterDiscoveryListings(
      pool as unknown as Parameters<typeof expoFilterDiscoveryListings>[0],
      DEFAULT_DISCOVERY_FILTERS
    );

    assert.deepEqual(
      webFiltered.map((x) => x.id),
      ["prop_active"]
    );
    assert.deepEqual(
      expoFiltered.map((x) => x.id),
      ["prop_active"]
    );
  });
});

describe("Sprint 3 QA: Pagination & Neighborhood Search (US-301)", () => {
  it("paginates active listings across page boundaries without skipping or duplicating items", () => {
    const items = Array.from({ length: 6 }, (_, i) =>
      makeListing({
        id: `prop_${i + 1}`,
        updatedAt: `2026-12-0${i + 1}T10:00:00Z`,
      })
    );

    const filtered = filterDiscoveryListings(items, DEFAULT_DISCOVERY_FILTERS);
    assert.equal(filtered.length, 6);

    const page1 = paginateListings(filtered, DISCOVERY_PAGE_SIZE, DISCOVERY_PAGE_SIZE);
    assert.equal(page1.items.length, 4);
    assert.equal(page1.hasMore, true);
    assert.equal(page1.nextCount, 6);

    const page2 = expoPaginateListings(filtered, DISCOVERY_PAGE_SIZE, page1.nextCount);
    assert.equal(page2.items.length, 6);
    assert.equal(page2.hasMore, false);
  });

  it("matches partial/case-insensitive parish/neighborhood text and never crashes on unmatched queries", () => {
    const ntinda = makeListing({
      id: "ntinda",
      location: {
        latitude: 0.3547,
        longitude: 32.6134,
        parishZone: "Ntinda",
        district: "Kampala",
      },
    });
    const bugonga = makeListing({
      id: "bugonga",
      title: "1-Bedroom Lake Breeze Flat",
      location: {
        latitude: 0.0564,
        longitude: 32.4755,
        parishZone: "Bugonga",
        district: "Entebbe",
      },
    });

    const partial = filterDiscoveryListings([ntinda, bugonga], {
      ...DEFAULT_DISCOVERY_FILTERS,
      searchQuery: "tin",
    });
    assert.deepEqual(
      partial.map((i) => i.id),
      ["ntinda"]
    );

    const unmatched = filterDiscoveryListings([ntinda, bugonga], {
      ...DEFAULT_DISCOVERY_FILTERS,
      searchQuery: "nonexistent_parish_$$$_999",
    });
    assert.deepEqual(unmatched, []);
  });
});

describe("Sprint 3 QA: Multi-Filter Combinations & Bedroom Inference (US-302)", () => {
  const catalog: PropertyListing[] = [
    makeListing({
      id: "ntinda_2br",
      title: "2-Bedroom Self-Contained Flat in Ntinda",
      category: "apartment",
      priceUgx: 950_000,
      bedrooms: 2,
      utilities: ["independent_yaka", "nwsc_water", "water_tank"],
    }),
    makeListing({
      id: "kira_3br",
      title: "3-Bedroom Standalone Family House in Kira",
      category: "standalone_house",
      priceUgx: 1_850_000,
      bedrooms: undefined, // verify inference fallback
      utilities: ["independent_yaka", "nwsc_water"],
      location: {
        latitude: 0.3982,
        longitude: 32.6391,
        parishZone: "Kira",
        district: "Wakiso",
      },
    }),
    makeListing({
      id: "kisaasi_muzigo",
      title: "Single Room Muzigo in Kisaasi",
      category: "muzigo_single_room",
      priceUgx: 350_000,
      bedrooms: undefined,
      utilities: ["shared_yaka", "nwsc_water"],
      location: {
        latitude: 0.3712,
        longitude: 32.6011,
        parishZone: "Kisaasi",
        district: "Kampala",
      },
    }),
  ];

  it("infers bedroom counts consistently on Web and Expo when optional bedrooms field is omitted", () => {
    assert.equal(inferBedroomCount(catalog[0]), 2);
    assert.equal(inferBedroomCount(catalog[1]), 3);
    assert.equal(inferBedroomCount(catalog[2]), 1);
    assert.equal(
      expoInferBedroomCount(
        catalog[1] as unknown as Parameters<typeof expoInferBedroomCount>[0]
      ),
      3
    );
  });

  it("enforces all active filters simultaneously (UGX price + category + bedrooms + utilities)", () => {
    const matched = filterDiscoveryListings(catalog, {
      searchQuery: "",
      minPriceUgx: 800_000,
      maxPriceUgx: 1_200_000,
      category: "apartment",
      bedrooms: 2,
      utilities: ["independent_yaka", "nwsc_water"],
    });

    assert.deepEqual(
      matched.map((x) => x.id),
      ["ntinda_2br"]
    );

    const zeroMatch = filterDiscoveryListings(catalog, {
      ...DEFAULT_DISCOVERY_FILTERS,
      minPriceUgx: 5_000_000,
      utilities: ["independent_yaka"],
    });
    assert.equal(zeroMatch.length, 0);
  });
});

describe("Sprint 3 QA: Firestore Indexes, Expo/Web Parity & Out-of-Scope Boundaries", () => {
  it("provides Firestore composite index coverage and cursor pagination queries", () => {
    const indexesJson = JSON.parse(
      fs.readFileSync(path.join(ROOT, "firestore.indexes.json"), "utf8")
    );
    assert.ok(Array.isArray(indexesJson.indexes));
    assert.ok(
      indexesJson.indexes.some(
        (idx: { collectionGroup: string; fields: Array<{ fieldPath: string }> }) =>
          idx.collectionGroup === "properties" &&
          idx.fields.some((f) => f.fieldPath === "status") &&
          idx.fields.some((f) => f.fieldPath === "isDeleted") &&
          idx.fields.some((f) => f.fieldPath === "updatedAt")
      )
    );

    const webServices = fs.readFileSync(
      path.join(ROOT, "src/services/nyumbaServices.ts"),
      "utf8"
    );
    const expoPropertyService = fs.readFileSync(
      path.join(ROOT, "expo/src/services/propertyService.ts"),
      "utf8"
    );

    for (const src of [webServices, expoPropertyService]) {
      assert.ok(src.includes('where("status", "==", "active")'));
      assert.ok(src.includes('where("isDeleted", "==", false)'));
      assert.ok(src.includes("startAfter("));
      assert.ok(src.includes("limit(pageSize + 1)"));
    }
  });

  it("ships List View, Map View with pin preview, Reset Filters empty state, and excludes Sprint 4 phone/WhatsApp unlocks", () => {
    const requiredFiles = [
      "src/components/mobile/TenantBrowsePreview.tsx",
      "src/components/mobile/TenantDiscoveryMap.tsx",
      "src/utils/tenantDiscovery.ts",
      "expo/src/screens/TenantBrowseScreen.tsx",
      "expo/src/components/TenantDiscoveryMapWebView.tsx",
      "expo/src/utils/tenantDiscovery.ts",
    ];
    for (const rel of requiredFiles) {
      assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing ${rel}`);
    }

    const webScreen = fs.readFileSync(
      path.join(ROOT, "src/components/mobile/TenantBrowsePreview.tsx"),
      "utf8"
    );
    const expoScreen = fs.readFileSync(
      path.join(ROOT, "expo/src/screens/TenantBrowseScreen.tsx"),
      "utf8"
    );

    for (const screenCode of [webScreen, expoScreen]) {
      assert.ok(screenCode.includes("List View"));
      assert.ok(screenCode.includes("Map View"));
      assert.ok(screenCode.includes("No matching properties"));
      assert.ok(screenCode.includes("Reset Filters"));
      // Sprint 3 Out of Scope guard: no WhatsApp deep links or landlord phone unlock flows
      assert.equal(screenCode.includes("wa.me/"), false);
      assert.equal(screenCode.includes("WhatsApp contact"), false);
      assert.equal(screenCode.includes("Send Direct Viewing Request"), false);
    }
  });

  it("includes live Uganda place geocoding, coordinate lookup, and full-screen map support on Web & Expo", () => {
    const webLoc = fs.readFileSync(
      path.join(ROOT, "src/services/locationService.ts"),
      "utf8"
    );
    const expoLoc = fs.readFileSync(
      path.join(ROOT, "expo/src/services/locationService.ts"),
      "utf8"
    );
    for (const locCode of [webLoc, expoLoc]) {
      assert.ok(locCode.includes("searchUgandaLocations"));
      assert.ok(locCode.includes("reverseGeocodeLocation"));
      assert.ok(locCode.includes("calculateDistanceKm"));
      assert.ok(locCode.includes("nominatim.openstreetmap.org"));
    }

    const webMap = fs.readFileSync(
      path.join(ROOT, "src/components/mobile/TenantDiscoveryMap.tsx"),
      "utf8"
    );
    const expoMap = fs.readFileSync(
      path.join(ROOT, "expo/src/components/TenantDiscoveryMapWebView.tsx"),
      "utf8"
    );
    assert.ok(webMap.includes("ResizeObserver"));
    assert.ok(webMap.includes("onMapCoordinateTap"));
    assert.ok(expoMap.includes("tapMap"));

    const webBrowse = fs.readFileSync(
      path.join(ROOT, "src/components/mobile/TenantBrowsePreview.tsx"),
      "utf8"
    );
    const expoBrowse = fs.readFileSync(
      path.join(ROOT, "expo/src/screens/TenantBrowseScreen.tsx"),
      "utf8"
    );
    assert.ok(webBrowse.includes("fixed inset-0 z-50"));
    assert.ok(webBrowse.includes("reverseGeocodeLocation"));
    assert.ok(expoBrowse.includes('presentationStyle="fullScreen"'));
    assert.ok(expoBrowse.includes("reverseGeocodeLocation"));
  });
});
