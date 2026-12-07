import "./global.css";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "./src/config/firebase";
import { pickVerificationDocument } from "./src/hooks/useDocumentPicker";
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
import { PhoneLoginScreen } from "./src/screens/PhoneLoginScreen";
import { WhatsAppOtpScreen } from "./src/screens/WhatsAppOtpScreen";
import { ProfileRoleScreen } from "./src/screens/ProfileRoleScreen";
import { LandlordVerificationScreen } from "./src/screens/LandlordVerificationScreen";
import { AdminVerificationScreen } from "./src/screens/AdminVerificationScreen";
import type {
  ActiveRoleMode,
  LandlordVerificationPayload,
  LandlordVerificationRecord,
  UserProfile,
  VerificationStatus,
} from "./src/types/auth";

type ScreenRoute =
  | "phone_login"
  | "whatsapp_otp"
  | "profile_roles"
  | "landlord_verification"
  | "admin_queue";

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

  const loadUserContext = useCallback(async (uid: string) => {
    const userSnap = await getDoc(doc(db, "users", uid));
    if (!userSnap.exists()) return;

    const profile = { uid, ...(userSnap.data() as Omit<UserProfile, "uid">) };
    setUser(profile);

    const userVer = await fetchUserLatestVerification(uid);
    setLatestVerification(userVer);

    if (profile.isAdmin) {
      const queue = await fetchVerificationQueue();
      setAdminQueue(queue);
    }

    setScreen("profile_roles");
  }, []);

  // Restore session & unified role state across app restarts
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          await loadUserContext(firebaseUser.uid);
        } else {
          setUser(null);
          setLatestVerification(null);
          setScreen("phone_login");
        }
      } catch {
        setScreen("phone_login");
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

  const handleSignOut = async () => {
    await signOutUser();
    setUser(null);
    setLatestVerification(null);
    setScreen("phone_login");
  };

  const verificationStatus: VerificationStatus = user?.isLandlord
    ? "approved"
    : latestVerification?.status ?? "unverified";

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
          isSwitchingRole={isSwitchingRole}
          isSavingName={isSavingName}
          onSwitchMode={handleSwitchMode}
          onUpdateFullName={handleUpdateName}
          onNavigateVerification={() => setScreen("landlord_verification")}
          onNavigateAdminQueue={async () => {
            const fresh = await fetchVerificationQueue();
            setAdminQueue(fresh);
            setScreen("admin_queue");
          }}
          onSignOut={handleSignOut}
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
    </SafeAreaProvider>
  );
}
