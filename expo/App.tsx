import "./global.css";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, type DocumentData, type QueryDocumentSnapshot } from "firebase/firestore";

import { auth, db } from "./src/config/firebase";
import { pickVerificationDocument } from "./src/hooks/useDocumentPicker";
import { pickAndCompressPropertyPhotos } from "./src/hooks/useImageCompressor";
import {
  approveLandlordVerification,
  fetchUserLatestVerification,
  fetchVerificationQueue,
  rejectLandlordVerification,
  requestWhatsAppOtp,
  signOutUser,
  submitLandlordVerification,
  switchUserRoleMode,
  updateUserProfileName,
  verifyWhatsAppOtpAndSignIn,
} from "./src/services/authService";
import { uploadPropertyPhotoToCloudinary } from "./src/services/cloudinaryService";
import {
  createPropertyListing,
  fetchActivePropertiesPage,
  fetchLandlordProperties,
  softDeletePropertyListing,
  togglePropertyLifecycleStatus,
  updatePropertyListing,
} from "./src/services/propertyService";
import {
  fetchContactUnlocks,
  fetchSavedProperties,
  removePropertyFromWishlist,
  savePropertyToWishlist,
  unlockLandlordContact,
} from "./src/services/leadService";
import {
  DAILY_CONTACT_UNLOCK_LIMIT,
  evaluateRollingQuota,
} from "./src/utils/leadConnection";
import { DISCOVERY_PAGE_SIZE } from "./src/utils/tenantDiscovery";
import { PhoneLoginScreen } from "./src/screens/PhoneLoginScreen";
import { WhatsAppOtpScreen } from "./src/screens/WhatsAppOtpScreen";
import { ProfileRoleScreen } from "./src/screens/ProfileRoleScreen";
import { LandlordVerificationScreen } from "./src/screens/LandlordVerificationScreen";
import { AdminVerificationScreen } from "./src/screens/AdminVerificationScreen";
import { MyListingsScreen } from "./src/screens/MyListingsScreen";
import { ListingWizardScreen } from "./src/screens/ListingWizardScreen";
import { TenantBrowseScreen } from "./src/screens/TenantBrowseScreen";
import { SavedWishlistScreen } from "./src/screens/SavedWishlistScreen";
import type {
  ActiveRoleMode,
  LandlordVerificationPayload,
  LandlordVerificationRecord,
  UserProfile,
  VerificationStatus,
} from "./src/types/auth";
import type {
  PropertyListing,
  PropertyMediaItem,
  PropertyPhotoDraft,
  PropertyStatus,
  PropertyWizardInput,
} from "./src/types/property";
import type {
  ContactUnlockRecord,
  SavedPropertyRecord,
} from "./src/types/sprint4";

