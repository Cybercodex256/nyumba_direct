import React, { useEffect, useState } from "react";
import {
  Check,
  Cloud,
  Copy,
  Database,
  FileCode2,
  MessageSquare,
  RotateCcw,
  Shield,
  Smartphone,
  WifiOff,
} from "lucide-react";
import { PhoneLoginPreview } from "./components/mobile/PhoneLoginPreview";
import { WhatsAppOtpPreview } from "./components/mobile/WhatsAppOtpPreview";
import { ProfileRolePreview } from "./components/mobile/ProfileRolePreview";
import { LandlordVerificationPreview } from "./components/mobile/LandlordVerificationPreview";
import { AdminVerificationPreview } from "./components/mobile/AdminVerificationPreview";
import {
  CodeInspectorPanel,
  EXPO_FILES,
  type ExpoFileId,
} from "./components/CodeInspectorPanel";
import { firebaseConfig } from "./config/firebase";
import {
  OTP_WORKER_BASE_URL,
  approveLiveVerification,
  fetchLiveVerifications,
  isCloudinaryConfigured,
  isFirebaseConfigured,
  isOtpWorkerConfigured,
  rejectLiveVerification,
  requestLiveWhatsAppOtp,
  signOutLiveUser,
  submitLiveVerification,
  updateLiveFullName,
  updateLiveRoleMode,
  verifyLiveWhatsAppOtp,
} from "./services/nyumbaServices";
import type {
  ActiveRoleMode,
  LandlordVerificationPayload,
  LandlordVerificationRecord,
  QaFaultMode,
  Sprint1ScreenId,
  UserProfile,
  VerificationStatus,
} from "./types/sprint1";

const STORAGE_KEY = "nyumba_direct_sprint1_state_v2";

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

const DEFAULT_USER: UserProfile = {
  uid: "usr_edwin_256",
  phoneNumber: "+256770123456",
  fullName: "Kamugisha Edwin",
  isTenant: true,
  isLandlord: false,
  isAdmin: true,
  isPhoneVerified: true,
  activeMode: "tenant",
  createdAt: "2026-12-07T08:00:00Z",
  updatedAt: "2026-12-07T08:00:00Z",
};

const SCREEN_TO_FILE: Record<Sprint1ScreenId, ExpoFileId> = {
  phone_login: "PhoneLoginScreen.tsx",
  whatsapp_otp: "WhatsAppOtpScreen.tsx",
  profile_roles: "ProfileRoleScreen.tsx",
  landlord_verification: "LandlordVerificationScreen.tsx",
  admin_queue: "AdminVerificationScreen.tsx",
};

