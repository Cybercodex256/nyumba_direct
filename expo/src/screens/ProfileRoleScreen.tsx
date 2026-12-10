import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BadgeCheck,
  Bookmark,
  Building2,
  ChevronRight,
  Clock,
  Edit3,
  Home,
  ListChecks,
  LogOut,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react-native";
import type {
  ActiveRoleMode,
  UserProfile,
  VerificationStatus,
} from "../types/auth";

export interface ProfileRoleScreenProps {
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

export const ProfileRoleScreen: React.FC<ProfileRoleScreenProps> = ({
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
    <SafeAreaView className="flex-1 bg-[#F7F6F2]">
      {/* Header */}
      <View className="px-5 h-14 flex-row items-center justify-between bg-white border-b border-[#E6E4DD]">
        <Text className="text-[18px] font-bold text-[#0F172A]">
          Account &amp; Roles
        </Text>
        <View className="flex-row items-center gap-1.5">
          <UserCheck size={15} color="#0F5132" />
          <Text className="text-[12px] font-semibold text-[#0F5132]">
            WhatsApp Verified
          </Text>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-5 pb-10 gap-4"
      >
        {/* Unified User Identity Card */}
        <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
          <View className="flex-row items-center gap-3.5">
            <View className="w-13 h-13 rounded-xl bg-[#0F5132] items-center justify-center">
              <Text className="text-[17px] font-bold text-white">
                {initials || "ND"}
              </Text>
            </View>

            <View className="flex-1">
              {isEditingName ? (
                <View className="flex-row items-center gap-2">
                  <TextInput
                    value={draftName}
                    onChangeText={setDraftName}
                    placeholder="Your full name"
                    className="flex-1 h-10 px-3 rounded-lg border border-[#0F5132] bg-white text-[15px] text-[#0F172A]"
                  />
                  <Pressable
                    onPress={handleSaveName}
                    disabled={isSavingName}
                    className="h-10 px-3 rounded-lg bg-[#0F5132] items-center justify-center"
                  >
                    {isSavingName ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text className="text-[13px] font-semibold text-white">
                        Save
                      </Text>
                    )}
                  </Pressable>
                </View>
              ) : (
                <View className="flex-row items-center gap-2">
                  <Text className="text-[17px] font-bold text-[#0F172A]">
                    {user.fullName || "Nyumba Direct Member"}
                  </Text>
                  {onUpdateFullName && (
                    <Pressable
                      onPress={() => {
                        setDraftName(user.fullName);
                        setIsEditingName(true);
                      }}
                      hitSlop={10}
                      accessibilityLabel="Edit full name"
                    >
                      <Edit3 size={15} color="#475569" />
                    </Pressable>
                  )}
                </View>
              )}

              <Text className="text-[13px] text-[#475569] font-mono tabular-nums mt-0.5">
                {user.phoneNumber}
              </Text>
            </View>
          </View>

          {/* Single-identity Role Metadata */}
          <View className="mt-4 pt-3.5 border-t border-[#E6E4DD] flex-row items-center justify-between">
            <Text className="text-[12px] text-[#475569]">
              Active Flags:{" "}
              <Text className="font-semibold text-[#0F172A]">
                {[
                  user.isTenant ? "Tenant" : null,
                  user.isLandlord ? "Verified Landlord" : null,
                  user.isAdmin ? "Admin" : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Tenant"}
              </Text>
            </Text>
          </View>
        </View>

        {/* US-102: Unified Role Switcher */}
        <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
          <Text className="text-[15px] font-bold text-[#0F172A] mb-1">
            Active Workspace Mode
          </Text>
          <Text className="text-[13px] leading-[19px] text-[#475569] mb-4">
            Switch between searching homes and managing properties with one account.
          </Text>

          {/* Segmented Control */}
          <View className="flex-row bg-[#EAE7DF] rounded-xl p-1 gap-1">
            <Pressable
              onPress={() => onSwitchMode("tenant")}
              disabled={isSwitchingRole}
              accessibilityRole="button"
              accessibilityState={{ selected: activeMode === "tenant" }}
              className={`flex-1 h-11 rounded-lg flex-row items-center justify-center gap-2 ${
                activeMode === "tenant" ? "bg-[#0F5132]" : "bg-transparent"
              }`}
            >
              <Home
                size={16}
                color={activeMode === "tenant" ? "#FFFFFF" : "#475569"}
              />
              <Text
                className={`text-[13px] font-semibold ${
                  activeMode === "tenant" ? "text-white" : "text-[#475569]"
                }`}
              >
                Tenant Mode
              </Text>
            </Pressable>

            <Pressable
              onPress={() => onSwitchMode("landlord")}
              disabled={isSwitchingRole}
              accessibilityRole="button"
              accessibilityState={{ selected: activeMode === "landlord" }}
              className={`flex-1 h-11 rounded-lg flex-row items-center justify-center gap-2 ${
                activeMode === "landlord" ? "bg-[#0F5132]" : "bg-transparent"
              }`}
            >
              <Building2
                size={16}
                color={activeMode === "landlord" ? "#FFFFFF" : "#475569"}
              />
              <Text
                className={`text-[13px] font-semibold ${
                  activeMode === "landlord" ? "text-white" : "text-[#475569]"
                }`}
              >
                Landlord Mode
              </Text>
            </Pressable>
          </View>

          {isSwitchingRole && (
            <View className="mt-3 flex-row items-center justify-center gap-2">
              <ActivityIndicator size="small" color="#0F5132" />
              <Text className="text-[12px] text-[#475569]">
                Syncing role preference...
              </Text>
            </View>
          )}
        </View>

        {/* Contextual Role Panel */}
        {activeMode === "tenant" ? (
          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5 gap-3.5">
            <View className="flex-row items-center gap-2.5">
              <View className="w-9 h-9 rounded-xl bg-[#E6F4EC] items-center justify-center">
                <Home size={18} color="#0F5132" />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-bold text-[#0F172A]">
                  Tenant Mode Active
                </Text>
                <Text className="text-[12px] font-semibold text-[#0F5132] tabular-nums">
                  {activeRentalCount} active{" "}
                  {activeRentalCount === 1 ? "property" : "properties"} available
                </Text>
              </View>
            </View>
            <Text className="text-[13px] leading-[19px] text-[#475569]">
              Search active rentals by parish or zone, save favorites to your Wishlist, and unlock verified landlord contacts ({remainingQuota}/{dailyLimit} daily unlocks left).
            </Text>
            <View className="gap-2.5">
              {onNavigateBrowseRentals && (
                <Pressable
                  onPress={onNavigateBrowseRentals}
                  accessibilityRole="button"
                  className="h-[48px] rounded-xl bg-[#0F5132] active:bg-[#093622] flex-row items-center justify-center gap-2 px-4"
                >
                  <Search size={17} color="#FFFFFF" />
                  <Text className="text-[14px] font-semibold text-white">
                    Discover Rental Homes
                  </Text>
                  <ChevronRight size={17} color="#FFFFFF" />
                </Pressable>
              )}
              {onNavigateWishlist && (
                <Pressable
                  onPress={onNavigateWishlist}
                  accessibilityRole="button"
                  className="h-[48px] rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] active:bg-[#F1EFEA] flex-row items-center justify-between px-4"
                >
                  <View className="flex-row items-center gap-2.5">
                    <Bookmark size={17} color="#0F5132" />
                    <Text className="text-[14px] font-semibold text-[#0F172A]">
                      Saved Wishlist
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    <Text className="text-[13px] font-mono font-semibold text-[#0F5132] tabular-nums">
                      {savedCount}
                    </Text>
                    <ChevronRight size={16} color="#475569" />
                  </View>
                </Pressable>
              )}
            </View>
          </View>
        ) : (
          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
            {verificationStatus === "unverified" && (
              <>
                <View className="flex-row items-start gap-3 mb-4">
                  <View className="w-10 h-10 rounded-xl bg-[#FEF3C7] items-center justify-center">
                    <ShieldAlert size={20} color="#D97706" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[15px] font-bold text-[#0F172A]">
                      Landlord Verification Required
                    </Text>
                    <Text className="text-[13px] leading-[19px] text-[#475569] mt-1">
                      Submit your National ID (NIN) and ownership proof so tenants know you are a genuine landlord.
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={onNavigateVerification}
                  accessibilityRole="button"
                  className="h-[48px] rounded-xl bg-[#0F5132] active:bg-[#093622] flex-row items-center justify-center gap-2 px-4"
                >
                  <Text className="text-[14px] font-semibold text-white">
                    Start Landlord Verification
                  </Text>
                  <ChevronRight size={17} color="#FFFFFF" />
                </Pressable>
              </>
            )}

            {verificationStatus === "pending" && (
              <>
                <View className="flex-row items-start gap-3 mb-4">
                  <View className="w-10 h-10 rounded-xl bg-[#FEF3C7] items-center justify-center">
                    <Clock size={20} color="#D97706" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[15px] font-bold text-[#0F172A]">
                      Verification Under Review
                    </Text>
                    <Text className="text-[13px] leading-[19px] text-[#475569] mt-1">
                      Your documents are queued for admin review. You will be notified on WhatsApp once approved.
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={onNavigateVerification}
                  accessibilityRole="button"
                  className="h-[48px] rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] active:bg-[#F1EFEA] flex-row items-center justify-center gap-2 px-4"
                >
                  <Text className="text-[14px] font-semibold text-[#0F172A]">
                    View or Update Submission
                  </Text>
                </Pressable>
              </>
            )}

            {verificationStatus === "approved" && (
              <View className="gap-4">
                <View className="flex-row items-start gap-3">
                  <View className="w-10 h-10 rounded-xl bg-[#E6F4EC] items-center justify-center">
                    <BadgeCheck size={22} color="#0F5132" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[15px] font-bold text-[#0F5132]">
                      Verified Landlord Approved
                    </Text>
                    <Text className="text-[13px] leading-[19px] text-[#475569] mt-1">
                      Your identity and ownership documents are verified. You are cleared to publish rental listings.
                    </Text>
                  </View>
                </View>

                {(onNavigateCreateListing || onNavigateMyListings) && (
                  <View className="gap-2.5 pt-3 border-t border-[#E6E4DD]">
                    {onNavigateCreateListing && (
                      <Pressable
                        onPress={onNavigateCreateListing}
                        accessibilityRole="button"
                        className="h-[48px] rounded-xl bg-[#0F5132] active:bg-[#093622] flex-row items-center justify-center gap-2 px-4"
                      >
                        <Plus size={18} color="#FFFFFF" />
                        <Text className="text-[14px] font-semibold text-white">
                          Add New Property
                        </Text>
                      </Pressable>
                    )}

                    {onNavigateMyListings && (
                      <Pressable
                        onPress={onNavigateMyListings}
                        accessibilityRole="button"
                        className="h-[48px] rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] active:bg-[#F1EFEA] flex-row items-center justify-between px-4"
                      >
                        <View className="flex-row items-center gap-2.5">
                          <ListChecks size={17} color="#0F5132" />
                          <Text className="text-[14px] font-semibold text-[#0F172A]">
                            My Listings
                          </Text>
                        </View>
                        <View className="flex-row items-center gap-1.5">
                          <Text className="text-[13px] font-mono font-semibold text-[#0F5132] tabular-nums">
                            {listingCount}
                          </Text>
                          <ChevronRight size={16} color="#475569" />
                        </View>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            )}

            {verificationStatus === "rejected" && (
              <>
                <View className="flex-row items-start gap-3 mb-3">
                  <View className="w-10 h-10 rounded-xl bg-[#FEF2F2] items-center justify-center">
                    <XCircle size={20} color="#B91C1C" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[15px] font-bold text-[#B91C1C]">
                      Verification Rejected
                    </Text>
                    <Text className="text-[13px] leading-[19px] text-[#475569] mt-1">
                      Please review the feedback below and upload clearer documents.
                    </Text>
                  </View>
                </View>
                {rejectionReason ? (
                  <View className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 mb-4">
                    <Text className="text-[12px] font-semibold text-[#7F1D1D]">
                      Reason: {rejectionReason}
                    </Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={onNavigateVerification}
                  accessibilityRole="button"
                  className="h-[48px] rounded-xl bg-[#0F5132] active:bg-[#093622] flex-row items-center justify-center gap-2 px-4"
                >
                  <Text className="text-[14px] font-semibold text-white">
                    Resubmit Documents
                  </Text>
                  <ChevronRight size={17} color="#FFFFFF" />
                </Pressable>
              </>
            )}
          </View>
        )}

        {/* Admin Review Queue Entry (visible only when user.isAdmin === true) */}
        {user.isAdmin && onNavigateAdminQueue ? (
          <Pressable
            onPress={onNavigateAdminQueue}
            accessibilityRole="button"
            className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex-row items-center justify-between active:bg-[#F7F6F2]"
          >
            <View className="flex-row items-center gap-3">
              <View className="w-10 h-10 rounded-xl bg-[#FEF3C7] items-center justify-center">
                <Shield size={20} color="#D97706" />
              </View>
              <View>
                <Text className="text-[14px] font-bold text-[#0F172A]">
                  Admin Verification Queue
                </Text>
                <Text className="text-[12px] text-[#475569]">
                  {pendingAdminCount} pending landlord review{pendingAdminCount === 1 ? "" : "s"}
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color="#475569" />
          </Pressable>
        ) : null}

        {/* Sign Out */}
        <Pressable
          onPress={onSignOut}
          accessibilityRole="button"
          className="mt-2 h-[48px] rounded-xl border border-[#E6E4DD] bg-white flex-row items-center justify-center gap-2 active:bg-[#F1EFEA]"
        >
          <LogOut size={17} color="#475569" />
          <Text className="text-[14px] font-semibold text-[#0F172A]">
            Sign Out
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};
