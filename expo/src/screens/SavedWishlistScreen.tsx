import React, { useMemo, useState } from "react";
import { FlatList, Image, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowLeft,
  BedDouble,
  Bookmark,
  Home,
  MapPin,
  Search,
  Trash2,
  Unlock,
} from "lucide-react-native";
import type { PropertyCategory, PropertyListing } from "../types/property";
import type {
  ContactUnlockRecord,
  RollingQuotaSummary,
  SavedPropertyRecord,
} from "../types/sprint4";
import { inferBedroomCount } from "../utils/tenantDiscovery";
import { PropertyDetailModal } from "../components/PropertyDetailModal";

export interface SavedWishlistScreenProps {
  listings: PropertyListing[];
  savedRecords: SavedPropertyRecord[];
  isAuthenticated: boolean;
  contactUnlocks: ContactUnlockRecord[];
  quotaSummary: RollingQuotaSummary;
  nowMs?: number;
  togglingPropertyId?: string | null;
  unlockingPropertyId?: string | null;
  unlockError?: string | null;
  onToggleSave: (property: PropertyListing) => Promise<void> | void;
  onUnlockContact: (property: PropertyListing) => Promise<void> | void;
  onRequireSignIn: (reason: string) => void;
  onDismissUnlockError?: () => void;
  onExploreRentals: () => void;
  onBack: () => void;
}

const CATEGORY_LABELS: Record<PropertyCategory, string> = {
  apartment: "Apartment",
  standalone_house: "House",
  muzigo_single_room: "Muzigo",
  hostel: "Hostel",
};

function formatUgx(amount: number): string {
  return `UGX ${amount.toLocaleString("en-US")}`;
}

