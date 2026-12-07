import React, { useState } from "react";
import {
  BadgeCheck,
  Building2,
  ChevronRight,
  Clock,
  Edit3,
  Home,
  Loader2,
  LogOut,
  Shield,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import type {
  ActiveRoleMode,
  UserProfile,
  VerificationStatus,
} from "../../types/sprint1";

interface ProfileRolePreviewProps {
  user: UserProfile;
  activeMode: ActiveRoleMode;
  verificationStatus: VerificationStatus;
  rejectionReason?: string | null;
  pendingAdminCount?: number;
  isSwitchingRole?: boolean;
  isSavingName?: boolean;
  onSwitchMode: (mode: ActiveRoleMode) => Promise<void> | void;
  onUpdateFullName?: (fullName: string) => Promise<void> | void;
  onNavigateVerification: () => void;
  onNavigateAdminQueue?: () => void;
  onSignOut: () => void;
}

export const ProfileRolePreview: React.FC<ProfileRolePreviewProps> = ({
  user,
  activeMode,
  verificationStatus,
  rejectionReason = null,
  pendingAdminCount = 0,
  isSwitchingRole = false,
  isSavingName = false,
  onSwitchMode,
  onUpdateFullName,
  onNavigateVerification,
  onNavigateAdminQueue,
  onSignOut,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(user.fullName);

  const initials = (user.fullName || "ND")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const handleSaveName = async () => {
    const trimmed = draftName.trim();
    if (!trimmed || !onUpdateFullName) {
      setIsEditingName(false);
      return;
    }
    await onUpdateFullName(trimmed);
    setIsEditingName(false);
  };

  return (
    <div className="flex flex-col min-h-full bg-[#F8FAFC]">
      {/* Header */}
      <div className="px-5 h-14 flex items-center justify-between bg-white border-b border-[#E2E8F0] shrink-0">
        <span className="text-[18px] font-bold text-[#0F172A]">Account &amp; Roles</span>
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#0F5132]">
          <UserCheck className="w-[15px] h-[15px]" />
          <span>WhatsApp Verified</span>
        </div>
      </div>

      <div className="px-5 pt-5 pb-8 flex flex-col gap-4">
        {/* Unified User Identity Card */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#E6F4EC] flex items-center justify-center shrink-0">
              <span className="text-[16px] font-bold text-[#0F5132]">
                {initials || "ND"}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              {isEditingName ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Your full name"
                    className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-[#0F5132] bg-white text-[14px] text-[#0F172A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    disabled={isSavingName}
                    className="h-10 px-3 rounded-lg bg-[#0F5132] text-white text-[13px] font-semibold flex items-center justify-center shrink-0"
                  >
                    {isSavingName ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-[16px] font-bold text-[#0F172A] truncate">
                    {user.fullName || "Nyumba Direct Member"}
                  </span>
                  {onUpdateFullName && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftName(user.fullName);
                        setIsEditingName(true);
                      }}
                      aria-label="Edit full name"
                      className="p-1 text-[#475569] hover:text-[#0F172A]"
                    >
                      <Edit3 className="w-[15px] h-[15px]" />
                    </button>
                  )}
                </div>
              )}

              <p className="text-[13px] text-[#475569] font-mono tabular-nums mt-0.5">
                {user.phoneNumber}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#E2E8F0]">
            <p className="text-[12px] text-[#475569]">
              Active Flags:{" "}
              <span className="font-semibold text-[#0F172A]">
                {[
                  user.isTenant ? "Tenant" : null,
                  user.isLandlord ? "Verified Landlord" : null,
                  user.isAdmin ? "Admin" : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Tenant"}
              </span>
            </p>
          </div>
        </div>

        {/* US-102: Unified Role Switcher */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm">
          <h3 className="text-[15px] font-bold text-[#0F172A] mb-1">
            Active Workspace Mode
          </h3>
          <p className="text-[13px] leading-[19px] text-[#475569] mb-4">
            Switch between searching homes and managing properties with one account.
          </p>

          <div className="grid grid-cols-2 bg-[#F1F5F9] rounded-full p-1">
            <button
              type="button"
              onClick={() => onSwitchMode("tenant")}
              disabled={isSwitchingRole}
              className={`h-11 rounded-full flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all whitespace-nowrap ${
                activeMode === "tenant"
                  ? "bg-[#0F5132] text-white shadow-sm"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <Home className="w-4 h-4" />
              <span>Tenant Mode</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchMode("landlord")}
              disabled={isSwitchingRole}
              className={`h-11 rounded-full flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all whitespace-nowrap ${
                activeMode === "landlord"
                  ? "bg-[#0F5132] text-white shadow-sm"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Landlord Mode</span>
            </button>
          </div>

          {isSwitchingRole && (
            <div className="mt-3 flex items-center justify-center gap-2 text-[12px] text-[#475569]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F5132]" />
              <span>Syncing role preference...</span>
            </div>
          )}
        </div>

        {/* Contextual Mode Content */}
        {activeMode === "tenant" ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-9 h-9 rounded-xl bg-[#E6F4EC] flex items-center justify-center shrink-0">
                <Home className="w-[18px] h-[18px] text-[#0F5132]" />
              </div>
              <h4 className="text-[15px] font-bold text-[#0F172A]">Tenant Mode Active</h4>
            </div>
            <p className="text-[13px] leading-[19px] text-[#475569]">
              Your account is ready to browse verified rentals across Kampala, Wakiso, Mukono, and Entebbe and message landlords directly with zero broker fees.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm">
            {verificationStatus === "unverified" && (
              <>
                <div className="flex items-start gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5 text-[#D97706]" />
                  </div>
                  <div>
                    <h4 className="text-[15px] font-bold text-[#0F172A]">
                      Landlord Verification Required
                    </h4>
                    <p className="text-[13px] leading-[19px] text-[#475569] mt-1">
                      Submit your National ID (NIN) and ownership proof so tenants know you are a genuine landlord.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onNavigateVerification}
                  className="w-full h-[48px] rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Start Landlord Verification</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            {verificationStatus === "pending" && (
              <>
                <div className="flex items-start gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 text-[#D97706]" />
                  </div>
                  <div>
                    <h4 className="text-[15px] font-bold text-[#0F172A]">
                      Verification Under Review
                    </h4>
                    <p className="text-[13px] leading-[19px] text-[#475569] mt-1">
                      Your documents are queued for admin review. You will be notified on WhatsApp once approved.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onNavigateVerification}
                  className="w-full h-[48px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#0F172A] text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>View or Update Submission</span>
                </button>
              </>
            )}

            {verificationStatus === "approved" && (
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E6F4EC] flex items-center justify-center shrink-0">
                  <BadgeCheck className="w-[22px] h-[22px] text-[#0F5132]" />
                </div>
                <div>
                  <h4 className="text-[15px] font-bold text-[#0F5132]">
                    Verified Landlord Approved
                  </h4>
                  <p className="text-[13px] leading-[19px] text-[#475569] mt-1">
                    Your identity and ownership documents are verified. You are cleared to publish rental listings.
                  </p>
                </div>
              </div>
            )}

            {verificationStatus === "rejected" && (
              <>
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] flex items-center justify-center shrink-0">
                    <XCircle className="w-5 h-5 text-[#B91C1C]" />
                  </div>
                  <div>
                    <h4 className="text-[15px] font-bold text-[#B91C1C]">
                      Verification Rejected
                    </h4>
                    <p className="text-[13px] leading-[19px] text-[#475569] mt-1">
                      Please review the feedback below and upload clearer documents.
                    </p>
                  </div>
                </div>
                {rejectionReason && (
                  <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 mb-4 text-[12px] font-semibold text-[#7F1D1D]">
                    Reason: {rejectionReason}
                  </div>
                )}
                <button
                  type="button"
                  onClick={onNavigateVerification}
                  className="w-full h-[48px] rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Resubmit Documents</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        )}

        {/* Admin Review Queue Entry */}
        {user.isAdmin && onNavigateAdminQueue && (
          <button
            type="button"
            onClick={onNavigateAdminQueue}
            className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex items-center justify-between hover:bg-[#F8FAFC] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-[#D97706]" />
              </div>
              <div>
                <div className="text-[14px] font-bold text-[#0F172A]">
                  Admin Verification Queue
                </div>
                <div className="text-[12px] text-[#475569]">
                  {pendingAdminCount} pending landlord review{pendingAdminCount === 1 ? "" : "s"}
                </div>
              </div>
            </div>
            <ChevronRight className="w-[18px] h-[18px] text-[#475569]" />
          </button>
        )}

        {/* Sign Out */}
        <button
          type="button"
          onClick={onSignOut}
          className="mt-1 w-full h-[48px] rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#0F172A] text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-[17px] h-[17px] text-[#475569]" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};
