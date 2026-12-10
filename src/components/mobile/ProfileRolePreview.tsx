import React, { useState } from "react";
import {
  BadgeCheck,
  Bookmark,
  Building2,
  ChevronRight,
  Clock,
  Edit3,
  Home,
  ListChecks,
  Loader2,
  LogOut,
  Plus,
  Search,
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
  listingCount?: number;
  activeRentalCount?: number;
  savedCount?: number;
  remainingQuota?: number;
  dailyLimit?: number;
  isSwitchingRole?: boolean;
  isSavingName?: boolean;
  onSwitchMode: (mode: ActiveRoleMode) => Promise<void> | void;
  onUpdateFullName?: (fullName: string) => Promise<void> | void;
  onNavigateBrowseRentals?: () => void;
  onNavigateWishlist?: () => void;
  onNavigateVerification: () => void;
  onNavigateAdminQueue?: () => void;
  onNavigateMyListings?: () => void;
  onNavigateCreateListing?: () => void;
  onSignOut: () => void;
}

export const ProfileRolePreview: React.FC<ProfileRolePreviewProps> = ({
  user,
  activeMode,
  verificationStatus,
  rejectionReason = null,
  pendingAdminCount = 0,
  listingCount = 0,
  activeRentalCount = 0,
  savedCount = 0,
  remainingQuota = 5,
  dailyLimit = 5,
  isSwitchingRole = false,
  isSavingName = false,
  onSwitchMode,
  onUpdateFullName,
  onNavigateBrowseRentals,
  onNavigateWishlist,
  onNavigateVerification,
  onNavigateAdminQueue,
  onNavigateMyListings,
  onNavigateCreateListing,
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
    <div className="flex flex-col min-h-full bg-[#F7F6F2]">
      {/* Header */}
      <div className="px-5 h-14 flex items-center justify-between bg-white border-b border-[#E6E4DD] shrink-0">
        <span className="text-[17px] font-bold text-[#0F172A] tracking-tight">
          Account &amp; Roles
        </span>
        <div
          className={`flex items-center gap-1.5 text-[12px] font-semibold ${
            user.isPhoneVerified ? "text-[#0F5132]" : "text-[#D97706]"
          }`}
        >
          <UserCheck className="w-[15px] h-[15px]" />
          <span>
            {user.isPhoneVerified ? "WhatsApp Verified" : "Sign In Required"}
          </span>
        </div>
      </div>

      <div className="px-5 pt-5 pb-8 flex flex-col gap-4">
        {/* Unified User Identity Card */}
        <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#0F5132] flex items-center justify-center shrink-0">
              <span className="text-[16px] font-bold text-white tracking-tight">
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
                    className="h-10 px-3 rounded-lg bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold flex items-center justify-center shrink-0"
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

              <p className="text-[12.5px] text-[#475569] font-mono tabular-nums mt-0.5">
                {user.phoneNumber}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#E6E4DD] flex items-center justify-between text-[12px] text-[#475569]">
            <span>Roles</span>
            <span className="font-semibold text-[#0F172A]">
              {[
                user.isTenant ? "Tenant" : null,
                user.isLandlord ? "Verified Landlord" : null,
                user.isAdmin ? "Admin" : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Tenant"}
            </span>
          </div>
        </div>

        {/* US-102: Unified Role Switcher */}
        <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
          <h3 className="text-[15px] font-bold text-[#0F172A] mb-1">
            Workspace Mode
          </h3>
          <p className="text-[13px] leading-[19px] text-[#475569] mb-4">
            Switch between searching homes and managing your rental listings.
          </p>

          <div className="grid grid-cols-2 bg-[#F1EFEA] rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => onSwitchMode("tenant")}
              disabled={isSwitchingRole}
              className={`h-11 rounded-lg flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all whitespace-nowrap ${
                activeMode === "tenant"
                  ? "bg-[#0F5132] text-white"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <Home className="w-4 h-4" />
              <span>Tenant</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchMode("landlord")}
              disabled={isSwitchingRole}
              className={`h-11 rounded-lg flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all whitespace-nowrap ${
                activeMode === "landlord"
                  ? "bg-[#0F5132] text-white"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Landlord</span>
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
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5 flex flex-col gap-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E6F4EC] flex items-center justify-center shrink-0">
                <Home className="w-[18px] h-[18px] text-[#0F5132]" />
              </div>
              <div>
                <h4 className="text-[15px] font-bold text-[#0F172A]">
                  Tenant Mode Active
                </h4>
                <p className="text-[12px] text-[#0F5132] font-semibold tabular-nums">
                  {activeRentalCount} active{" "}
                  {activeRentalCount === 1 ? "property" : "properties"} available
                </p>
              </div>
            </div>
            <p className="text-[13px] leading-[19px] text-[#475569]">
              Search active rentals by parish or zone, save favorites to your Wishlist, and unlock verified landlord contacts ({remainingQuota}/{dailyLimit} daily unlocks left).
            </p>
            <div className="flex flex-col gap-2.5">
              {onNavigateBrowseRentals && (
                <button
                  type="button"
                  onClick={onNavigateBrowseRentals}
                  className="w-full h-[48px] rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Search className="w-4 h-4" />
                  <span>Discover Rental Homes</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
              {onNavigateWishlist && (
                <button
                  type="button"
                  onClick={onNavigateWishlist}
                  className="w-full h-[48px] rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#F1EFEA] text-[#0F172A] text-[14px] font-semibold flex items-center justify-between px-4 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-[#0F5132]" />
                    <span>Saved Wishlist</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-mono text-[13px] text-[#0F5132] tabular-nums">
                    <span>{savedCount}</span>
                    <ChevronRight className="w-4 h-4 text-[#475569]" />
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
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
                  className="w-full h-[48px] rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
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
                  className="w-full h-[48px] rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#F1EFEA] text-[#0F172A] text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>View or Update Submission</span>
                </button>
              </>
            )}

            {verificationStatus === "approved" && (
              <div className="flex flex-col gap-4">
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

                {(onNavigateCreateListing || onNavigateMyListings) && (
                  <div className="flex flex-col gap-2.5 pt-3.5 border-t border-[#E6E4DD]">
                    {onNavigateCreateListing && (
                      <button
                        type="button"
                        onClick={onNavigateCreateListing}
                        className="w-full h-[48px] rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <Plus className="w-[18px] h-[18px]" />
                        <span>Add New Property</span>
                      </button>
                    )}
                    {onNavigateMyListings && (
                      <button
                        type="button"
                        onClick={onNavigateMyListings}
                        className="w-full h-[48px] rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#F1EFEA] text-[#0F172A] text-[14px] font-semibold flex items-center justify-between px-4 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <ListChecks className="w-4 h-4 text-[#0F5132]" />
                          <span>My Listings</span>
                        </span>
                        <span className="flex items-center gap-1.5 font-mono text-[13px] text-[#0F5132] tabular-nums">
                          <span>{listingCount}</span>
                          <ChevronRight className="w-4 h-4 text-[#475569]" />
                        </span>
                      </button>
                    )}
                  </div>
                )}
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
                  className="w-full h-[48px] rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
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
            className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex items-center justify-between hover:bg-[#F1EFEA]/60 transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-[#D97706]" />
              </div>
              <div>
                <div className="text-[14px] font-bold text-[#0F172A]">
                  Admin Verification Queue
                </div>
                <div className="text-[12px] text-[#475569] tabular-nums">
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
          className="mt-1 w-full h-[48px] rounded-xl border border-[#E6E4DD] bg-white hover:bg-[#F1EFEA] text-[#0F172A] text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-[17px] h-[17px] text-[#475569]" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};