export const SavedWishlistScreen: React.FC<SavedWishlistScreenProps> = ({
  listings,
  savedRecords,
  isAuthenticated,
  contactUnlocks,
  quotaSummary,
  nowMs = Date.now(),
  togglingPropertyId = null,
  unlockingPropertyId = null,
  unlockError = null,
  onToggleSave,
  onUnlockContact,
  onRequireSignIn,
  onDismissUnlockError,
  onExploreRentals,
  onBack,
}) => {
  const [detailPropertyId, setDetailPropertyId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const savedItems = useMemo(() => {
    const byId = new Map(listings.map((item) => [item.id, item]));
    return savedRecords
      .map((record) => ({
        record,
        listing: byId.get(record.propertyId) ?? null,
      }))
      .filter(
        (
          entry
        ): entry is { record: SavedPropertyRecord; listing: PropertyListing } =>
          entry.listing !== null && !entry.listing.isDeleted
      );
  }, [listings, savedRecords]);

  const detailProperty = useMemo(
    () =>
      savedItems.find((entry) => entry.listing.id === detailPropertyId)
        ?.listing ?? null,
    [savedItems, detailPropertyId]
  );

  const activeUnlockMap = useMemo(() => {
    const map = new Map<string, ContactUnlockRecord>();
    for (const unlock of quotaSummary.activeUnlocks) {
      map.set(unlock.propertyId, unlock);
    }
    for (const unlock of contactUnlocks) {
      if (unlock.expiresAtMs > nowMs && !map.has(unlock.propertyId)) {
        map.set(unlock.propertyId, unlock);
      }
    }
    return map;
  }, [quotaSummary.activeUnlocks, contactUnlocks, nowMs]);

  if (detailProperty) {
    return (
      <PropertyDetailModal
        property={detailProperty}
        isAuthenticated={isAuthenticated}
        isSaved={true}
        isTogglingSave={togglingPropertyId === detailProperty.id}
        activeUnlock={activeUnlockMap.get(detailProperty.id) ?? null}
        quotaSummary={quotaSummary}
        nowMs={nowMs}
        isUnlocking={unlockingPropertyId === detailProperty.id}
        unlockError={unlockError}
        onToggleSave={onToggleSave}
        onUnlockContact={onUnlockContact}
        onRequireSignIn={onRequireSignIn}
        onDismissUnlockError={onDismissUnlockError}
        onBack={() => setDetailPropertyId(null)}
      />
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-[#F7F6F2]">
      <View className="flex-row items-center justify-between px-3.5 h-14 bg-white border-b border-[#E6E4DD]">
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1EFEA]"
        >
          <ArrowLeft size={22} color="#0F172A" />
        </Pressable>

        <View className="items-center">
          <Text className="text-[15px] font-bold text-[#0F172A]">
            Saved Wishlist
          </Text>
          <Text className="text-[11px] font-mono text-[#0F5132] tabular-nums">
            {savedItems.length} {savedItems.length === 1 ? "home" : "homes"} ·{" "}
            {quotaSummary.remainingQuota}/{quotaSummary.dailyLimit} unlocks left
          </Text>
        </View>

        <Pressable
          onPress={onExploreRentals}
          accessibilityRole="button"
          accessibilityLabel="Browse rentals"
          className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1EFEA]"
        >
          <Search size={19} color="#0F5132" />
        </Pressable>
      </View>

      <FlatList
        data={savedItems}
        keyExtractor={(entry) => entry.record.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
        ListEmptyComponent={
          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-7 items-center gap-3">
            <View className="w-12 h-12 rounded-2xl bg-[#EAE7DF] items-center justify-center">
              <Bookmark size={22} color="#475569" />
            </View>
            <View className="items-center">
              <Text className="text-[15px] font-bold text-[#0F172A]">
                No saved homes yet
              </Text>
              <Text className="text-[12px] leading-[18px] text-[#475569] mt-1 text-center">
                Tap Save on any listing card or Property Detail view to keep your shortlist across app restarts.
              </Text>
            </View>
            <Pressable
              onPress={onExploreRentals}
              className="h-12 px-5 rounded-xl bg-[#0F5132] items-center justify-center"
            >
              <Text className="text-[13px] font-semibold text-white">
                Explore Rentals
              </Text>
            </Pressable>
          </View>
        }
        renderItem={({ item: { record, listing } }) => {
          const cover = listing.media?.[0];
          const beds = inferBedroomCount(listing);
          const isUnlocked = activeUnlockMap.has(listing.id);
          const isInactive = listing.status !== "active";

          return (
            <View className="bg-white border border-[#E6E4DD] rounded-2xl p-3 flex-row gap-3">
              <Pressable
                onPress={() => setDetailPropertyId(listing.id)}
                className="w-24 h-24 rounded-xl overflow-hidden bg-[#EAE7DF]"
              >
                {cover && !failedImages[cover.url] ? (
                  <Image
                    source={{ uri: cover.url }}
                    resizeMode="cover"
                    onError={() =>
                      setFailedImages((prev) => ({
                        ...prev,
                        [cover.url]: true,
                      }))
                    }
                    className="w-full h-full"
                  />
                ) : (
                  <View className="w-full h-full bg-[#0F5132] items-center justify-center">
                    <Home size={20} color="#FFFFFF" />
                  </View>
                )}
              </Pressable>

              <View className="flex-1 justify-between">
                <View className="flex-row items-start justify-between gap-2">
                  <Pressable
                    onPress={() => setDetailPropertyId(listing.id)}
                    className="flex-1"
                  >
                    <Text className="text-[15px] font-bold text-[#0F5132] tabular-nums">
                      {formatUgx(listing.priceUgx)}
                      <Text className="text-[11px] font-normal text-[#475569]">
                        /{listing.billingCycle === "semester" ? "sem" : "mo"}
                      </Text>
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-[13px] font-bold text-[#0F172A] mt-0.5"
                    >
                      {listing.title}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void onToggleSave(listing)}
                    disabled={togglingPropertyId === listing.id}
                    className="w-11 h-11 rounded-xl items-center justify-center"
                  >
                    <Trash2 size={16} color="#64748B" />
                  </Pressable>
                </View>

                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-row items-center gap-1 flex-1">
                    <MapPin size={12} color="#0F5132" />
                    <Text
                      numberOfLines={1}
                      className="text-[11px] text-[#475569] flex-1"
                    >
                      {listing.location.parishZone} ·{" "}
                      {CATEGORY_LABELS[listing.category]}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <BedDouble size={12} color="#0F5132" />
                    <Text className="text-[11px] font-semibold text-[#475569]">
                      {beds}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center justify-between gap-2 pt-1.5">
                  {isInactive ? (
                    <Text className="text-[11px] font-semibold text-[#B91C1C]">
                      No longer active ({listing.status})
                    </Text>
                  ) : isUnlocked ? (
                    <View className="flex-row items-center gap-1">
                      <Unlock size={12} color="#0F5132" />
                      <Text className="text-[11px] font-semibold text-[#0F5132]">
                        Contact Unlocked (24h)
                      </Text>
                    </View>
                  ) : (
                    <Text className="text-[11px] text-[#64748B]">
                      Saved {record.savedAt.slice(0, 10)}
                    </Text>
                  )}

                  <Pressable
                    onPress={() => setDetailPropertyId(listing.id)}
                    className="h-8 px-3 rounded-lg bg-[#0F5132] items-center justify-center"
                  >
                    <Text className="text-[11px] font-semibold text-white">
                      View
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
};
