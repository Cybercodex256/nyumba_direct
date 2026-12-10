import React, { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import {
  ArrowLeft,
  Bookmark,
  Building2,
  Check,
  Clock,
  Cloud,
  Copy,
  Database,
  Download,
  FileCode2,
  Loader2,
  MessageSquare,
  RotateCcw,
  Shield,
  ShieldAlert,
  Smartphone,
  Unlock,
  UserCheck,
  UserX,
  WifiOff,
} from "lucide-react";
import { PhoneLoginPreview } from "./components/mobile/PhoneLoginPreview";
import { WhatsAppOtpPreview } from "./components/mobile/WhatsAppOtpPreview";
import { ProfileRolePreview } from "./components/mobile/ProfileRolePreview";
import { LandlordVerificationPreview } from "./components/mobile/LandlordVerificationPreview";
import { AdminVerificationPreview } from "./components/mobile/AdminVerificationPreview";
import { MyListingsPreview } from "./components/mobile/MyListingsPreview";
import { ListingWizardPreview } from "./components/mobile/ListingWizardPreview";
import { TenantBrowsePreview } from "./components/mobile/TenantBrowsePreview";
import { SavedWishlistPreview } from "./components/mobile/SavedWishlistPreview";
import {
  CodeInspectorPanel,
  EXPO_FILES,
  type ExpoFileId,
} from "./components/CodeInspectorPanel";
import { firebaseConfig, getFirebaseServices } from "./config/firebase";
import firestoreRulesCode from "../firestore.rules?raw";
import firestoreSprint1RulesCode from "../firestore.sprint1.rules?raw";
import {
  OTP_WORKER_BASE_URL,
  approveLiveVerification,
  createLivePropertyListing,
  fetchLiveActivePropertiesPage,
  fetchLiveLandlordProperties,
  fetchLiveUserProfile,
  fetchLiveUserVerifications,
  fetchLiveVerifications,
  isCloudinaryConfigured,
  isFirebaseConfigured,
  isOtpWorkerConfigured,
  rejectLiveVerification,
  requestLiveWhatsAppOtp,
  signOutLiveUser,
  softDeleteLivePropertyListing,
  submitLiveVerification,
  toggleLivePropertyLifecycleStatus,
  updateLiveFullName,
  updateLivePropertyListing,
  updateLiveRoleMode,
  uploadLivePropertyPhotoToCloudinary,
  verifyLiveWhatsAppOtp,
} from "./services/nyumbaServices";
import {
  fetchLiveContactUnlocks,
  fetchLiveSavedProperties,
  getCloudFunctionUnlockUrl,
  resolveSandboxLandlordContact,
  saveLiveProperty,
  unlockLiveLandlordContact,
  unsaveLiveProperty,
} from "./services/leadService";
import {
  DAILY_CONTACT_UNLOCK_LIMIT,
  ROLLING_WINDOW_MS,
  evaluateAndApplyUnlock,
  evaluateRollingQuota,
  getSavedPropertyDocId,
} from "./utils/leadConnection";
import {
  DISCOVERY_PAGE_SIZE,
  isActivePublicListing,
} from "./utils/tenantDiscovery";
import type {
  ActiveRoleMode,
  LandlordVerificationPayload,
  LandlordVerificationRecord,
  QaFaultMode,
  UserProfile,
  VerificationStatus,
} from "./types/sprint1";
import {
  isWithinUgandaBounds,
  type AppScreenId,
  type PropertyListing,
  type PropertyMediaItem,
  type PropertyPhotoDraft,
  type PropertyStatus,
  type PropertyWizardInput,
} from "./types/sprint2";
import type {
  ContactUnlockRecord,
  SavedPropertyRecord,
} from "./types/sprint4";

const STORAGE_KEY = "nyumba_direct_sprint2_state_v1";
const BACKEND_MODE_KEY = "nyumba_direct_backend_mode_v1";
const SANDBOX_SIGNED_IN_KEY = "nyumba_direct_sandbox_signed_in_v1";

const DEFAULT_NTINDA_MEDIA: PropertyMediaItem[] = [
  {
    url: "/src/assets/images/kampala_living_room_1796725280936.jpg",
    publicId: "nyumba-direct/properties/prop_ntinda_101/photo_1",
    width: 1280,
    height: 960,
  },
  {
    url: "/src/assets/images/kampala_kitchen_interior_1796725281339.jpg",
    publicId: "nyumba-direct/properties/prop_ntinda_101/photo_2",
    width: 1280,
    height: 960,
  },
  {
    url: "/src/assets/images/kampala_compound_gate_1796725283333.jpg",
    publicId: "nyumba-direct/properties/prop_ntinda_101/photo_3",
    width: 1280,
    height: 960,
  },
];

const INITIAL_VERIFICATIONS: LandlordVerificationRecord[] = [
  {
    id: "ver_kla_901",
    userId: "usr_sarah_namukasa",
    applicantName: "Sarah Namukasa",
    applicantPhone: "+256772418902",
    documentType: "national_id",
    documentNumber: "CF88041209KLX",
    documentUrls: [
      "https://res.cloudinary.com/nyumba-direct/image/upload/v1/nyumba-direct/verifications/usr_sarah_namukasa/id_front.jpg",
      "https://res.cloudinary.com/nyumba-direct/image/upload/v1/nyumba-direct/verifications/usr_sarah_namukasa/id_back.jpg",
      "https://res.cloudinary.com/nyumba-direct/image/upload/v1/nyumba-direct/verifications/usr_sarah_namukasa/ntinda_title.pdf",
    ],
    cloudinaryPublicIds: [
      "nyumba-direct/verifications/usr_sarah_namukasa/id_front",
      "nyumba-direct/verifications/usr_sarah_namukasa/id_back",
      "nyumba-direct/verifications/usr_sarah_namukasa/ntinda_title",
    ],
    status: "pending",
    rejectionReason: null,
    submittedAt: "2026-12-07T09:15:00Z",
    reviewedAt: null,
  },
];

const FOREIGN_PROPERTY_SEED: PropertyListing = {
  id: "prop_other_landlord_999",
  landlordId: "usr_other_landlord",
  title: "Single Room Muzigo in Kisaasi",
  description:
    "Clean tiled single room near Kisaasi roundabout with shared Yaka meter, NWSC water tap, and gated compound.",
  category: "muzigo_single_room",
  priceUgx: 350000,
  billingCycle: "monthly",
  utilities: ["shared_yaka", "nwsc_water"],
  securityFeatures: ["gate"],
  location: {
    latitude: 0.3712,
    longitude: 32.6011,
    parishZone: "Kisaasi",
    district: "Kampala",
  },
  media: [
    {
      url: "/src/assets/images/kampala_apartment_exterior_1796725280832.jpg",
      publicId: "nyumba-direct/properties/prop_other_999/photo_1",
      width: 1280,
      height: 720,
    },
    {
      url: "/src/assets/images/kampala_living_room_1796725280936.jpg",
      publicId: "nyumba-direct/properties/prop_other_999/photo_2",
      width: 1280,
      height: 960,
    },
    {
      url: "/src/assets/images/kampala_compound_gate_1796725283333.jpg",
      publicId: "nyumba-direct/properties/prop_other_999/photo_3",
      width: 1280,
      height: 960,
    },
  ],
  status: "active",
  isDeleted: false,
  reportCount: 0,
  bedrooms: 1,
  createdAt: "2026-12-07T09:00:00Z",
  updatedAt: "2026-12-07T09:00:00Z",
};

const SPRINT3_DISCOVERY_SEEDS: PropertyListing[] = [
  {
    id: "prop_kira_202",
    landlordId: "usr_sarah_namukasa",
    title: "3-Bedroom Standalone Family House in Kira",
    description:
      "Spacious gated family residence off Kira-Najjera Road with paved compound, independent Yaka, rainwater tank, and 24/7 askari.",
    category: "standalone_house",
    priceUgx: 1850000,
    billingCycle: "monthly",
    utilities: ["independent_yaka", "nwsc_water", "water_tank"],
    securityFeatures: ["gate", "askari", "perimeter_wall"],
    location: {
      latitude: 0.3982,
      longitude: 32.6391,
      parishZone: "Kira",
      district: "Wakiso",
    },
    media: [
      {
        url: "/src/assets/images/kampala_compound_gate_1796725283333.jpg",
        publicId: "nyumba-direct/properties/prop_kira_202/photo_1",
        width: 1280,
        height: 960,
      },
      {
        url: "/src/assets/images/kampala_living_room_1796725280936.jpg",
        publicId: "nyumba-direct/properties/prop_kira_202/photo_2",
        width: 1280,
        height: 960,
      },
      {
        url: "/src/assets/images/kampala_kitchen_interior_1796725281339.jpg",
        publicId: "nyumba-direct/properties/prop_kira_202/photo_3",
        width: 1280,
        height: 960,
      },
    ],
    status: "active",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 3,
    createdAt: "2026-12-07T11:30:00Z",
    updatedAt: "2026-12-07T11:30:00Z",
  },
  {
    id: "prop_mukono_303",
    landlordId: "usr_grace_okello",
    title: "Self-Contained Student Hostel Suite in Ntawo",
    description:
      "Five minutes from UCU Mukono main gate. Quiet study balcony, independent Yaka meter, NWSC water, and lockable steel gate.",
    category: "hostel",
    priceUgx: 780000,
    billingCycle: "semester",
    utilities: ["independent_yaka", "nwsc_water"],
    securityFeatures: ["gate", "askari", "perimeter_wall"],
    location: {
      latitude: 0.3568,
      longitude: 32.7429,
      parishZone: "Ntawo",
      district: "Mukono",
    },
    media: [
      {
        url: "/src/assets/images/kampala_apartment_exterior_1796725280832.jpg",
        publicId: "nyumba-direct/properties/prop_mukono_303/photo_1",
        width: 1280,
        height: 720,
      },
      {
        url: "/src/assets/images/kampala_kitchen_interior_1796725281339.jpg",
        publicId: "nyumba-direct/properties/prop_mukono_303/photo_2",
        width: 1280,
        height: 960,
      },
      {
        url: "/src/assets/images/kampala_living_room_1796725280936.jpg",
        publicId: "nyumba-direct/properties/prop_mukono_303/photo_3",
        width: 1280,
        height: 960,
      },
    ],
    status: "active",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 1,
    createdAt: "2026-12-07T12:15:00Z",
    updatedAt: "2026-12-07T12:15:00Z",
  },
  {
    id: "prop_entebbe_404",
    landlordId: "usr_peter_ssemakula",
    title: "1-Bedroom Lake Breeze Apartment in Bugonga",
    description:
      "Bright modern kitchen with granite counter, 10 minutes to Entebbe Airport, independent Yaka, NWSC water, and night askari.",
    category: "apartment",
    priceUgx: 1150000,
    billingCycle: "monthly",
    utilities: ["independent_yaka", "nwsc_water", "water_tank"],
    securityFeatures: ["gate", "askari", "perimeter_wall"],
    location: {
      latitude: 0.0564,
      longitude: 32.4755,
      parishZone: "Bugonga",
      district: "Entebbe",
    },
    media: [
      {
        url: "/src/assets/images/kampala_kitchen_interior_1796725281339.jpg",
        publicId: "nyumba-direct/properties/prop_entebbe_404/photo_1",
        width: 1280,
        height: 960,
      },
      {
        url: "/src/assets/images/kampala_living_room_1796725280936.jpg",
        publicId: "nyumba-direct/properties/prop_entebbe_404/photo_2",
        width: 1280,
        height: 960,
      },
      {
        url: "/src/assets/images/kampala_apartment_exterior_1796725280832.jpg",
        publicId: "nyumba-direct/properties/prop_entebbe_404/photo_3",
        width: 1280,
        height: 720,
      },
    ],
    status: "active",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 1,
    createdAt: "2026-12-07T13:00:00Z",
    updatedAt: "2026-12-07T13:00:00Z",
  },
  {
    id: "prop_kololo_505",
    landlordId: "usr_grace_okello",
    title: "3-Bedroom Terrace Apartment in Kololo",
    description:
      "Quiet cul-de-sac off Acacia Avenue with independent Yaka meter, NWSC water, backup tank, and 24/7 compound guard.",
    category: "apartment",
    priceUgx: 2400000,
    billingCycle: "monthly",
    utilities: ["independent_yaka", "nwsc_water", "water_tank"],
    securityFeatures: ["gate", "askari", "perimeter_wall"],
    location: {
      latitude: 0.3304,
      longitude: 32.5892,
      parishZone: "Kololo",
      district: "Kampala",
    },
    media: DEFAULT_NTINDA_MEDIA,
    status: "active",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 3,
    createdAt: "2026-12-07T14:00:00Z",
    updatedAt: "2026-12-07T14:00:00Z",
  },
  FOREIGN_PROPERTY_SEED,
  // Status Isolation QA seeds: must NEVER appear in Tenant Discovery feed/map
  {
    id: "prop_pending_qa_801",
    landlordId: "usr_edwin_256",
    title: "2-Bedroom Garden Unit in Bukoto (Pending Review)",
    description:
      "QA status-isolation record: pending_review listings must stay hidden from Tenant Discovery.",
    category: "apartment",
    priceUgx: 1100000,
    billingCycle: "monthly",
    utilities: ["independent_yaka", "nwsc_water"],
    securityFeatures: ["gate"],
    location: {
      latitude: 0.3491,
      longitude: 32.5974,
      parishZone: "Bukoto",
      district: "Kampala",
    },
    media: DEFAULT_NTINDA_MEDIA,
    status: "pending_review",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 2,
    createdAt: "2026-12-07T08:10:00Z",
    updatedAt: "2026-12-07T08:10:00Z",
  },
  {
    id: "prop_rented_qa_802",
    landlordId: "usr_edwin_256",
    title: "1-Bedroom Annex in Najjera (Already Rented)",
    description:
      "QA status-isolation record: rented listings must stay hidden from Tenant Discovery.",
    category: "apartment",
    priceUgx: 650000,
    billingCycle: "monthly",
    utilities: ["independent_yaka", "nwsc_water"],
    securityFeatures: ["gate"],
    location: {
      latitude: 0.3831,
      longitude: 32.6251,
      parishZone: "Najjera",
      district: "Wakiso",
    },
    media: DEFAULT_NTINDA_MEDIA,
    status: "rented",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 1,
    createdAt: "2026-12-07T08:20:00Z",
    updatedAt: "2026-12-07T08:20:00Z",
  },
  {
    id: "prop_rejected_qa_803",
    landlordId: "usr_sarah_namukasa",
    title: "2-Bedroom Flat in Nansana (Rejected)",
    description:
      "QA status-isolation record: rejected listings must stay hidden from Tenant Discovery.",
    category: "apartment",
    priceUgx: 600000,
    billingCycle: "monthly",
    utilities: ["shared_yaka", "nwsc_water"],
    securityFeatures: ["gate"],
    location: {
      latitude: 0.3638,
      longitude: 32.5284,
      parishZone: "Nansana",
      district: "Wakiso",
    },
    media: DEFAULT_NTINDA_MEDIA,
    status: "rejected",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 2,
    createdAt: "2026-12-07T08:30:00Z",
    updatedAt: "2026-12-07T08:30:00Z",
  },
];

const INITIAL_PROPERTIES: PropertyListing[] = [
  {
    id: "prop_ntinda_101",
    landlordId: "usr_edwin_256",
    title: "2-Bedroom Self-Contained Flat in Ntinda",
    description:
      "Tarmac access off Kiwatule Road, independent Yaka meter, NWSC water with backup tank, and lockable compound gate.",
    category: "apartment",
    priceUgx: 950000,
    billingCycle: "monthly",
    utilities: ["independent_yaka", "nwsc_water", "water_tank"],
    securityFeatures: ["gate", "perimeter_wall"],
    location: {
      latitude: 0.3547,
      longitude: 32.6134,
      parishZone: "Ntinda",
      district: "Kampala",
    },
    media: DEFAULT_NTINDA_MEDIA,
    status: "active",
    isDeleted: false,
    reportCount: 0,
    bedrooms: 2,
    createdAt: "2026-12-07T10:00:00Z",
    updatedAt: "2026-12-07T10:00:00Z",
  },
  ...SPRINT3_DISCOVERY_SEEDS,
];

const DEFAULT_USER: UserProfile = {
  uid: "usr_edwin_256",
  phoneNumber: "+256770123456",
  fullName: "Kamugisha Edwin",
  isTenant: true,
  isLandlord: true,
  isAdmin: true,
  isPhoneVerified: true,
  activeMode: "landlord",
  createdAt: "2026-12-07T08:00:00Z",
  updatedAt: "2026-12-07T08:00:00Z",
};

const UNAUTHENTICATED_LIVE_USER: UserProfile = {
  uid: "",
  phoneNumber: "Not signed in",
  fullName: "Guest (Sign in via OTP)",
  isTenant: true,
  isLandlord: false,
  isAdmin: false,
  isPhoneVerified: false,
  activeMode: "tenant",
  createdAt: "",
  updatedAt: "",
};

const SCREEN_TO_FILE: Record<AppScreenId, ExpoFileId> = {
  phone_login: "PhoneLoginScreen.tsx",
  whatsapp_otp: "WhatsAppOtpScreen.tsx",
  profile_roles: "ProfileRoleScreen.tsx",
  landlord_verification: "LandlordVerificationScreen.tsx",
  admin_queue: "AdminVerificationScreen.tsx",
  tenant_browse: "TenantBrowseScreen.tsx",
  saved_wishlist: "SavedWishlistScreen.tsx",
  my_listings: "MyListingsScreen.tsx",
  listing_wizard: "ListingWizardScreen.tsx",
};

export default function App() {
  const [backendMode, setBackendMode] = useState<"sandbox" | "live">(() => {
    try {
      const saved = localStorage.getItem(BACKEND_MODE_KEY);
      if (saved === "live" || saved === "sandbox") return saved;
    } catch {
      // ignore storage errors
    }
    return "sandbox";
  });

  const [sandboxSignedIn, setSandboxSignedIn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SANDBOX_SIGNED_IN_KEY);
      if (saved === "false") return false;
    } catch {
      // ignore
    }
    return true;
  });

  const [activeScreen, setActiveScreen] = useState<AppScreenId>(() => {
    try {
      const mode = localStorage.getItem(BACKEND_MODE_KEY);
      const signedIn = localStorage.getItem(SANDBOX_SIGNED_IN_KEY);
      if (mode === "sandbox" && signedIn === "false") {
        return "phone_login";
      }
    } catch {
      // ignore
    }
    return "profile_roles";
  });

  const [isAuthInitializing, setIsAuthInitializing] = useState<boolean>(() =>
    isFirebaseConfigured()
  );

  const [rightTab, setRightTab] = useState<"code" | "state" | "architecture">(
    "code"
  );
  const [selectedFileId, setSelectedFileId] =
    useState<ExpoFileId>("ProfileRoleScreen.tsx");

  // Auth & OTP states
  const [pendingPhone, setPendingPhone] = useState<string>("+256770123456");
  const [generatedOtp, setGeneratedOtp] = useState<string>("482910");
  const [otpToastVisible, setOtpToastVisible] = useState<boolean>(false);
  const [otpAttemptsLeft, setOtpAttemptsLeft] = useState<number>(5);
  const [isSendingOtp, setIsSendingOtp] = useState<boolean>(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState<boolean>(false);
  const [isResendingOtp, setIsResendingOtp] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  // QA Fault Simulator
  const [faultMode, setFaultMode] = useState<QaFaultMode>("none");
  const [simulateSlowPhotoFail, setSimulateSlowPhotoFail] = useState(false);

  const [sandboxUser, setSandboxUser] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.user) return parsed.user;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_USER;
  });

  const [sandboxVerifications, setSandboxVerifications] = useState<
    LandlordVerificationRecord[]
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed?.verifications)) return parsed.verifications;
      }
    } catch {
      // ignore
    }
    return INITIAL_VERIFICATIONS;
  });

  const [sandboxProperties, setSandboxProperties] = useState<PropertyListing[]>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed?.properties)) {
            const migrated = (parsed.properties as PropertyListing[]).map(
              (prop) => {
                if (
                  prop.id === "prop_ntinda_101" &&
                  prop.media?.some((m) =>
                    m.url.startsWith("data:image/svg+xml")
                  )
                ) {
                  return { ...prop, media: DEFAULT_NTINDA_MEDIA, bedrooms: 2 };
                }
                return prop;
              }
            );
            const existingIds = new Set(migrated.map((p) => p.id));
            const missingSeeds = SPRINT3_DISCOVERY_SEEDS.filter(
              (seed) => !existingIds.has(seed.id)
            );
            return [...migrated, ...missingSeeds];
          }
        }
      } catch {
        // ignore
      }
      return INITIAL_PROPERTIES;
    }
  );

  const [sandboxSavedProperties, setSandboxSavedProperties] = useState<
    SavedPropertyRecord[]
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed?.savedProperties)) {
          return parsed.savedProperties as SavedPropertyRecord[];
        }
      }
    } catch {
      // ignore
    }
    return [
      {
        id: getSavedPropertyDocId(DEFAULT_USER.uid, "prop_ntinda_101"),
        userId: DEFAULT_USER.uid,
        propertyId: "prop_ntinda_101",
        savedAt: "2026-12-08T08:00:00Z",
      },
    ];
  });

  const [sandboxContactUnlocks, setSandboxContactUnlocks] = useState<
    ContactUnlockRecord[]
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed?.contactUnlocks)) {
          return parsed.contactUnlocks as ContactUnlockRecord[];
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [sandboxNowOffsetMs, setSandboxNowOffsetMs] = useState<number>(0);

  // Isolated Live Render + Firebase state (never seeded with Sandbox mock records)
  const [liveUser, setLiveUser] = useState<UserProfile | null>(null);
  const [liveVerifications, setLiveVerifications] = useState<
    LandlordVerificationRecord[]
  >([]);
  const [liveProperties, setLiveProperties] = useState<PropertyListing[]>([]);
  const [liveBrowseProperties, setLiveBrowseProperties] = useState<
    PropertyListing[]
  >([]);
  const [liveSavedProperties, setLiveSavedProperties] = useState<
    SavedPropertyRecord[]
  >([]);
  const [liveContactUnlocks, setLiveContactUnlocks] = useState<
    ContactUnlockRecord[]
  >([]);
  const [liveBrowseCursor, setLiveBrowseCursor] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreLiveBrowse, setHasMoreLiveBrowse] = useState(false);
  const [isLoadingLiveBrowse, setIsLoadingLiveBrowse] = useState(false);
  const [isLoadingMoreLiveBrowse, setIsLoadingMoreLiveBrowse] = useState(false);
  const [liveBrowseError, setLiveBrowseError] = useState<string | null>(null);
  const hydratingOtpRef = useRef(false);

  const [isSwitchingRole, setIsSwitchingRole] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);
  const [isSubmittingKyc, setIsSubmittingKyc] = useState(false);
  const [kycError, setKycError] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [processingAdminId, setProcessingAdminId] = useState<string | null>(
    null
  );

  // Sprint 2 Listing state
  const [editingListing, setEditingListing] = useState<PropertyListing | null>(
    null
  );
  const [isSubmittingListing, setIsSubmittingListing] = useState(false);
  const [processingPropertyId, setProcessingPropertyId] = useState<
    string | null
  >(null);
  const [listingActionError, setListingActionError] = useState<string | null>(
    null
  );

  // Sprint 4 Lead Connection & Anti-Spam Quota state
  const [togglingSavePropertyId, setTogglingSavePropertyId] = useState<
    string | null
  >(null);
  const [unlockingPropertyId, setUnlockingPropertyId] = useState<string | null>(
    null
  );
  const [leadUnlockError, setLeadUnlockError] = useState<string | null>(null);
  const [authGateNotice, setAuthGateNotice] = useState<string | null>(null);

  const [liveAuthUid, setLiveAuthUid] = useState<string | null>(null);
  const [liveModeNotice, setLiveModeNotice] = useState<string | null>(null);
  const [rulesCopied, setRulesCopied] = useState(false);
  const [rulesScope, setRulesScope] = useState<"sprint1" | "all">("all");

  const [headerCopied, setHeaderCopied] = useState(false);

  const isLiveMode = backendMode === "live";
  const isAuthenticated = isLiveMode
    ? Boolean(liveAuthUid && liveUser)
    : sandboxSignedIn;
  const effectiveNowMs = isLiveMode
    ? Date.now()
    : Date.now() + sandboxNowOffsetMs;
  const user = isLiveMode ? (liveUser ?? UNAUTHENTICATED_LIVE_USER) : sandboxUser;
  const verifications = isLiveMode ? liveVerifications : sandboxVerifications;
  const properties = isLiveMode ? liveProperties : sandboxProperties;
  const savedProperties = isLiveMode
    ? liveSavedProperties
    : sandboxSignedIn
      ? sandboxSavedProperties
      : [];
  const contactUnlocks = isLiveMode
    ? liveContactUnlocks
    : sandboxSignedIn
      ? sandboxContactUnlocks
      : [];

  const hydrateLiveSession = useCallback(async (uid: string) => {
    try {
      const profile = await fetchLiveUserProfile(uid);
      if (!profile) {
        setLiveUser(null);
        setLiveVerifications([]);
        setLiveProperties([]);
        setLiveSavedProperties([]);
        setLiveContactUnlocks([]);
        setLiveModeNotice(
          "Signed in to Firebase Auth without a Firestore user profile. Complete WhatsApp OTP login to create users/" +
            uid +
            "."
        );
        return;
      }

      setLiveUser(profile);
      setLiveModeNotice(null);

      const [vers, props, firstActivePage, savedList, unlockList] =
        await Promise.all([
          profile.isAdmin
            ? fetchLiveVerifications().catch(() => [])
            : fetchLiveUserVerifications(profile.uid).catch(() => []),
          profile.isLandlord
            ? fetchLiveLandlordProperties(profile.uid).catch(() => [])
            : Promise.resolve([]),
          fetchLiveActivePropertiesPage({ pageSize: DISCOVERY_PAGE_SIZE }).catch(
            () => ({
              items: [],
              lastDoc: null,
              hasMore: false,
              usedFallbackIndex: false,
            })
          ),
          fetchLiveSavedProperties(profile.uid).catch(() => []),
          fetchLiveContactUnlocks(profile.uid).catch(() => []),
        ]);

      setLiveVerifications(vers);
      setLiveProperties(props);
      setLiveBrowseProperties(firstActivePage.items);
      setLiveBrowseCursor(firstActivePage.lastDoc);
      setHasMoreLiveBrowse(firstActivePage.hasMore);
      setLiveSavedProperties(savedList);
      setLiveContactUnlocks(unlockList);
    } catch (err) {
      setLiveModeNotice(
        err instanceof Error
          ? err.message
          : "Could not sync live Firestore profile."
      );
    }
  }, []);

  const refreshLiveBrowseProperties = useCallback(async () => {
    if (!isFirebaseConfigured()) return;
    setLiveBrowseError(null);
    setIsLoadingLiveBrowse(true);
    try {
      const page = await fetchLiveActivePropertiesPage({
        pageSize: DISCOVERY_PAGE_SIZE,
      });
      setLiveBrowseProperties(page.items);
      setLiveBrowseCursor(page.lastDoc);
      setHasMoreLiveBrowse(page.hasMore);
    } catch (err) {
      setLiveBrowseError(
        err instanceof Error
          ? err.message
          : "Could not load active properties from Firestore."
      );
    } finally {
      setIsLoadingLiveBrowse(false);
    }
  }, []);

  const loadMoreLiveBrowseProperties = useCallback(async () => {
    if (
      !isFirebaseConfigured() ||
      !hasMoreLiveBrowse ||
      !liveBrowseCursor ||
      isLoadingMoreLiveBrowse
    ) {
      return;
    }
    setIsLoadingMoreLiveBrowse(true);
    try {
      const page = await fetchLiveActivePropertiesPage({
        pageSize: DISCOVERY_PAGE_SIZE,
        cursor: liveBrowseCursor,
      });
      setLiveBrowseProperties((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const appended = page.items.filter((item) => !seen.has(item.id));
        return [...prev, ...appended];
      });
      setLiveBrowseCursor(page.lastDoc);
      setHasMoreLiveBrowse(page.hasMore);
    } catch (err) {
      setLiveBrowseError(
        err instanceof Error
          ? err.message
          : "Could not load next batch from Firestore."
      );
    } finally {
      setIsLoadingMoreLiveBrowse(false);
    }
  }, [hasMoreLiveBrowse, liveBrowseCursor, isLoadingMoreLiveBrowse]);

  useEffect(() => {
    try {
      localStorage.setItem(BACKEND_MODE_KEY, backendMode);
    } catch {
      // ignore
    }
  }, [backendMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SANDBOX_SIGNED_IN_KEY, String(sandboxSignedIn));
    } catch {
      // ignore
    }
  }, [sandboxSignedIn]);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setIsAuthInitializing(false);
      return;
    }
    let active = true;
    try {
      const { auth } = getFirebaseServices();
      void auth
        .authStateReady()
        .catch(() => {})
        .finally(() => {
          if (active) setIsAuthInitializing(false);
        });

      const unsub = onAuthStateChanged(auth, (fbUser) => {
        const nextUid = fbUser?.uid ?? null;
        setLiveAuthUid(nextUid);
        if (!nextUid) {
          setLiveUser(null);
          setLiveVerifications([]);
          setLiveProperties([]);
          setLiveSavedProperties([]);
          setLiveContactUnlocks([]);
        }
      });
      return () => {
        active = false;
        unsub();
      };
    } catch {
      setIsAuthInitializing(false);
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!isLiveMode || isAuthInitializing) return;
    if (!liveAuthUid) {
      if (
        activeScreen !== "whatsapp_otp" &&
        activeScreen !== "tenant_browse" &&
        activeScreen !== "saved_wishlist"
      ) {
        setActiveScreen("phone_login");
        setSelectedFileId(SCREEN_TO_FILE.phone_login);
      }
      return;
    }
    if (hydratingOtpRef.current) return;
    if (activeScreen === "phone_login") {
      setActiveScreen("profile_roles");
      setSelectedFileId(SCREEN_TO_FILE.profile_roles);
    }
    if (liveUser?.uid !== liveAuthUid) {
      void hydrateLiveSession(liveAuthUid);
    }
  }, [
    isLiveMode,
    isAuthInitializing,
    liveAuthUid,
    liveUser?.uid,
    activeScreen,
    hydrateLiveSession,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          user: sandboxUser,
          verifications: sandboxVerifications,
          properties: sandboxProperties,
          savedProperties: sandboxSavedProperties,
          contactUnlocks: sandboxContactUnlocks,
        })
      );
    } catch {
      // ignore
    }
  }, [
    sandboxUser,
    sandboxVerifications,
    sandboxProperties,
    sandboxSavedProperties,
    sandboxContactUnlocks,
  ]);

  const userVerification =
    verifications.find((v) => v.userId === user.uid) ?? null;
  const userVerificationStatus: VerificationStatus = user.isLandlord
    ? "approved"
    : userVerification?.status ?? "unverified";

  const myVisibleProperties = properties.filter(
    (p) => p.landlordId === user.uid && !p.isDeleted
  );
  const browseRentals = (
    isLiveMode ? liveBrowseProperties : sandboxProperties
  ).filter(isActivePublicListing);
  const allKnownProperties = isLiveMode
    ? liveBrowseProperties
    : sandboxProperties;
  const savedPropertyIds = savedProperties.map((s) => s.propertyId);
  const quotaSummary = evaluateRollingQuota(
    contactUnlocks,
    effectiveNowMs,
    DAILY_CONTACT_UNLOCK_LIMIT
  );

  const navigateScreen = (screen: AppScreenId) => {
    setLeadUnlockError(null);
    if (screen !== "phone_login" && screen !== "whatsapp_otp") {
      setAuthGateNotice(null);
    }
    setActiveScreen(screen);
    setSelectedFileId(SCREEN_TO_FILE[screen]);
    if (screen === "tenant_browse" && isLiveMode) {
      void refreshLiveBrowseProperties();
    }
  };

  // US-101: Request WhatsApp OTP
  const handleRequestOtp = async (e164Phone: string) => {
    setLoginError(null);
    setIsSendingOtp(true);

    if (backendMode === "live") {
      try {
        await requestLiveWhatsAppOtp(e164Phone);
        setPendingPhone(e164Phone);
        setOtpAttemptsLeft(5);
        setOtpError(null);
        setOtpToastVisible(false);
        setIsSendingOtp(false);
        navigateScreen("whatsapp_otp");
      } catch (err) {
        setIsSendingOtp(false);
        setLoginError(
          err instanceof Error
            ? err.message
            : "Could not reach Render WhatsApp OTP worker."
        );
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 600));

    if (faultMode === "offline") {
      setIsSendingOtp(false);
      setLoginError(
        "Unable to reach the WhatsApp OTP gateway. Check your internet connection and try again."
      );
      return;
    }

    if (faultMode === "rate_limit") {
      setIsSendingOtp(false);
      setLoginError(
        "Too many OTP requests for this number. Please wait 60 seconds before requesting another code."
      );
      return;
    }

    const freshCode = String(Math.floor(100000 + Math.random() * 900000));
    setPendingPhone(e164Phone);
    setGeneratedOtp(freshCode);
    setOtpAttemptsLeft(5);
    setOtpError(null);
    setIsSendingOtp(false);
    setOtpToastVisible(true);
    navigateScreen("whatsapp_otp");
  };

  // US-101: Verify 6-digit OTP -> Custom Token Sign-In
  const handleVerifyOtp = async (otpCode: string) => {
    setOtpError(null);
    setIsVerifyingOtp(true);

    if (backendMode === "live") {
      hydratingOtpRef.current = true;
      try {
        const profile = await verifyLiveWhatsAppOtp(pendingPhone, otpCode);
        setLiveUser(profile);
        setLiveModeNotice(null);
        setAdminError(null);
        setListingActionError(null);

        const [liveVers, liveProps, firstActivePage, savedList, unlockList] =
          await Promise.all([
            profile.isAdmin
              ? fetchLiveVerifications().catch(() => [])
              : fetchLiveUserVerifications(profile.uid).catch(() => []),
            profile.isLandlord
              ? fetchLiveLandlordProperties(profile.uid).catch(() => [])
              : Promise.resolve([]),
            fetchLiveActivePropertiesPage({
              pageSize: DISCOVERY_PAGE_SIZE,
            }).catch(() => ({
              items: [],
              lastDoc: null,
              hasMore: false,
              usedFallbackIndex: false,
            })),
            fetchLiveSavedProperties(profile.uid).catch(() => []),
            fetchLiveContactUnlocks(profile.uid).catch(() => []),
          ]);

        setLiveVerifications(liveVers);
        setLiveProperties(liveProps);
        setLiveBrowseProperties(firstActivePage.items);
        setLiveBrowseCursor(firstActivePage.lastDoc);
        setHasMoreLiveBrowse(firstActivePage.hasMore);
        setLiveSavedProperties(savedList);
        setLiveContactUnlocks(unlockList);
        setIsVerifyingOtp(false);
        setAuthGateNotice(null);
        navigateScreen("profile_roles");
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to verify OTP.";
        setIsVerifyingOtp(false);
        setOtpError(msg);
        if (msg.toLowerCase().includes("firestore")) {
          setLiveModeNotice(msg);
        }
      } finally {
        hydratingOtpRef.current = false;
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 600));

    if (faultMode === "offline") {
      setIsVerifyingOtp(false);
      setOtpError("Network offline. Could not verify OTP with Firebase Auth.");
      return;
    }

    if (faultMode === "expired_otp") {
      setIsVerifyingOtp(false);
      setOtpError(
        "This code has expired. Tap Resend WhatsApp code to get a new one."
      );
      return;
    }

    if (otpAttemptsLeft <= 1 && otpCode !== generatedOtp) {
      setIsVerifyingOtp(false);
      setOtpAttemptsLeft(0);
      setOtpError(
        "Maximum verification attempts exceeded. Please request a new code."
      );
      return;
    }

    if (otpCode !== generatedOtp) {
      setIsVerifyingOtp(false);
      setOtpAttemptsLeft((prev) => Math.max(0, prev - 1));
      setOtpError(
        "Incorrect 6-digit WhatsApp code. Check your messages and try again."
      );
      return;
    }

    setSandboxUser((prev) => ({
      ...prev,
      phoneNumber: pendingPhone,
      isPhoneVerified: true,
      updatedAt: new Date().toISOString(),
    }));
    setSandboxSignedIn(true);
    setAuthGateNotice(null);
    setIsVerifyingOtp(false);
    setOtpToastVisible(false);
    navigateScreen("profile_roles");
  };

  const handleResendOtp = async () => {
    setIsResendingOtp(true);
    setOtpError(null);

    if (backendMode === "live") {
      try {
        await requestLiveWhatsAppOtp(pendingPhone);
        setOtpAttemptsLeft(5);
      } catch (err) {
        setOtpError(
          err instanceof Error ? err.message : "Failed to resend WhatsApp OTP."
        );
      } finally {
        setIsResendingOtp(false);
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 600));
    const freshCode = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedOtp(freshCode);
    setOtpAttemptsLeft(5);
    setIsResendingOtp(false);
    setOtpToastVisible(true);
  };

  // US-102: Unified Role Switching
  const handleSwitchMode = async (mode: ActiveRoleMode) => {
    if (mode === user.activeMode) return;
    setIsSwitchingRole(true);
    setLiveModeNotice(null);

    if (backendMode === "live") {
      try {
        await updateLiveRoleMode(user.uid, mode);
        setLiveUser((prev) =>
          prev
            ? { ...prev, activeMode: mode, updatedAt: new Date().toISOString() }
            : prev
        );
      } catch (err) {
        setLiveModeNotice(
          err instanceof Error ? err.message : "Could not sync role mode."
        );
      } finally {
        setIsSwitchingRole(false);
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 250));
    setSandboxUser((prev) => ({
      ...prev,
      activeMode: mode,
      updatedAt: new Date().toISOString(),
    }));
    setIsSwitchingRole(false);
  };

  const handleUpdateName = async (fullName: string) => {
    setIsSavingName(true);
    setLiveModeNotice(null);
    if (backendMode === "live") {
      try {
        await updateLiveFullName(user.uid, fullName);
        setLiveUser((prev) =>
          prev
            ? { ...prev, fullName, updatedAt: new Date().toISOString() }
            : prev
        );
      } catch (err) {
        setLiveModeNotice(
          err instanceof Error ? err.message : "Could not update name."
        );
      } finally {
        setIsSavingName(false);
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 250));
    setSandboxUser((prev) => ({
      ...prev,
      fullName,
      updatedAt: new Date().toISOString(),
    }));
    setIsSavingName(false);
  };

  // US-103: Landlord Verification Submission (Cloudinary + Firestore)
  const handleSubmitVerification = async (
    payload: LandlordVerificationPayload
  ) => {
    setKycError(null);
    setIsSubmittingKyc(true);

    if (backendMode === "live") {
      try {
        const record = await submitLiveVerification(
          payload,
          user.fullName,
          user.phoneNumber
        );
        setLiveVerifications((prev) => [
          record,
          ...prev.filter((item) => item.userId !== payload.userId),
        ]);
        setIsSubmittingKyc(false);
        navigateScreen("profile_roles");
      } catch (err) {
        setIsSubmittingKyc(false);
        setKycError(
          err instanceof Error
            ? err.message
            : "Cloudinary upload failed. Check your Cloudinary preset configuration."
        );
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 700));

    if (faultMode === "offline") {
      setIsSubmittingKyc(false);
      setKycError(
        "Upload failed while offline. Your selected files are preserved—try again."
      );
      return;
    }

    const baseFolder = `nyumba-direct/verifications/${payload.userId}`;
    const publicIds = [
      `${baseFolder}/id_front_${Date.now()}`,
      ...(payload.idBack ? [`${baseFolder}/id_back_${Date.now()}`] : []),
      `${baseFolder}/ownership_proof_${Date.now()}`,
    ];
    const documentUrls = publicIds.map(
      (pid) => `https://res.cloudinary.com/demo/image/upload/${pid}`
    );

    const newRecord: LandlordVerificationRecord = {
      id: `ver_${Date.now()}`,
      userId: payload.userId,
      applicantName: user.fullName,
      applicantPhone: user.phoneNumber,
      documentType: payload.documentType,
      documentNumber: payload.documentNumber,
      documentUrls,
      cloudinaryPublicIds: publicIds,
      status: "pending",
      rejectionReason: null,
      submittedAt: new Date().toISOString(),
      reviewedAt: null,
    };

    setSandboxVerifications((prev) => [
      newRecord,
      ...prev.filter((item) => item.userId !== payload.userId),
    ]);
    setIsSubmittingKyc(false);
    navigateScreen("profile_roles");
  };

  // US-103: Admin Review Approve / Reject
  const handleApproveVerification = async (
    verificationId: string,
    userId: string
  ) => {
    setAdminError(null);
    setProcessingAdminId(verificationId);

    if (backendMode === "live") {
      if (!liveAuthUid || !liveUser) {
        setAdminError("Sign in via WhatsApp OTP in Live mode first.");
        setProcessingAdminId(null);
        return;
      }
      if (!liveUser.isAdmin) {
        const msg = `Admin permissions required in Firestore (users/${liveUser.uid}.isAdmin == true) to approve verifications.`;
        setAdminError(msg);
        setLiveModeNotice(msg);
        setProcessingAdminId(null);
        return;
      }
      try {
        await approveLiveVerification(verificationId, userId);
        const refreshed = await fetchLiveVerifications();
        setLiveVerifications(refreshed);
        if (userId === liveUser.uid) {
          setLiveUser((prev) =>
            prev
              ? { ...prev, isLandlord: true, updatedAt: new Date().toISOString() }
              : prev
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not approve verification in Firestore.";
        setAdminError(msg);
        setLiveModeNotice(msg);
      } finally {
        setProcessingAdminId(null);
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 450));

    setSandboxVerifications((prev) =>
      prev.map((item) =>
        item.id === verificationId
          ? {
              ...item,
              status: "approved",
              rejectionReason: null,
              reviewedAt: new Date().toISOString(),
            }
          : item
      )
    );

    if (userId === sandboxUser.uid) {
      setSandboxUser((prev) => ({
        ...prev,
        isLandlord: true,
        updatedAt: new Date().toISOString(),
      }));
    }

    setProcessingAdminId(null);
  };

  const handleRejectVerification = async (
    verificationId: string,
    userId: string,
    reason: string
  ) => {
    setAdminError(null);
    setProcessingAdminId(verificationId);

    if (backendMode === "live") {
      if (!liveAuthUid || !liveUser) {
        setAdminError("Sign in via WhatsApp OTP in Live mode first.");
        setProcessingAdminId(null);
        return;
      }
      if (!liveUser.isAdmin) {
        const msg = `Admin permissions required in Firestore (users/${liveUser.uid}.isAdmin == true) to reject verifications.`;
        setAdminError(msg);
        setLiveModeNotice(msg);
        setProcessingAdminId(null);
        return;
      }
      try {
        await rejectLiveVerification(verificationId, userId, reason);
        const refreshed = await fetchLiveVerifications();
        setLiveVerifications(refreshed);
        if (userId === liveUser.uid) {
          setLiveUser((prev) =>
            prev
              ? { ...prev, isLandlord: false, updatedAt: new Date().toISOString() }
              : prev
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not reject verification in Firestore.";
        setAdminError(msg);
        setLiveModeNotice(msg);
      } finally {
        setProcessingAdminId(null);
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 450));

    setSandboxVerifications((prev) =>
      prev.map((item) =>
        item.id === verificationId
          ? {
              ...item,
              status: "rejected",
              rejectionReason: reason,
              reviewedAt: new Date().toISOString(),
            }
          : item
      )
    );

    if (userId === sandboxUser.uid) {
      setSandboxUser((prev) => ({
        ...prev,
        isLandlord: false,
        updatedAt: new Date().toISOString(),
      }));
    }

    setProcessingAdminId(null);
  };

  // Sprint 2: Single Photo Upload (Cloudinary or Sandbox with Slow Network Fault)
  const handleUploadSinglePropertyPhoto = async (
    photo: PropertyPhotoDraft,
    propertyKey: string,
    index: number
  ): Promise<PropertyMediaItem> => {
    if (backendMode === "live") {
      return uploadLivePropertyPhotoToCloudinary(photo, propertyKey, index);
    }

    await new Promise((r) => setTimeout(r, 260));

    if (faultMode === "offline") {
      throw new Error("Offline: could not upload compressed JPEG.");
    }

    if (simulateSlowPhotoFail && index === 1) {
      setSimulateSlowPhotoFail(false);
      throw new Error("Simulated 3G timeout on Photo 2. Tap Retry to resume.");
    }

    return {
      url: photo.uri,
      publicId: `nyumba-direct/properties/${propertyKey}/photo_${index + 1}_${Date.now()}`,
      width: photo.width,
      height: photo.height,
    };
  };

  // Sprint 2: Publish New or Update Existing Property Listing
  const handleSubmitPropertyListing = async (
    input: PropertyWizardInput,
    editingPropertyId?: string
  ) => {
    if (!user.isLandlord) {
      throw new Error(
        "Verification required: only approved landlords can publish listings."
      );
    }
    if (input.media.length < 3) {
      throw new Error("At least 3 compressed photos are required.");
    }
    if (!isWithinUgandaBounds(input.location.latitude, input.location.longitude)) {
      throw new Error("Selected map pin must fall within Uganda boundaries.");
    }

    setIsSubmittingListing(true);
    try {
      if (backendMode === "live") {
        if (editingPropertyId) {
          await updateLivePropertyListing(
            editingPropertyId,
            user.uid,
            input,
            user.isAdmin
          );
        } else {
          await createLivePropertyListing(user.uid, user.isLandlord, input);
        }
        const refreshed = await fetchLiveLandlordProperties(user.uid);
        setLiveProperties(refreshed);
        setEditingListing(null);
        navigateScreen("my_listings");
        return;
      }

      await new Promise((r) => setTimeout(r, 400));
      const now = new Date().toISOString();

      if (editingPropertyId) {
        const target = sandboxProperties.find((p) => p.id === editingPropertyId);
        if (!target) throw new Error("Property listing not found.");
        if (target.landlordId !== user.uid && !user.isAdmin) {
          throw new Error(
            "Permission denied: you do not own this property listing."
          );
        }

        setSandboxProperties((prev) =>
          prev.map((item) =>
            item.id === editingPropertyId
              ? {
                  ...item,
                  ...input,
                  updatedAt: now,
                }
              : item
          )
        );
      } else {
        const created: PropertyListing = {
          id: `prop_${Date.now()}`,
          landlordId: user.uid,
          ...input,
          status: "active",
          isDeleted: false,
          reportCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        setSandboxProperties((prev) => [created, ...prev]);
      }

      setEditingListing(null);
      navigateScreen("my_listings");
    } finally {
      setIsSubmittingListing(false);
    }
  };

  const handleTogglePropertyStatus = async (
    listingId: string,
    nextStatus: Extract<PropertyStatus, "active" | "rented">
  ) => {
    setListingActionError(null);
    setProcessingPropertyId(listingId);
    try {
      if (backendMode === "live") {
        await toggleLivePropertyLifecycleStatus(
          listingId,
          user.uid,
          nextStatus,
          user.isAdmin
        );
        setLiveProperties((prev) =>
          prev.map((item) =>
            item.id === listingId
              ? {
                  ...item,
                  status: nextStatus,
                  updatedAt: new Date().toISOString(),
                }
              : item
          )
        );
      } else {
        await new Promise((r) => setTimeout(r, 250));
        const target = sandboxProperties.find((p) => p.id === listingId);
        if (!target || target.landlordId !== user.uid) {
          throw new Error(
            "Permission denied: you do not own this property listing."
          );
        }
        setSandboxProperties((prev) =>
          prev.map((item) =>
            item.id === listingId
              ? {
                  ...item,
                  status: nextStatus,
                  updatedAt: new Date().toISOString(),
                }
              : item
          )
        );
      }
    } catch (err) {
      setListingActionError(
        err instanceof Error ? err.message : "Could not update listing status."
      );
    } finally {
      setProcessingPropertyId(null);
    }
  };

  const handleDeletePropertyListing = async (listingId: string) => {
    setListingActionError(null);
    setProcessingPropertyId(listingId);
    try {
      if (backendMode === "live") {
        await softDeleteLivePropertyListing(listingId, user.uid, user.isAdmin);
        setLiveProperties((prev) =>
          prev.map((item) =>
            item.id === listingId
              ? { ...item, isDeleted: true, updatedAt: new Date().toISOString() }
              : item
          )
        );
      } else {
        await new Promise((r) => setTimeout(r, 250));
        const target = sandboxProperties.find((p) => p.id === listingId);
        if (!target || target.landlordId !== user.uid) {
          throw new Error(
            "Permission denied: you do not own this property listing."
          );
        }
        setSandboxProperties((prev) =>
          prev.map((item) =>
            item.id === listingId
              ? { ...item, isDeleted: true, updatedAt: new Date().toISOString() }
              : item
          )
        );
      }
    } catch (err) {
      setListingActionError(
        err instanceof Error ? err.message : "Could not delete listing."
      );
    } finally {
      setProcessingPropertyId(null);
    }
  };

  // QA Security Test: Attempt cross-landlord mutation on another landlord's property
  const handleRunCrossLandlordOwnershipTest = async () => {
    setListingActionError(null);
    navigateScreen("my_listings");
    if (backendMode === "live") {
      setListingActionError(
        "Cross-landlord seed (prop_other_landlord_999) is only available in Sandbox mode. In Live mode, Firestore rules block updates where landlordId != request.auth.uid."
      );
      return;
    }
    await handleTogglePropertyStatus(FOREIGN_PROPERTY_SEED.id, "rented");
  };

  // Sprint 4 (US-401): Toggle Save / Unsave Property to Tenant Wishlist
  const handleToggleSaveProperty = async (property: PropertyListing) => {
    if (!isAuthenticated) {
      setAuthGateNotice("Sign in via WhatsApp OTP to save properties to your wishlist.");
      navigateScreen("phone_login");
      return;
    }

    setTogglingSavePropertyId(property.id);
    try {
      const alreadySaved = savedProperties.some(
        (item) => item.propertyId === property.id
      );

      if (isLiveMode) {
        if (alreadySaved) {
          await unsaveLiveProperty(user.uid, property.id);
          setLiveSavedProperties((prev) =>
            prev.filter((item) => item.propertyId !== property.id)
          );
        } else {
          const saved = await saveLiveProperty(user.uid, property.id);
          setLiveSavedProperties((prev) => [
            saved,
            ...prev.filter((item) => item.propertyId !== property.id),
          ]);
        }
        return;
      }

      await new Promise((r) => setTimeout(r, 140));
      if (faultMode === "offline") {
        setLeadUnlockError("Network offline. Could not update your saved wishlist.");
        return;
      }

      if (alreadySaved) {
        setSandboxSavedProperties((prev) =>
          prev.filter((item) => item.propertyId !== property.id)
        );
      } else {
        const record: SavedPropertyRecord = {
          id: getSavedPropertyDocId(user.uid, property.id),
          userId: user.uid,
          propertyId: property.id,
          savedAt: new Date(effectiveNowMs).toISOString(),
        };
        setSandboxSavedProperties((prev) => [
          record,
          ...prev.filter((item) => item.propertyId !== property.id),
        ]);
      }
    } catch (err) {
      setLeadUnlockError(
        err instanceof Error ? err.message : "Could not update saved wishlist."
      );
    } finally {
      setTogglingSavePropertyId(null);
    }
  };

  // Sprint 4 (US-402): Unlock Landlord Contact with 24h Rolling Quota + Idempotency
  const handleUnlockLandlordContact = async (property: PropertyListing) => {
    if (!isAuthenticated) {
      setAuthGateNotice(
        "Sign in via WhatsApp OTP to unlock verified landlord contacts."
      );
      navigateScreen("phone_login");
      return;
    }

    setLeadUnlockError(null);
    setUnlockingPropertyId(property.id);
    try {
      if (isLiveMode) {
        const result = await unlockLiveLandlordContact({
          userId: user.uid,
          property,
        });
        setLiveContactUnlocks((prev) => [
          result.unlock,
          ...prev.filter((item) => item.propertyId !== property.id),
        ]);
        return;
      }

      await new Promise((r) => setTimeout(r, 240));
      if (faultMode === "offline") {
        throw new Error(
          "Unable to reach lead verification service while offline."
        );
      }

      const landlordContact = resolveSandboxLandlordContact(
        property.landlordId,
        sandboxUser
      );

      const { nextRecords } = evaluateAndApplyUnlock({
        existingRecords: sandboxContactUnlocks,
        userId: user.uid,
        propertyId: property.id,
        landlordId: property.landlordId,
        landlordContact,
        source: "sandbox",
        nowMs: effectiveNowMs,
        limit: DAILY_CONTACT_UNLOCK_LIMIT,
      });

      setSandboxContactUnlocks(nextRecords);
    } catch (err) {
      setLeadUnlockError(
        err instanceof Error
          ? err.message
          : "Unable to unlock landlord contact right now."
      );
    } finally {
      setUnlockingPropertyId(null);
    }
  };

  const handleRequireSignIn = (reason: string) => {
    setAuthGateNotice(reason);
    navigateScreen("phone_login");
  };

  const handleSignOut = async () => {
    setLiveModeNotice(null);
    setAdminError(null);
    setLeadUnlockError(null);
    if (backendMode === "live") {
      await signOutLiveUser().catch(() => {});
      setLiveAuthUid(null);
      setLiveUser(null);
      setLiveVerifications([]);
      setLiveProperties([]);
      setLiveBrowseProperties([]);
      setLiveSavedProperties([]);
      setLiveContactUnlocks([]);
      setLiveBrowseCursor(null);
      setHasMoreLiveBrowse(false);
    } else {
      setSandboxSignedIn(false);
    }
    navigateScreen("phone_login");
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem(BACKEND_MODE_KEY, "sandbox");
    localStorage.setItem(SANDBOX_SIGNED_IN_KEY, "true");
    setBackendMode("sandbox");
    setSandboxSignedIn(true);
    setSandboxUser(DEFAULT_USER);
    setSandboxVerifications(INITIAL_VERIFICATIONS);
    setSandboxProperties(INITIAL_PROPERTIES);
    setSandboxSavedProperties([
      {
        id: getSavedPropertyDocId(DEFAULT_USER.uid, "prop_ntinda_101"),
        userId: DEFAULT_USER.uid,
        propertyId: "prop_ntinda_101",
        savedAt: "2026-12-08T08:00:00Z",
      },
    ]);
    setSandboxContactUnlocks([]);
    setSandboxNowOffsetMs(0);
    setLeadUnlockError(null);
    setAuthGateNotice(null);
    setEditingListing(null);
    setListingActionError(null);
    setAdminError(null);
    setLiveModeNotice(null);
    setFaultMode("none");
    setSimulateSlowPhotoFail(false);
    setLoginError(null);
    setOtpError(null);
    setKycError(null);
    setOtpToastVisible(false);
    navigateScreen("profile_roles");
  };

  const handleHeaderCopy = async () => {
    const activeFile =
      EXPO_FILES.find((f) => f.id === selectedFileId) ?? EXPO_FILES[0];
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setHeaderCopied(true);
      window.setTimeout(() => setHeaderCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const pendingAdminCount = verifications.filter(
    (v) => v.status === "pending"
  ).length;
  const cloudinaryReady = isCloudinaryConfigured();
  const firebaseReady = isFirebaseConfigured();
  const otpWorkerReady = isOtpWorkerConfigured();

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E6E4DD] px-6 h-16 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#0F5132] flex items-center justify-center">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          <span className="text-[18px] font-bold tracking-tight text-[#0F172A]">
            Nyumba Direct
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#475569]">
          <button
            type="button"
            onClick={() => setRightTab("code")}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              rightTab === "code"
                ? "text-[#0F5132] font-semibold border-b-2 border-[#0F5132]"
                : "hover:text-[#0F172A]"
            }`}
          >
            Expo NativeWind
          </button>
          <button
            type="button"
            onClick={() => setRightTab("state")}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              rightTab === "state"
                ? "text-[#0F5132] font-semibold border-b-2 border-[#0F5132]"
                : "hover:text-[#0F172A]"
            }`}
          >
            Firestore State
          </button>
          <button
            type="button"
            onClick={() => setRightTab("architecture")}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              rightTab === "architecture"
                ? "text-[#0F5132] font-semibold border-b-2 border-[#0F5132]"
                : "hover:text-[#0F172A]"
            }`}
          >
            Stack &amp; Rules
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleHeaderCopy}
            className="h-10 px-4 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            {headerCopied ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied Screen</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Active Screen</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-7 grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-8 items-start">
        {/* Left Column: Interactive 390px Mobile Prototype + QA Controls */}
        <section className="flex flex-col items-center">
          {/* Screen Switcher Bar */}
          <div className="w-full max-w-[390px] mb-3">
            <div className="flex items-center justify-between text-[12px] text-[#475569] mb-2">
              <span className="font-semibold text-[#0F172A]">
                Mobile Workspace Preview
              </span>
              <span className="font-mono text-[11px] tabular-nums">
                390px · Kampala Direct
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 bg-white border border-[#E6E4DD] rounded-xl p-1">
              {(
                [
                  { id: "tenant_browse", label: "Browse" },
                  { id: "saved_wishlist", label: "Saved" },
                  { id: "profile_roles", label: "Roles" },
                  { id: "my_listings", label: "Listings" },
                  { id: "listing_wizard", label: "Wizard" },
                  { id: "phone_login", label: "Login" },
                  { id: "whatsapp_otp", label: "OTP" },
                  { id: "landlord_verification", label: "Verify" },
                  { id: "admin_queue", label: "Admin" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === "listing_wizard") setEditingListing(null);
                    navigateScreen(tab.id);
                  }}
                  className={`h-8 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    activeScreen === tab.id
                      ? "bg-[#0F5132] text-white"
                      : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F7F6F2]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* 390px Mobile Frame */}
          <div className="relative w-full max-w-[390px] h-[760px] bg-[#F7F6F2] rounded-[34px] border-[6px] border-[#1C1B18] shadow-[0_22px_50px_-14px_rgba(28,27,24,0.22)] overflow-hidden flex flex-col">
            <div className="h-7 bg-white border-b border-[#E6E4DD] px-5 flex items-center justify-between text-[11px] font-mono font-semibold text-[#0F172A] shrink-0">
              <span>09:41</span>
              <span className="text-[#475569]">MTN UG · 4G</span>
            </div>

            {otpToastVisible && activeScreen === "whatsapp_otp" && (
              <div className="mx-3 mt-2 bg-[#1C1B18] text-white rounded-2xl p-3 flex items-center justify-between gap-2 shadow-md shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0F5132] flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-stone-300">
                      WhatsApp · Nyumba Direct
                    </div>
                    <div className="text-[13px] font-mono font-bold tabular-nums">
                      Code: {generatedOtp}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOtpToastVisible(false)}
                  className="text-[11px] text-stone-300 hover:text-white px-2 py-1"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto thin-scroll flex flex-col">
              {isLiveMode && isAuthInitializing ? (
                <div className="flex flex-col items-center justify-center min-h-full bg-[#F7F6F2] px-6 text-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#E6F4EC] flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-[#0F5132] animate-spin" />
                  </div>
                  <div>
                    <p className="text-[15px] font-bold text-[#0F172A]">
                      Restoring session
                    </p>
                    <p className="text-[12px] text-[#475569] mt-1">
                      Checking saved Firebase login credentials...
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {activeScreen === "phone_login" && (
                    <div className="flex flex-col min-h-full">
                      {authGateNotice && (
                        <div className="mx-4 mt-3 bg-[#E6F4EC] border border-[#0F5132]/30 rounded-xl px-3 py-2 text-[12px] text-[#0F5132] font-medium flex items-center justify-between gap-2 shrink-0">
                          <span>{authGateNotice}</span>
                          <button
                            type="button"
                            onClick={() => navigateScreen("tenant_browse")}
                            className="text-[11px] font-bold underline shrink-0"
                          >
                            Back to Browse
                          </button>
                        </div>
                      )}
                      <PhoneLoginPreview
                        initialPhone={pendingPhone}
                        isLoading={isSendingOtp}
                        errorMessage={loginError}
                        onDismissError={() => setLoginError(null)}
                        onSubmit={handleRequestOtp}
                      />
                    </div>
                  )}

                  {activeScreen === "whatsapp_otp" && (
                    <WhatsAppOtpPreview
                      phoneNumber={pendingPhone}
                      resendCooldownSeconds={60}
                      attemptsRemaining={otpAttemptsLeft}
                      isLoading={isVerifyingOtp}
                      isResending={isResendingOtp}
                      errorMessage={otpError}
                      onVerify={handleVerifyOtp}
                      onResend={handleResendOtp}
                      onBack={() => {
                        setOtpError(null);
                        navigateScreen("phone_login");
                      }}
                    />
                  )}

                  {activeScreen === "profile_roles" && (
                    <ProfileRolePreview
                      user={user}
                      activeMode={user.activeMode}
                      verificationStatus={userVerificationStatus}
                      rejectionReason={userVerification?.rejectionReason}
                      pendingAdminCount={pendingAdminCount}
                      listingCount={myVisibleProperties.length}
                      activeRentalCount={browseRentals.length}
                      savedCount={savedProperties.length}
                      remainingQuota={quotaSummary.remainingQuota}
                      dailyLimit={quotaSummary.dailyLimit}
                      isSwitchingRole={isSwitchingRole}
                      isSavingName={isSavingName}
                      onSwitchMode={handleSwitchMode}
                      onUpdateFullName={handleUpdateName}
                      onNavigateBrowseRentals={() =>
                        navigateScreen("tenant_browse")
                      }
                      onNavigateWishlist={() =>
                        navigateScreen("saved_wishlist")
                      }
                      onNavigateVerification={() =>
                        navigateScreen("landlord_verification")
                      }
                      onNavigateAdminQueue={() => navigateScreen("admin_queue")}
                      onNavigateMyListings={() => {
                        setListingActionError(null);
                        navigateScreen("my_listings");
                      }}
                      onNavigateCreateListing={() => {
                        setEditingListing(null);
                        navigateScreen("listing_wizard");
                      }}
                      onSignOut={handleSignOut}
                    />
                  )}

                  {activeScreen === "tenant_browse" && (
                    <TenantBrowsePreview
                      listings={browseRentals}
                      isLoading={isLiveMode ? isLoadingLiveBrowse : false}
                      isLoadingMore={
                        isLiveMode ? isLoadingMoreLiveBrowse : false
                      }
                      hasMoreRemote={isLiveMode ? hasMoreLiveBrowse : false}
                      errorMessage={isLiveMode ? liveBrowseError : null}
                      isAuthenticated={isAuthenticated}
                      savedPropertyIds={savedPropertyIds}
                      contactUnlocks={contactUnlocks}
                      quotaSummary={quotaSummary}
                      nowMs={effectiveNowMs}
                      togglingSavePropertyId={togglingSavePropertyId}
                      unlockingPropertyId={unlockingPropertyId}
                      unlockError={leadUnlockError}
                      onToggleSave={handleToggleSaveProperty}
                      onUnlockContact={handleUnlockLandlordContact}
                      onOpenWishlist={() => navigateScreen("saved_wishlist")}
                      onRequireSignIn={handleRequireSignIn}
                      onDismissUnlockError={() => setLeadUnlockError(null)}
                      onRefresh={
                        isLiveMode ? refreshLiveBrowseProperties : undefined
                      }
                      onLoadMoreRemote={
                        isLiveMode ? loadMoreLiveBrowseProperties : undefined
                      }
                      onBack={() =>
                        navigateScreen(
                          isAuthenticated ? "profile_roles" : "phone_login"
                        )
                      }
                    />
                  )}

                  {activeScreen === "saved_wishlist" && (
                    <SavedWishlistPreview
                      listings={allKnownProperties}
                      savedRecords={savedProperties}
                      isAuthenticated={isAuthenticated}
                      contactUnlocks={contactUnlocks}
                      quotaSummary={quotaSummary}
                      nowMs={effectiveNowMs}
                      togglingPropertyId={togglingSavePropertyId}
                      unlockingPropertyId={unlockingPropertyId}
                      unlockError={leadUnlockError}
                      onToggleSave={handleToggleSaveProperty}
                      onUnlockContact={handleUnlockLandlordContact}
                      onRequireSignIn={handleRequireSignIn}
                      onDismissUnlockError={() => setLeadUnlockError(null)}
                      onExploreRentals={() => navigateScreen("tenant_browse")}
                      onBack={() =>
                        navigateScreen(
                          isAuthenticated ? "profile_roles" : "tenant_browse"
                        )
                      }
                    />
                  )}

                  {activeScreen === "landlord_verification" && (
                    <LandlordVerificationPreview
                      userId={user.uid}
                      isSubmitting={isSubmittingKyc}
                      errorMessage={kycError}
                      onSubmit={handleSubmitVerification}
                      onBack={() => navigateScreen("profile_roles")}
                    />
                  )}

                  {activeScreen === "admin_queue" &&
                    (!user.isAdmin ? (
                      <div className="flex flex-col min-h-full bg-[#F7F6F2]">
                        <div className="flex items-center justify-between px-3 h-14 bg-white border-b border-[#E6E4DD] shrink-0">
                          <button
                            type="button"
                            onClick={() => navigateScreen("profile_roles")}
                            aria-label="Back to profile"
                            className="w-11 h-11 rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F1EFEA]"
                          >
                            <ArrowLeft className="w-[22px] h-[22px]" />
                          </button>
                          <span className="text-[15px] font-semibold text-[#0F172A]">
                            Admin Review Queue
                          </span>
                          <div className="w-11" />
                        </div>
                        <div className="p-5 flex flex-col gap-4">
                          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5 flex flex-col gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] flex items-center justify-center">
                              <ShieldAlert className="w-5 h-5 text-[#D97706]" />
                            </div>
                            <h3 className="text-[16px] font-bold text-[#0F172A]">
                              Admin Access Required
                            </h3>
                            <p className="text-[13px] leading-[19px] text-[#475569]">
                              {isLiveMode
                                ? liveAuthUid
                                  ? `Only Firestore accounts with isAdmin: true on users/${liveAuthUid} can review landlord KYC submissions.`
                                  : "Sign in via WhatsApp OTP with an admin account (isAdmin: true in Firestore) to review landlord KYC submissions."
                                : "Enable the Admin Role Flag in the QA Simulator below to test approving or rejecting landlord KYC submissions."}
                            </p>
                            {isLiveMode && !liveAuthUid && (
                              <button
                                type="button"
                                onClick={() => navigateScreen("phone_login")}
                                className="h-11 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold"
                              >
                                Sign in via WhatsApp OTP
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => navigateScreen("profile_roles")}
                              className="h-10 rounded-xl border border-[#E6E4DD] text-[13px] font-semibold text-[#475569] hover:bg-[#F7F6F2]"
                            >
                              Back to Account
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <AdminVerificationPreview
                        verifications={verifications}
                        processingId={processingAdminId}
                        errorMessage={adminError}
                        onDismissError={() => setAdminError(null)}
                        onApprove={handleApproveVerification}
                        onReject={handleRejectVerification}
                        onBack={() => navigateScreen("profile_roles")}
                      />
                    ))}

                  {activeScreen === "my_listings" && (
                    <MyListingsPreview
                      listings={myVisibleProperties}
                      processingPropertyId={processingPropertyId}
                      actionError={listingActionError}
                      onDismissError={() => setListingActionError(null)}
                      onCreateNew={() => {
                        setEditingListing(null);
                        navigateScreen("listing_wizard");
                      }}
                      onEditListing={(listing) => {
                        setEditingListing(listing);
                        navigateScreen("listing_wizard");
                      }}
                      onToggleStatus={handleTogglePropertyStatus}
                      onDeleteListing={handleDeletePropertyListing}
                      onBack={() => navigateScreen("profile_roles")}
                    />
                  )}

                  {activeScreen === "listing_wizard" &&
                    (!user.isLandlord ? (
                      <div className="p-5 flex flex-col gap-4">
                        <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5 flex flex-col gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] flex items-center justify-center">
                            <ShieldAlert className="w-5 h-5 text-[#D97706]" />
                          </div>
                          <h3 className="text-[16px] font-bold text-[#0F172A]">
                            Verified Landlord Required
                          </h3>
                          <p className="text-[13px] leading-[19px] text-[#475569]">
                            Only landlords with approved NIN and ownership verification can publish rental listings.
                          </p>
                          <button
                            type="button"
                            onClick={() => navigateScreen("landlord_verification")}
                            className="h-11 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold"
                          >
                            Verify Landlord Identity
                          </button>
                          <button
                            type="button"
                            onClick={() => navigateScreen("profile_roles")}
                            className="h-10 rounded-xl border border-[#E6E4DD] text-[13px] font-semibold text-[#475569] hover:bg-[#F7F6F2]"
                          >
                            Back to Account
                          </button>
                        </div>
                      </div>
                    ) : (
                      <ListingWizardPreview
                        key={editingListing?.id ?? "new"}
                        landlordId={user.uid}
                        initialListing={editingListing}
                        isSubmitting={isSubmittingListing}
                        onUploadSinglePhoto={handleUploadSinglePropertyPhoto}
                        onSubmitListing={handleSubmitPropertyListing}
                        onBack={() => {
                          setEditingListing(null);
                          navigateScreen("my_listings");
                        }}
                      />
                    ))}
                </>
              )}
            </div>
          </div>

          {/* Backend Mode & Shift-Left QA Controls */}
          <div className="w-full max-w-[390px] mt-4 bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-3.5">
            {/* Sandbox vs Live Backend Toggle */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E4DD]">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#0F5132]" />
                <span className="text-[12px] font-bold text-[#0F172A]">
                  Session &amp; API Mode
                </span>
              </div>
              <div className="flex items-center bg-[#EAE7DF] rounded-xl p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setBackendMode("sandbox");
                    setLiveModeNotice(null);
                    setAdminError(null);
                    setListingActionError(null);
                    navigateScreen(sandboxSignedIn ? "profile_roles" : "phone_login");
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    backendMode === "sandbox"
                      ? "bg-white text-[#0F172A] shadow-sm"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Sandbox
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBackendMode("live");
                    setLiveModeNotice(null);
                    setAdminError(null);
                    setListingActionError(null);
                    if (liveAuthUid) {
                      navigateScreen("profile_roles");
                    } else if (!isAuthInitializing) {
                      navigateScreen("phone_login");
                    }
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    backendMode === "live"
                      ? "bg-[#0F5132] text-white shadow-sm"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Live Render + Firebase
                </button>
              </div>
            </div>

            {backendMode === "live" && !isAuthInitializing && (!liveAuthUid || liveModeNotice) && (
              <div className="bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-xl p-3 text-[12px] leading-[17px] text-[#6E3900] flex flex-col gap-2">
                <span>
                  {liveModeNotice ||
                    "Live Firebase requires an authenticated WhatsApp OTP session and published firestore.rules on your project."}
                </span>
                <div className="flex items-center gap-2">
                  {!liveAuthUid && (
                    <button
                      type="button"
                      onClick={() => navigateScreen("phone_login")}
                      className="h-7 px-2.5 rounded-lg bg-[#0F5132] text-white text-[11px] font-semibold"
                    >
                      Sign in via WhatsApp OTP
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRightTab("code");
                      setSelectedFileId("firestore.rules");
                    }}
                    className="h-7 px-2.5 rounded-lg bg-white border border-[#D97706]/40 text-[#6E3900] text-[11px] font-semibold"
                  >
                    View firestore.rules
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[13px] font-bold text-[#0F172A]">
                QA Fault &amp; Security Simulator
              </span>
              <button
                type="button"
                onClick={handleResetDemo}
                className="text-[12px] font-semibold text-[#0F5132] hover:underline flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "none", label: "Normal Flow" },
                  { id: "offline", label: "Offline / Down" },
                  { id: "rate_limit", label: "OTP Rate Limit" },
                  { id: "expired_otp", label: "Expired OTP" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setFaultMode(mode.id)}
                  className={`h-9 px-2.5 rounded-lg border text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    faultMode === mode.id
                      ? mode.id === "none"
                        ? "bg-[#E6F4EC] border-[#0F5132] text-[#0F5132]"
                        : "bg-[#FEF2F2] border-[#B91C1C] text-[#B91C1C]"
                      : "bg-[#F7F6F2] border-[#E6E4DD] text-[#475569] hover:bg-[#F1EFEA]"
                  }`}
                >
                  {mode.id === "offline" && <WifiOff className="w-3.5 h-3.5" />}
                  <span className="truncate">{mode.label}</span>
                </button>
              ))}
            </div>

            {/* Sprint 2 & Sprint 4 QA Controls */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSimulateSlowPhotoFail((prev) => !prev)}
                className={`h-9 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                  simulateSlowPhotoFail
                    ? "bg-[#FEF3C7] border-[#D97706] text-[#6E3900]"
                    : "bg-[#F7F6F2] border-[#E6E4DD] text-[#475569] hover:bg-[#F1EFEA]"
                }`}
              >
                <span className="truncate">
                  {simulateSlowPhotoFail
                    ? "Photo 2 Fail: Armed"
                    : "Simulate Photo Fail"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleRunCrossLandlordOwnershipTest}
                className="h-9 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[11px] font-semibold text-[#475569] hover:text-[#B91C1C] transition-colors truncate"
              >
                Test Ownership Guard
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isLiveMode}
                onClick={() => {
                  setSandboxSignedIn((prev) => !prev);
                  setLeadUnlockError(null);
                  setAuthGateNotice(null);
                }}
                className={`h-9 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  isLiveMode ? "opacity-60 cursor-not-allowed " : ""
                }${
                  isAuthenticated
                    ? "bg-[#E6F4EC] border-[#0F5132]/30 text-[#0F5132]"
                    : "bg-[#FEF3C7] border-[#D97706] text-[#6E3900]"
                }`}
              >
                {isAuthenticated ? (
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <UserX className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {isAuthenticated ? "Tenant Signed In" : "Guest (Auth Gate)"}
                </span>
              </button>

              <button
                type="button"
                disabled={isLiveMode}
                onClick={() => {
                  setSandboxNowOffsetMs((prev) => prev + ROLLING_WINDOW_MS + 1000);
                  setLeadUnlockError(null);
                }}
                className={`h-9 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#E6F4EC] text-[11px] font-semibold text-[#0F5132] flex items-center justify-center gap-1.5 transition-colors ${
                  isLiveMode ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate font-mono tabular-nums">
                  +24h ({quotaSummary.remainingQuota}/{quotaSummary.dailyLimit})
                </span>
              </button>
            </div>

            <div className="pt-3 border-t border-[#E6E4DD] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-[#475569]">
                  Verified Landlord (<span className="font-mono">isLandlord</span>)
                </span>
                <button
                  type="button"
                  disabled={isLiveMode}
                  onClick={() =>
                    setSandboxUser((prev) => ({
                      ...prev,
                      isLandlord: !prev.isLandlord,
                    }))
                  }
                  className={`h-7 px-3 rounded-lg text-[11px] font-semibold transition-colors ${
                    isLiveMode ? "opacity-60 cursor-not-allowed " : ""
                  }${
                    user.isLandlord
                      ? "bg-[#E6F4EC] text-[#0F5132] border border-[#0F5132]/30"
                      : "bg-[#F1EFEA] text-[#475569] border border-[#E6E4DD]"
                  }`}
                >
                  {user.isLandlord ? "Verified" : "Unverified"}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[12px] text-[#475569]">
                  Admin Role Flag (<span className="font-mono">isAdmin</span>)
                </span>
                <button
                  type="button"
                  disabled={isLiveMode}
                  onClick={() =>
                    setSandboxUser((prev) => ({
                      ...prev,
                      isAdmin: !prev.isAdmin,
                    }))
                  }
                  className={`h-7 px-3 rounded-lg text-[11px] font-semibold transition-colors ${
                    isLiveMode ? "opacity-60 cursor-not-allowed " : ""
                  }${
                    user.isAdmin
                      ? "bg-[#FEF3C7] text-[#6E3900] border border-[#F59E0B]/40"
                      : "bg-[#F1EFEA] text-[#475569] border border-[#E6E4DD]"
                  }`}
                >
                  {user.isAdmin ? "Enabled" : "Disabled"}
                </button>
              </div>

              {isLiveMode && (
                <p className="text-[11px] leading-[15px] text-[#64748B]">
                  Live mode: role flags are read-only from Firestore{" "}
                  <span className="font-mono">
                    users/{user.uid || "<uid>"}
                  </span>
                  .
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Expo Code Inspector, Live Firestore State & Stack */}
        <section className="min-w-0 flex flex-col gap-4">
          {/* Mobile Tab Switcher */}
          <div className="flex md:hidden items-center gap-1 bg-white border border-[#E6E4DD] rounded-xl p-1">
            <button
              type="button"
              onClick={() => setRightTab("code")}
              className={`flex-1 h-9 rounded-lg text-[12px] font-semibold ${
                rightTab === "code" ? "bg-[#0F5132] text-white" : "text-[#475569]"
              }`}
            >
              Expo Code
            </button>
            <button
              type="button"
              onClick={() => setRightTab("state")}
              className={`flex-1 h-9 rounded-lg text-[12px] font-semibold ${
                rightTab === "state" ? "bg-[#0F5132] text-white" : "text-[#475569]"
              }`}
            >
              Firestore State
            </button>
            <button
              type="button"
              onClick={() => setRightTab("architecture")}
              className={`flex-1 h-9 rounded-lg text-[12px] font-semibold ${
                rightTab === "architecture"
                  ? "bg-[#0F5132] text-white"
                  : "text-[#475569]"
              }`}
            >
              Stack &amp; Rules
            </button>
          </div>

          {rightTab === "code" && (
            <>
              <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-[20px] font-bold text-[#0F172A] tracking-tight">
                    React Native + Expo NativeWind Components
                  </h1>
                  <p className="text-[13px] text-[#475569] mt-1">
                    Sprint 1 Auth &amp; KYC, Sprint 2 Property Listing Engine, Sprint 3 Paginated Tenant Discovery, and Sprint 4 Lead Connection &amp; Anti-Spam Guardrails.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[12px] text-[#475569] shrink-0">
                  <Smartphone className="w-4 h-4 text-[#0F5132]" />
                  <span>Expo SDK 52+</span>
                  <span>·</span>
                  <span>NativeWind v4</span>
                </div>
              </div>

              <CodeInspectorPanel
                selectedFileId={selectedFileId}
                onSelectFile={setSelectedFileId}
              />
            </>
          )}

          {rightTab === "state" && (
            <div className="flex flex-col gap-4">
              <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Bookmark className="w-4 h-4 text-[#0F5132]" />
                  <h2 className="text-[16px] font-bold text-[#0F172A]">
                    Firestore: savedProperties ({savedProperties.length})
                  </h2>
                </div>
                <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-xl p-4 text-[12px] font-mono overflow-x-auto leading-[20px]">
                  {JSON.stringify(savedProperties, null, 2)}
                </pre>
              </div>

              <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Unlock className="w-4 h-4 text-[#D97706]" />
                  <h2 className="text-[16px] font-bold text-[#0F172A]">
                    Firestore: contactUnlocks ({quotaSummary.usedQuota}/{quotaSummary.dailyLimit} active in 24h)
                  </h2>
                </div>
                <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-xl p-4 text-[12px] font-mono overflow-x-auto leading-[20px]">
                  {JSON.stringify(contactUnlocks, null, 2)}
                </pre>
              </div>

              <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Building2 className="w-4 h-4 text-[#0F5132]" />
                  <h2 className="text-[16px] font-bold text-[#0F172A]">
                    Firestore: properties ({myVisibleProperties.length} active/rented)
                  </h2>
                </div>
                <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-xl p-4 text-[12px] font-mono overflow-x-auto leading-[20px]">
                  {JSON.stringify(properties, null, 2)}
                </pre>
              </div>

              <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Database className="w-4 h-4 text-[#0F5132]" />
                  <h2 className="text-[16px] font-bold text-[#0F172A]">
                    Firestore: users/{user.uid}
                  </h2>
                </div>
                <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-xl p-4 text-[12px] font-mono overflow-x-auto leading-[20px]">
                  {JSON.stringify(user, null, 2)}
                </pre>
              </div>

              <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-4 h-4 text-[#D97706]" />
                  <h2 className="text-[16px] font-bold text-[#0F172A]">
                    Firestore: landlordVerifications ({verifications.length})
                  </h2>
                </div>
                <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-xl p-4 text-[12px] font-mono overflow-x-auto leading-[20px]">
                  {JSON.stringify(verifications, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {rightTab === "architecture" && (
            <div className="bg-white border border-[#E6E4DD] rounded-2xl p-6 flex flex-col gap-5">
              <div>
                <h2 className="text-[20px] font-bold text-[#0F172A] mb-1">
                  Wired Backend Endpoints &amp; Sprint 1–4 Architecture
                </h2>
                <p className="text-[14px] text-[#475569]">
                  Firebase Auth persistence, Render Neonize OTP Worker, Cloudinary media storage, OpenStreetMap/Leaflet discovery, and 24h Rolling Quota Cloud Function ({getCloudFunctionUnlockUrl() ? "Cloud Function Configured" : "Spark Firestore Fallback Active"}).
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-[#E6E4DD] rounded-xl p-4 bg-[#F7F6F2]">
                  <h3 className="text-[14px] font-bold text-[#0F172A] mb-1.5">
                    01. Render WhatsApp OTP Worker
                  </h3>
                  <p className="text-[12px] font-mono text-[#0F5132] break-all mb-1.5">
                    {otpWorkerReady
                      ? OTP_WORKER_BASE_URL
                      : "Not configured (set VITE_OTP_WORKER_URL)"}
                  </p>
                  <p className="text-[13px] leading-[20px] text-[#475569]">
                    Calls <span className="font-mono text-[#0F172A]">/request-otp</span> and <span className="font-mono text-[#0F172A]">/verify-otp</span>, then authenticates Firebase via <span className="font-mono text-[#0F172A]">signInWithCustomToken</span>.
                  </p>
                </div>

                <div className="border border-[#E6E4DD] rounded-xl p-4 bg-[#F7F6F2]">
                  <h3 className="text-[14px] font-bold text-[#0F172A] mb-1.5">
                    02. Firebase Auth &amp; Firestore
                  </h3>
                  <p className="text-[12px] font-mono text-[#0F5132] mb-1.5">
                    {firebaseReady
                      ? `Project: ${firebaseConfig.projectId}`
                      : "Not configured (set VITE_FIREBASE_*)"}
                  </p>
                  <p className="text-[13px] leading-[20px] text-[#475569]">
                    Persists sessions across restarts (<span className="font-mono text-[#0F172A]">browserLocalPersistence</span> / <span className="font-mono text-[#0F172A]">AsyncStorage</span>) and enforces <span className="font-mono text-[#0F172A]">landlordId</span> rules.
                  </p>
                </div>

                <div className="border border-[#E6E4DD] rounded-xl p-4 bg-[#F7F6F2]">
                  <h3 className="text-[14px] font-bold text-[#0F172A] mb-1.5">
                    03. Cloudinary KYC &amp; Property Photos
                  </h3>
                  <p className="text-[12px] font-mono text-[#0F5132] mb-1.5">
                    Status: {cloudinaryReady ? "Env Configured" : "Set VITE_CLOUDINARY_* in .env"}
                  </p>
                  <p className="text-[13px] leading-[20px] text-[#475569]">
                    Compresses 3+ listing photos to 1280px JPEG before uploading to <span className="font-mono text-[#0F172A]">nyumba-direct/properties/{"{propertyId}"}</span> with per-photo Retry support.
                  </p>
                </div>

                <div className="border border-[#E6E4DD] rounded-xl p-4 bg-[#F7F6F2]">
                  <h3 className="text-[14px] font-bold text-[#0F172A] mb-1.5">
                    04. Expo Required Packages
                  </h3>
                  <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-lg p-3 text-[11px] font-mono overflow-x-auto">
                    npx expo install firebase @react-native-async-storage/async-storage lucide-react-native react-native-svg react-native-safe-area-context nativewind tailwindcss expo-image-picker expo-image-manipulator react-native-webview
                  </pre>
                </div>
              </div>

              <div className="border border-[#E6E4DD] rounded-xl p-4 bg-[#F7F6F2]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#0F5132]" />
                    <h3 className="text-[14px] font-bold text-[#0F172A]">
                      Firestore Security Rules (uganda-rentals-app)
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-white border border-[#E6E4DD] rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => setRulesScope("all")}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          rulesScope === "all"
                            ? "bg-[#0F5132] text-white"
                            : "text-[#475569] hover:text-[#0F172A]"
                        }`}
                      >
                        Sprint 2 (Full)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRulesScope("sprint1")}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          rulesScope === "sprint1"
                            ? "bg-[#0F5132] text-white"
                            : "text-[#475569] hover:text-[#0F172A]"
                        }`}
                      >
                        Sprint 1 Only
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const code =
                          rulesScope === "sprint1"
                            ? firestoreSprint1RulesCode
                            : firestoreRulesCode;
                        const blob = new Blob([code], {
                          type: "text/plain;charset=utf-8",
                        });
                        const url = URL.createObjectURL(blob);
                        const anchor = document.createElement("a");
                        anchor.href = url;
                        anchor.download = "firestore.rules";
                        anchor.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="h-8 px-3 rounded-lg border border-[#E6E4DD] bg-white hover:bg-[#F1EFEA] text-[#0F172A] text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-[#0F5132]" />
                      <span>Download firestore.rules</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const code =
                          rulesScope === "sprint1"
                            ? firestoreSprint1RulesCode
                            : firestoreRulesCode;
                        await navigator.clipboard.writeText(code).catch(() => {});
                        setRulesCopied(true);
                        window.setTimeout(() => setRulesCopied(false), 1800);
                      }}
                      className="h-8 px-3 rounded-lg bg-[#0F5132] hover:bg-[#093622] text-white text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {rulesCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{rulesCopied ? "Copied Rules" : "Copy Rules"}</span>
                    </button>
                  </div>
                </div>
                <p className="text-[12px] text-[#475569] mb-2">
                  {rulesScope === "sprint1" ? (
                    <>
                      Sprint 1 rules only (<span className="font-mono text-[#0F172A]">users</span> and <span className="font-mono text-[#0F172A]">landlordVerifications</span>). Download or copy and publish in Firebase Console → Firestore Database → Rules.
                    </>
                  ) : (
                    <>
                      Sprint 1 + Sprint 2 rules (<span className="font-mono text-[#0F172A]">users</span>, <span className="font-mono text-[#0F172A]">landlordVerifications</span>, and <span className="font-mono text-[#0F172A]">properties</span>). Download or copy and publish in Firebase Console → Firestore Database → Rules.
                    </>
                  )}
                </p>
                <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-lg p-3 text-[11px] font-mono overflow-x-auto max-h-56 leading-[18px]">
                  {rulesScope === "sprint1" ? firestoreSprint1RulesCode : firestoreRulesCode}
                </pre>
              </div>

              <div className="border border-[#E6E4DD] rounded-xl p-4 bg-[#F7F6F2]">
                <div className="flex items-center gap-2 mb-2">
                  <FileCode2 className="w-4 h-4 text-[#0F5132]" />
                  <h3 className="text-[14px] font-bold text-[#0F172A]">
                    Expo Environment Variables Needed (.env)
                  </h3>
                </div>
                <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-lg p-3 text-[12px] font-mono overflow-x-auto leading-[20px]">{`EXPO_PUBLIC_OTP_WORKER_URL=https://your-otp-worker.onrender.com
EXPO_PUBLIC_OTP_REQUEST_PATH=/request-otp
EXPO_PUBLIC_OTP_VERIFY_PATH=/verify-otp
EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME=YOUR_CLOUDINARY_CLOUD_NAME
EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET=YOUR_UNSIGNED_UPLOAD_PRESET
EXPO_PUBLIC_FIREBASE_API_KEY=YOUR_FIREBASE_API_KEY
EXPO_PUBLIC_FIREBASE_PROJECT_ID=YOUR_FIREBASE_PROJECT_ID`}</pre>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