type ScreenRoute =
  | "phone_login"
  | "whatsapp_otp"
  | "profile_roles"
  | "landlord_verification"
  | "admin_queue"
  | "tenant_browse"
  | "saved_wishlist"
  | "my_listings"
  | "listing_wizard";

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [screen, setScreen] = useState<ScreenRoute>("phone_login");

  // Auth & OTP State
  const [pendingPhone, setPendingPhone] = useState("");
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);
  const [isResendingOtp, setIsResendingOtp] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  // Authenticated User & Verification State
  const [user, setUser] = useState<UserProfile | null>(null);
  const [latestVerification, setLatestVerification] =
    useState<LandlordVerificationRecord | null>(null);
  const [adminQueue, setAdminQueue] = useState<LandlordVerificationRecord[]>([]);
  const [isSwitchingRole, setIsSwitchingRole] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);
  const [isSubmittingKyc, setIsSubmittingKyc] = useState(false);
  const [kycError, setKycError] = useState<string | null>(null);
  const [processingAdminId, setProcessingAdminId] = useState<string | null>(null);

  // Sprint 2 & Sprint 3: Property Listing + Paginated Discovery State
  const [properties, setProperties] = useState<PropertyListing[]>([]);
  const [browseProperties, setBrowseProperties] = useState<PropertyListing[]>(
    []
  );
  const [browseCursor, setBrowseCursor] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreBrowse, setHasMoreBrowse] = useState(false);
  const [isLoadingBrowse, setIsLoadingBrowse] = useState(false);
  const [isLoadingMoreBrowse, setIsLoadingMoreBrowse] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [editingListing, setEditingListing] = useState<PropertyListing | null>(
    null
  );
  const [isSubmittingListing, setIsSubmittingListing] = useState(false);
  const [processingPropertyId, setProcessingPropertyId] = useState<string | null>(
    null
  );
  const [listingActionError, setListingActionError] = useState<string | null>(
    null
  );

  // Sprint 4: Saved Wishlist & Lead Connection Quota State
  const [savedProperties, setSavedProperties] = useState<SavedPropertyRecord[]>(
    []
  );
  const [contactUnlocks, setContactUnlocks] = useState<ContactUnlockRecord[]>(
    []
  );
  const [togglingSavePropertyId, setTogglingSavePropertyId] = useState<
    string | null
  >(null);
  const [unlockingPropertyId, setUnlockingPropertyId] = useState<string | null>(
    null
  );
  const [leadUnlockError, setLeadUnlockError] = useState<string | null>(null);

  const loadUserContext = useCallback(async (uid: string, fallbackPhone?: string | null) => {
    const userSnap = await getDoc(doc(db, "users", uid));
    if (!userSnap.exists()) {
      if (fallbackPhone && fallbackPhone.length >= 7) {
        const now = new Date().toISOString();
        const seeded: UserProfile = {
          uid,
          phoneNumber: fallbackPhone,
          fullName: "",
          isTenant: true,
          isLandlord: false,
          isAdmin: false,
          isPhoneVerified: true,
          activeMode: "tenant",
          createdAt: now,
          updatedAt: now,
        };
        setUser(seeded);
        setScreen("profile_roles");
        return;
      }
      setUser(null);
      setScreen("phone_login");
      return;
    }

    const profile = { uid, ...(userSnap.data() as Omit<UserProfile, "uid">) };
    setUser(profile);

    const [
      userVer,
      landlordListings,
      queue,
      firstBrowsePage,
      savedList,
      unlockList,
    ] = await Promise.all([
      fetchUserLatestVerification(uid).catch(() => null),
      profile.isLandlord
        ? fetchLandlordProperties(uid).catch(() => [])
        : Promise.resolve([]),
      profile.isAdmin
        ? fetchVerificationQueue().catch(() => [])
        : Promise.resolve([]),
      fetchActivePropertiesPage({ pageSize: DISCOVERY_PAGE_SIZE }).catch(() => ({
        items: [],
        lastDoc: null,
        hasMore: false,
        usedFallbackIndex: false,
      })),
      fetchSavedProperties(uid).catch(() => []),
      fetchContactUnlocks(uid).catch(() => []),
    ]);

    setLatestVerification(userVer);
    setProperties(landlordListings);
    setAdminQueue(queue);
    setBrowseProperties(firstBrowsePage.items);
    setBrowseCursor(firstBrowsePage.lastDoc);
    setHasMoreBrowse(firstBrowsePage.hasMore);
    setSavedProperties(savedList);
    setContactUnlocks(unlockList);
    setScreen("profile_roles");
  }, []);

  const refreshBrowseProperties = useCallback(async () => {
    setBrowseError(null);
    setIsLoadingBrowse(true);
    try {
      const page = await fetchActivePropertiesPage({
        pageSize: DISCOVERY_PAGE_SIZE,
      });
      setBrowseProperties(page.items);
      setBrowseCursor(page.lastDoc);
      setHasMoreBrowse(page.hasMore);
    } catch (err) {
      setBrowseError(
        err instanceof Error
          ? err.message
          : "Unable to load active properties right now."
      );
    } finally {
      setIsLoadingBrowse(false);
    }
  }, []);

  const loadMoreBrowseProperties = useCallback(async () => {
    if (!hasMoreBrowse || !browseCursor || isLoadingMoreBrowse) return;
    setIsLoadingMoreBrowse(true);
    try {
      const page = await fetchActivePropertiesPage({
        pageSize: DISCOVERY_PAGE_SIZE,
        cursor: browseCursor,
      });
      setBrowseProperties((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const appended = page.items.filter((item) => !seen.has(item.id));
        return [...prev, ...appended];
      });
      setBrowseCursor(page.lastDoc);
      setHasMoreBrowse(page.hasMore);
    } catch (err) {
      setBrowseError(
        err instanceof Error
          ? err.message
          : "Unable to load more properties."
      );
    } finally {
      setIsLoadingMoreBrowse(false);
    }
  }, [hasMoreBrowse, browseCursor, isLoadingMoreBrowse]);

  // Restore session & unified role state across app restarts
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          await loadUserContext(firebaseUser.uid, firebaseUser.phoneNumber);
        } else {
          setUser(null);
          setLatestVerification(null);
          setProperties([]);
          setBrowseProperties([]);
          setBrowseCursor(null);
          setHasMoreBrowse(false);
          setSavedProperties([]);
          setContactUnlocks([]);
          setAdminQueue([]);
          setScreen("phone_login");
        }
      } catch {
        // Keep user on profile_roles if already hydrated, otherwise login
        setUser((prev) => {
          setScreen(prev ? "profile_roles" : "phone_login");
          return prev;
        });
      } finally {
        setInitializing(false);
      }
    });

    return unsubscribe;
  }, [loadUserContext]);

  const handleRequestOtp = async (e164Phone: string) => {
    setLoginError(null);
    setIsLoadingAuth(true);
    try {
      await requestWhatsAppOtp(e164Phone);
      setPendingPhone(e164Phone);
      setOtpError(null);
      setScreen("whatsapp_otp");
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : "Unable to send WhatsApp OTP. Check your connection."
      );
    } finally {
      setIsLoadingAuth(false);
    }
  };

  const handleVerifyOtp = async (code: string) => {
    setOtpError(null);
    setIsLoadingAuth(true);
    try {
      const profile = await verifyWhatsAppOtpAndSignIn(pendingPhone, code);
      setUser(profile);
      await loadUserContext(profile.uid);
      setScreen("profile_roles");
    } catch (err) {
      setOtpError(
        err instanceof Error ? err.message : "Invalid or expired OTP code."
      );
    } finally {
      setIsLoadingAuth(false);
    }
  };

  const handleResendOtp = async () => {
    setOtpError(null);
    setIsResendingOtp(true);
    try {
      await requestWhatsAppOtp(pendingPhone);
    } catch (err) {
      setOtpError(
        err instanceof Error ? err.message : "Failed to resend WhatsApp code."
      );
    } finally {
      setIsResendingOtp(false);
    }
  };

  const handleSwitchMode = async (mode: ActiveRoleMode) => {
    if (!user || mode === user.activeMode) return;
    setIsSwitchingRole(true);
    try {
      await switchUserRoleMode(user.uid, mode);
      setUser((prev) =>
        prev ? { ...prev, activeMode: mode, updatedAt: new Date().toISOString() } : prev
      );
    } finally {
      setIsSwitchingRole(false);
    }
  };

  const handleUpdateName = async (fullName: string) => {
    if (!user) return;
    setIsSavingName(true);
    try {
      await updateUserProfileName(user.uid, fullName);
      setUser((prev) =>
        prev ? { ...prev, fullName, updatedAt: new Date().toISOString() } : prev
      );
    } finally {
      setIsSavingName(false);
    }
  };

  const handleSubmitVerification = async (
    payload: LandlordVerificationPayload
  ) => {
    if (!user) return;
    setKycError(null);
    setIsSubmittingKyc(true);
    try {
      const record = await submitLandlordVerification(
        payload,
        user.fullName || "Landlord Applicant",
        user.phoneNumber
      );
      setLatestVerification(record);
      if (user.isAdmin) {
        setAdminQueue((prev) => [record, ...prev]);
      }
      setScreen("profile_roles");
    } catch (err) {
      setKycError(
        err instanceof Error
          ? err.message
          : "Document upload failed. Please try again."
      );
    } finally {
      setIsSubmittingKyc(false);
    }
  };

  const handleApprove = async (verificationId: string, targetUserId: string) => {
    setProcessingAdminId(verificationId);
    try {
      await approveLandlordVerification(verificationId, targetUserId);
      setAdminQueue((prev) =>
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
      if (user && targetUserId === user.uid) {
        setUser({ ...user, isLandlord: true });
      }
    } finally {
      setProcessingAdminId(null);
    }
  };

  const handleReject = async (
    verificationId: string,
    targetUserId: string,
    reason: string
  ) => {
    setProcessingAdminId(verificationId);
    try {
      await rejectLandlordVerification(verificationId, targetUserId, reason);
      setAdminQueue((prev) =>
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
      if (user && targetUserId === user.uid) {
        setUser({ ...user, isLandlord: false });
        setLatestVerification((prev) =>
          prev ? { ...prev, status: "rejected", rejectionReason: reason } : prev
        );
      }
    } finally {
      setProcessingAdminId(null);
    }
  };

  // Sprint 2: Upload Single Compressed Property Photo -> Cloudinary
  const handleUploadPropertyPhoto = async (
    photo: PropertyPhotoDraft,
    propertyKey: string,
    index: number
  ): Promise<PropertyMediaItem> => {
    const result = await uploadPropertyPhotoToCloudinary(
      {
        uri: photo.uri,
        fileName: photo.fileName,
        mimeType: photo.mimeType,
      },
      propertyKey,
      index
    );
    return {
      url: result.secureUrl,
      publicId: result.publicId,
      width: photo.width,
      height: photo.height,
    };
  };

  // Sprint 2: Publish New or Update Existing Property Listing
  const handleSubmitPropertyListing = async (
    input: PropertyWizardInput,
    editingPropertyId?: string
  ) => {
    if (!user) return;
    setIsSubmittingListing(true);
    try {
      if (editingPropertyId) {
        await updatePropertyListing(
          editingPropertyId,
          user.uid,
          input,
          user.isAdmin
        );
      } else {
        await createPropertyListing(user.uid, user.isLandlord, input);
      }
      const refreshed = await fetchLandlordProperties(user.uid);
      setProperties(refreshed);
      setEditingListing(null);
      setScreen("my_listings");
    } finally {
      setIsSubmittingListing(false);
    }
  };

  const handleTogglePropertyStatus = async (
    listingId: string,
    nextStatus: Extract<PropertyStatus, "active" | "rented">
  ) => {
    if (!user) return;
    setListingActionError(null);
    setProcessingPropertyId(listingId);
    try {
      await togglePropertyLifecycleStatus(
        listingId,
        user.uid,
        nextStatus,
        user.isAdmin
      );
      setProperties((prev) =>
        prev.map((item) =>
          item.id === listingId
            ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
            : item
        )
      );
    } catch (err) {
      setListingActionError(
        err instanceof Error ? err.message : "Could not update listing status."
      );
    } finally {
      setProcessingPropertyId(null);
    }
  };

  const handleDeletePropertyListing = async (listingId: string) => {
    if (!user) return;
    setListingActionError(null);
    setProcessingPropertyId(listingId);
    try {
      await softDeletePropertyListing(listingId, user.uid, user.isAdmin);
      setProperties((prev) => prev.filter((item) => item.id !== listingId));
    } catch (err) {
      setListingActionError(
        err instanceof Error ? err.message : "Could not remove listing."
      );
    } finally {
      setProcessingPropertyId(null);
    }
  };

  const handleToggleSaveProperty = async (property: PropertyListing) => {
    if (!user) {
      setLoginError("Sign in via WhatsApp OTP to save properties to your wishlist.");
      setScreen("phone_login");
      return;
    }
    setTogglingSavePropertyId(property.id);
    try {
      const alreadySaved = savedProperties.some(
        (s) => s.propertyId === property.id
      );
      if (alreadySaved) {
        await removePropertyFromWishlist(user.uid, property.id);
        setSavedProperties((prev) =>
          prev.filter((s) => s.propertyId !== property.id)
        );
      } else {
        const record = await savePropertyToWishlist(user.uid, property.id);
        setSavedProperties((prev) => [
          record,
          ...prev.filter((s) => s.propertyId !== property.id),
        ]);
      }
    } finally {
      setTogglingSavePropertyId(null);
    }
  };

  const handleUnlockLandlordContact = async (property: PropertyListing) => {
    if (!user) {
      setLoginError("Sign in via WhatsApp OTP to unlock landlord contacts.");
      setScreen("phone_login");
      return;
    }
    setLeadUnlockError(null);
    setUnlockingPropertyId(property.id);
    try {
      const result = await unlockLandlordContact({
        userId: user.uid,
        property,
      });
      setContactUnlocks((prev) => [
        result.unlock,
        ...prev.filter((u) => u.propertyId !== property.id),
      ]);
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
    setLoginError(reason);
    setScreen("phone_login");
  };

  const handleSignOut = async () => {
    await signOutUser();
    setUser(null);
    setLatestVerification(null);
    setProperties([]);
    setBrowseProperties([]);
    setBrowseCursor(null);
    setHasMoreBrowse(false);
    setSavedProperties([]);
    setContactUnlocks([]);
    setLeadUnlockError(null);
    setEditingListing(null);
    setScreen("phone_login");
  };

  const verificationStatus: VerificationStatus = user?.isLandlord
    ? "approved"
    : latestVerification?.status ?? "unverified";

  const quotaSummary = evaluateRollingQuota(
    contactUnlocks,
    Date.now(),
    DAILY_CONTACT_UNLOCK_LIMIT
  );
  const savedPropertyIds = savedProperties.map((s) => s.propertyId);

  if (initializing) {
    return (
      <SafeAreaProvider>
        <View className="flex-1 bg-[#F8FAFC] items-center justify-center">
          <ActivityIndicator size="large" color="#0F5132" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      {screen === "phone_login" && (
        <PhoneLoginScreen
          initialPhone={pendingPhone}
          isLoading={isLoadingAuth}
          errorMessage={loginError}
          onDismissError={() => setLoginError(null)}
          onSubmit={handleRequestOtp}
        />
      )}

      {screen === "whatsapp_otp" && (
        <WhatsAppOtpScreen
          phoneNumber={pendingPhone}
          isLoading={isLoadingAuth}
          isResending={isResendingOtp}
          errorMessage={otpError}
          onVerify={handleVerifyOtp}
          onResend={handleResendOtp}
          onBack={() => {
            setOtpError(null);
            setScreen("phone_login");
          }}
        />
      )}

      {screen === "profile_roles" && user && (
        <ProfileRoleScreen
          user={user}
          activeMode={user.activeMode}
          verificationStatus={verificationStatus}
          rejectionReason={latestVerification?.rejectionReason}
          pendingAdminCount={
            adminQueue.filter((item) => item.status === "pending").length
          }
          listingCount={properties.filter((p) => !p.isDeleted).length}
          activeRentalCount={browseProperties.length}
          savedCount={savedProperties.length}
          remainingQuota={quotaSummary.remainingQuota}
          dailyLimit={quotaSummary.dailyLimit}
          isSwitchingRole={isSwitchingRole}
          isSavingName={isSavingName}
          onSwitchMode={handleSwitchMode}
          onUpdateFullName={handleUpdateName}
          onNavigateBrowseRentals={() => {
            setScreen("tenant_browse");
            void refreshBrowseProperties();
          }}
          onNavigateWishlist={() => {
            setScreen("saved_wishlist");
            if (browseProperties.length === 0) {
              void refreshBrowseProperties();
            }
          }}
          onNavigateVerification={() => setScreen("landlord_verification")}
          onNavigateAdminQueue={async () => {
            const fresh = await fetchVerificationQueue();
            setAdminQueue(fresh);
            setScreen("admin_queue");
          }}
          onNavigateMyListings={async () => {
            const fresh = await fetchLandlordProperties(user.uid);
            setProperties(fresh);
            setScreen("my_listings");
          }}
          onNavigateCreateListing={() => {
            setEditingListing(null);
            setScreen("listing_wizard");
          }}
          onSignOut={handleSignOut}
        />
      )}

      {screen === "tenant_browse" && (
        <TenantBrowseScreen
          listings={browseProperties}
          isLoading={isLoadingBrowse}
          isLoadingMore={isLoadingMoreBrowse}
          hasMoreRemote={hasMoreBrowse}
          errorMessage={browseError}
          isAuthenticated={Boolean(user)}
          savedPropertyIds={savedPropertyIds}
          contactUnlocks={contactUnlocks}
          quotaSummary={quotaSummary}
          togglingSavePropertyId={togglingSavePropertyId}
          unlockingPropertyId={unlockingPropertyId}
          unlockError={leadUnlockError}
          onToggleSave={handleToggleSaveProperty}
          onUnlockContact={handleUnlockLandlordContact}
          onOpenWishlist={() => setScreen("saved_wishlist")}
          onRequireSignIn={handleRequireSignIn}
          onDismissUnlockError={() => setLeadUnlockError(null)}
          onRefresh={refreshBrowseProperties}
          onLoadMoreRemote={loadMoreBrowseProperties}
          onBack={() => setScreen(user ? "profile_roles" : "phone_login")}
        />
      )}

      {screen === "saved_wishlist" && (
        <SavedWishlistScreen
          listings={browseProperties}
          savedRecords={savedProperties}
          isAuthenticated={Boolean(user)}
          contactUnlocks={contactUnlocks}
          quotaSummary={quotaSummary}
          togglingPropertyId={togglingSavePropertyId}
          unlockingPropertyId={unlockingPropertyId}
          unlockError={leadUnlockError}
          onToggleSave={handleToggleSaveProperty}
          onUnlockContact={handleUnlockLandlordContact}
          onRequireSignIn={handleRequireSignIn}
          onDismissUnlockError={() => setLeadUnlockError(null)}
          onExploreRentals={() => {
            setScreen("tenant_browse");
            void refreshBrowseProperties();
          }}
          onBack={() => setScreen(user ? "profile_roles" : "tenant_browse")}
        />
      )}

      {screen === "landlord_verification" && user && (
        <LandlordVerificationScreen
          userId={user.uid}
          isSubmitting={isSubmittingKyc}
          errorMessage={kycError}
          onPickDocument={pickVerificationDocument}
          onSubmit={handleSubmitVerification}
          onBack={() => setScreen("profile_roles")}
        />
      )}

      {screen === "admin_queue" && user?.isAdmin && (
        <AdminVerificationScreen
          verifications={adminQueue}
          processingId={processingAdminId}
          onApprove={handleApprove}
          onReject={handleReject}
          onBack={() => setScreen("profile_roles")}
        />
      )}

      {screen === "my_listings" && user?.isLandlord && (
        <MyListingsScreen
          listings={properties}
          processingPropertyId={processingPropertyId}
          actionError={listingActionError}
          onDismissError={() => setListingActionError(null)}
          onCreateNew={() => {
            setEditingListing(null);
            setScreen("listing_wizard");
          }}
          onEditListing={(listing) => {
            setEditingListing(listing);
            setScreen("listing_wizard");
          }}
          onToggleStatus={handleTogglePropertyStatus}
          onDeleteListing={handleDeletePropertyListing}
          onBack={() => setScreen("profile_roles")}
        />
      )}

      {screen === "listing_wizard" && user?.isLandlord && (
        <ListingWizardScreen
          key={editingListing?.id ?? "new"}
          landlordId={user.uid}
          initialListing={editingListing}
          isSubmitting={isSubmittingListing}
          onPickAndCompressPhotos={pickAndCompressPropertyPhotos}
          onUploadSinglePhoto={handleUploadPropertyPhoto}
          onSubmitListing={handleSubmitPropertyListing}
          onBack={() => {
            setEditingListing(null);
            setScreen("my_listings");
          }}
        />
      )}
    </SafeAreaProvider>
  );
}