export default function App() {
  const [activeScreen, setActiveScreen] = useState<Sprint1ScreenId>("phone_login");
  const [rightTab, setRightTab] = useState<"code" | "state" | "architecture">("code");
  const [selectedFileId, setSelectedFileId] = useState<ExpoFileId>("PhoneLoginScreen.tsx");
  const [backendMode, setBackendMode] = useState<"sandbox" | "live">("sandbox");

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

  const [user, setUser] = useState<UserProfile>(() => {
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

  const [verifications, setVerifications] = useState<LandlordVerificationRecord[]>(() => {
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

  const [isSwitchingRole, setIsSwitchingRole] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);
  const [isSubmittingKyc, setIsSubmittingKyc] = useState(false);
  const [kycError, setKycError] = useState<string | null>(null);
  const [processingAdminId, setProcessingAdminId] = useState<string | null>(null);
  const [headerCopied, setHeaderCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ user, verifications }));
    } catch {
      // ignore
    }
  }, [user, verifications]);

  const userVerification = verifications.find((v) => v.userId === user.uid) ?? null;
  const userVerificationStatus: VerificationStatus = user.isLandlord
    ? "approved"
    : userVerification?.status ?? "unverified";

  const navigateScreen = (screen: Sprint1ScreenId) => {
    setActiveScreen(screen);
    setSelectedFileId(SCREEN_TO_FILE[screen]);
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
      try {
        const profile = await verifyLiveWhatsAppOtp(pendingPhone, otpCode);
        setUser(profile);
        setIsVerifyingOtp(false);
        navigateScreen("profile_roles");
      } catch (err) {
        setIsVerifyingOtp(false);
        setOtpError(
          err instanceof Error ? err.message : "Failed to verify OTP."
        );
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
      setOtpError("This code has expired. Tap Resend WhatsApp code to get a new one.");
      return;
    }

    if (otpAttemptsLeft <= 1 && otpCode !== generatedOtp) {
      setIsVerifyingOtp(false);
      setOtpAttemptsLeft(0);
      setOtpError("Maximum verification attempts exceeded. Please request a new code.");
      return;
    }

    if (otpCode !== generatedOtp) {
      setIsVerifyingOtp(false);
      setOtpAttemptsLeft((prev) => Math.max(0, prev - 1));
      setOtpError("Incorrect 6-digit WhatsApp code. Check your messages and try again.");
      return;
    }

    setUser((prev) => ({
      ...prev,
      phoneNumber: pendingPhone,
      isPhoneVerified: true,
      updatedAt: new Date().toISOString(),
    }));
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

    if (backendMode === "live") {
      try {
        await updateLiveRoleMode(user.uid, mode);
      } catch {
        // fallback state update if offline
      }
    } else {
      await new Promise((r) => setTimeout(r, 250));
    }

    setUser((prev) => ({
      ...prev,
      activeMode: mode,
      updatedAt: new Date().toISOString(),
    }));
    setIsSwitchingRole(false);
  };

  const handleUpdateName = async (fullName: string) => {
    setIsSavingName(true);
    if (backendMode === "live") {
      try {
        await updateLiveFullName(user.uid, fullName);
      } catch {
        // ignore
      }
    } else {
      await new Promise((r) => setTimeout(r, 250));
    }
    setUser((prev) => ({
      ...prev,
      fullName,
      updatedAt: new Date().toISOString(),
    }));
    setIsSavingName(false);
  };

  // US-103: Landlord Verification Submission (Cloudinary + Firestore)
  const handleSubmitVerification = async (payload: LandlordVerificationPayload) => {
    setKycError(null);
    setIsSubmittingKyc(true);

    if (backendMode === "live") {
      try {
        const record = await submitLiveVerification(
          payload,
          user.fullName,
          user.phoneNumber
        );
        setVerifications((prev) => [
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
      setKycError("Upload failed while offline. Your selected files are preserved—try again.");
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

    setVerifications((prev) => [
      newRecord,
      ...prev.filter((item) => item.userId !== payload.userId),
    ]);
    setIsSubmittingKyc(false);
    navigateScreen("profile_roles");
  };

  // US-103: Admin Review Approve / Reject
  const handleApproveVerification = async (verificationId: string, userId: string) => {
    setProcessingAdminId(verificationId);

    if (backendMode === "live") {
      try {
        await approveLiveVerification(verificationId, userId);
        const refreshed = await fetchLiveVerifications();
        setVerifications(refreshed);
      } catch {
        // fallback to local update
      }
    } else {
      await new Promise((r) => setTimeout(r, 450));
    }

    setVerifications((prev) =>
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

    if (userId === user.uid) {
      setUser((prev) => ({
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
    setProcessingAdminId(verificationId);

    if (backendMode === "live") {
      try {
        await rejectLiveVerification(verificationId, userId, reason);
      } catch {
        // fallback
      }
    } else {
      await new Promise((r) => setTimeout(r, 450));
    }

    setVerifications((prev) =>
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

    if (userId === user.uid) {
      setUser((prev) => ({
        ...prev,
        isLandlord: false,
        updatedAt: new Date().toISOString(),
      }));
    }

    setProcessingAdminId(null);
  };

  const handleSignOut = async () => {
    if (backendMode === "live") {
      await signOutLiveUser().catch(() => {});
    }
    navigateScreen("phone_login");
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setUser(DEFAULT_USER);
    setVerifications(INITIAL_VERIFICATIONS);
    setFaultMode("none");
    setLoginError(null);
    setOtpError(null);
    setKycError(null);
    setOtpToastVisible(false);
    navigateScreen("phone_login");
  };

  const handleHeaderCopy = async () => {
    const activeFile = EXPO_FILES.find((f) => f.id === selectedFileId) ?? EXPO_FILES[0];
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setHeaderCopied(true);
      window.setTimeout(() => setHeaderCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const pendingAdminCount = verifications.filter((v) => v.status === "pending").length;
  const cloudinaryReady = isCloudinaryConfigured();
  const firebaseReady = isFirebaseConfigured();
  const otpWorkerReady = isOtpWorkerConfigured();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-6 h-16 flex items-center justify-between gap-8">
        <span className="text-[18px] font-bold tracking-tight text-[#0F5132] whitespace-nowrap shrink-0">
          Nyumba Direct
        </span>

        <nav className="hidden md:flex items-center gap-6 text-[14px] font-medium text-[#475569]">
          <button
            type="button"
            onClick={() => setRightTab("code")}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              rightTab === "code"
                ? "text-[#0F172A] font-semibold underline underline-offset-4"
                : "hover:text-[#0F172A]"
            }`}
          >
            Expo NativeWind Code
          </button>
          <button
            type="button"
            onClick={() => setRightTab("state")}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              rightTab === "state"
                ? "text-[#0F172A] font-semibold underline underline-offset-4"
                : "hover:text-[#0F172A]"
            }`}
          >
            Firestore State
          </button>
          <button
            type="button"
            onClick={() => setRightTab("architecture")}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              rightTab === "architecture"
                ? "text-[#0F172A] font-semibold underline underline-offset-4"
                : "hover:text-[#0F172A]"
            }`}
          >
            Sprint 1 Stack
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleHeaderCopy}
            className="h-10 px-4 rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] text-white text-[13px] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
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
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-8 items-start">
        {/* Left Column: Interactive 390px Mobile Prototype + QA Controls */}
        <section className="flex flex-col items-center">
          {/* Screen Switcher Bar */}
          <div className="w-full max-w-[390px] mb-3">
            <div className="flex items-center justify-between text-[12px] text-[#475569] mb-2">
              <span className="font-semibold text-[#0F172A]">
                Sprint 1 Mobile Prototype
              </span>
              <span>390px · Firebase + Cloudinary</span>
            </div>
            <div className="grid grid-cols-5 gap-1 bg-white border border-[#E2E8F0] rounded-xl p-1">
              {(
                [
                  { id: "phone_login", label: "Login" },
                  { id: "whatsapp_otp", label: "OTP" },
                  { id: "profile_roles", label: "Roles" },
                  { id: "landlord_verification", label: "Verify" },
                  { id: "admin_queue", label: "Admin" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateScreen(tab.id)}
                  className={`h-8 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap ${
                    activeScreen === tab.id
                      ? "bg-[#0F5132] text-white"
                      : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* 390px Mobile Frame */}
          <div className="relative w-full max-w-[390px] h-[760px] bg-[#F8FAFC] rounded-[34px] border-[6px] border-[#0F172A] shadow-xl overflow-hidden flex flex-col">
            <div className="h-7 bg-white border-b border-[#E2E8F0]/60 px-5 flex items-center justify-between text-[11px] font-mono font-semibold text-[#0F172A] shrink-0">
              <span>09:41</span>
              <span className="text-[#475569]">MTN UG · 4G</span>
            </div>

            {otpToastVisible && activeScreen === "whatsapp_otp" && (
              <div className="mx-3 mt-2 bg-[#0F172A] text-white rounded-2xl p-3 flex items-center justify-between gap-2 shadow-md shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0F5132] flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-300">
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
                  className="text-[11px] text-slate-300 hover:text-white px-2 py-1"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto thin-scroll">
              {activeScreen === "phone_login" && (
                <PhoneLoginPreview
                  initialPhone={pendingPhone}
                  isLoading={isSendingOtp}
                  errorMessage={loginError}
                  onDismissError={() => setLoginError(null)}
                  onSubmit={handleRequestOtp}
                />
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
                  isSwitchingRole={isSwitchingRole}
                  isSavingName={isSavingName}
                  onSwitchMode={handleSwitchMode}
                  onUpdateFullName={handleUpdateName}
                  onNavigateVerification={() => navigateScreen("landlord_verification")}
                  onNavigateAdminQueue={() => navigateScreen("admin_queue")}
                  onSignOut={handleSignOut}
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

              {activeScreen === "admin_queue" && (
                <AdminVerificationPreview
                  verifications={verifications}
                  processingId={processingAdminId}
                  onApprove={handleApproveVerification}
                  onReject={handleRejectVerification}
                  onBack={() => navigateScreen("profile_roles")}
                />
              )}
            </div>
          </div>

          {/* Backend Mode & Shift-Left QA Controls */}
          <div className="w-full max-w-[390px] mt-4 bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col gap-3">
            {/* Sandbox vs Live Backend Toggle */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#0F5132]" />
                <span className="text-[12px] font-bold text-[#0F172A]">
                  API Mode
                </span>
              </div>
              <div className="flex items-center bg-[#F1F5F9] rounded-full p-0.5">
                <button
                  type="button"
                  onClick={() => setBackendMode("sandbox")}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                    backendMode === "sandbox"
                      ? "bg-white text-[#0F172A] shadow-sm"
                      : "text-[#475569]"
                  }`}
                >
                  Sandbox
                </button>
                <button
                  type="button"
                  onClick={() => setBackendMode("live")}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                    backendMode === "live"
                      ? "bg-[#0F5132] text-white"
                      : "text-[#475569]"
                  }`}
                >
                  Live Render + Firebase
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[13px] font-bold text-[#0F172A]">
                Sprint 1 QA Fault Simulator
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
                  { id: "offline", label: "Offline / Neonize Down" },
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
                      : "bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]"
                  }`}
                >
                  {mode.id === "offline" && <WifiOff className="w-3.5 h-3.5" />}
                  <span className="truncate">{mode.label}</span>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
              <span className="text-[12px] text-[#475569]">
                Admin Role Flag (<span className="font-mono">isAdmin</span>)
              </span>
              <button
                type="button"
                onClick={() =>
                  setUser((prev) => ({ ...prev, isAdmin: !prev.isAdmin }))
                }
                className={`h-8 px-3 rounded-full text-[12px] font-semibold transition-colors ${
                  user.isAdmin
                    ? "bg-[#FEF3C7] text-[#6E3900] border border-[#F59E0B]/40"
                    : "bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]"
                }`}
              >
                {user.isAdmin ? "Enabled" : "Disabled"}
              </button>
            </div>
          </div>
        </section>

        {/* Right Column: Expo Code Inspector, Live Firestore State & Sprint 1 Stack */}
        <section className="min-w-0 flex flex-col gap-4">
          {/* Mobile Tab Switcher */}
          <div className="flex md:hidden items-center gap-1 bg-white border border-[#E2E8F0] rounded-xl p-1">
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
              Sprint 1 Stack
            </button>
          </div>

          {rightTab === "code" && (
            <>
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-[20px] font-bold text-[#0F172A] tracking-tight">
                    React Native + Expo NativeWind Components
                  </h1>
                  <p className="text-[13px] text-[#475569] mt-1">
                    Environment-configured Firebase, Render OTP Worker, and Cloudinary uploads.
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
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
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

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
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
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col gap-5">
              <div>
                <h2 className="text-[20px] font-bold text-[#0F172A] mb-1">
                  Wired Backend Endpoints &amp; Environment Variables
                </h2>
                <p className="text-[14px] text-[#475569]">
                  Firebase, Render Neonize OTP Worker, and Cloudinary are configured exclusively via environment variables with zero hardcoded secrets.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC]">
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

                <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC]">
                  <h3 className="text-[14px] font-bold text-[#0F172A] mb-1.5">
                    02. Firebase Auth &amp; Firestore
                  </h3>
                  <p className="text-[12px] font-mono text-[#0F5132] mb-1.5">
                    {firebaseReady
                      ? `Project: ${firebaseConfig.projectId}`
                      : "Not configured (set VITE_FIREBASE_*)"}
                  </p>
                  <p className="text-[13px] leading-[20px] text-[#475569]">
                    Persists unified <span className="font-mono text-[#0F172A]">users</span> role flags (<span className="font-mono text-[#0F172A]">isTenant</span>, <span className="font-mono text-[#0F172A]">isLandlord</span>, <span className="font-mono text-[#0F172A]">isAdmin</span>) and <span className="font-mono text-[#0F172A]">landlordVerifications</span> records.
                  </p>
                </div>

                <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC]">
                  <h3 className="text-[14px] font-bold text-[#0F172A] mb-1.5">
                    03. Cloudinary KYC Uploads
                  </h3>
                  <p className="text-[12px] font-mono text-[#0F5132] mb-1.5">
                    Status: {cloudinaryReady ? "Env Configured" : "Set VITE_CLOUDINARY_* in .env"}
                  </p>
                  <p className="text-[13px] leading-[20px] text-[#475569]">
                    Uploads ID front/back and ownership proof directly to <span className="font-mono text-[#0F172A]">nyumba-direct/verifications/{"{userId}"}</span> and saves <span className="font-mono text-[#0F172A]">secure_url</span> in Firestore.
                  </p>
                </div>

                <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC]">
                  <h3 className="text-[14px] font-bold text-[#0F172A] mb-1.5">
                    04. Expo Required Packages
                  </h3>
                  <pre className="bg-[#0F172A] text-[#F8FAFC] rounded-lg p-3 text-[11px] font-mono overflow-x-auto">
                    npx expo install firebase lucide-react-native react-native-svg react-native-safe-area-context nativewind tailwindcss expo-image-picker
                  </pre>
                </div>
              </div>

              <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC]">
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
