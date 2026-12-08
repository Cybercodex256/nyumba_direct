import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react-native";
import type { PropertyListing, PropertyStatus } from "../types/property";

export interface MyListingsScreenProps {
  listings: PropertyListing[];
  processingPropertyId?: string | null;
  actionError?: string | null;
  onDismissError?: () => void;
  onCreateNew: () => void;
  onEditListing: (listing: PropertyListing) => void;
  onToggleStatus: (
    listingId: string,
    nextStatus: Extract<PropertyStatus, "active" | "rented">
  ) => Promise<void> | void;
  onDeleteListing: (listingId: string) => Promise<void> | void;
  onBack: () => void;
}

type FilterTab = "all" | "active" | "rented" | "other";

export const MyListingsScreen: React.FC<MyListingsScreenProps> = ({
  listings,
  processingPropertyId = null,
  actionError = null,
  onDismissError,
  onCreateNew,
  onEditListing,
  onToggleStatus,
  onDeleteListing,
  onBack,
}) => {
  const [filter, setFilter] = useState<FilterTab>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visibleListings = useMemo(() => {
    const activeSet = listings.filter((item) => !item.isDeleted);
    if (filter === "active") return activeSet.filter((i) => i.status === "active");
    if (filter === "rented") return activeSet.filter((i) => i.status === "rented");
    if (filter === "other") {
      return activeSet.filter(
        (i) => i.status === "pending_review" || i.status === "rejected"
      );
    }
    return activeSet;
  }, [listings, filter]);

  return (
    <SafeAreaView className="flex-1 bg-[#F7F6F2]">
      {/* Top Bar */}
      <View className="flex-row items-center justify-between px-4 h-14 bg-white border-b border-[#E6E4DD]">
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to profile"
          className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1EFEA]"
        >
          <ArrowLeft size={22} color="#0F172A" />
        </Pressable>
        <Text className="text-[16px] font-semibold text-[#0F172A]">
          My Listings
        </Text>
        <Pressable
          onPress={onCreateNew}
          accessibilityRole="button"
          accessibilityLabel="Add new property"
          className="w-11 h-11 rounded-xl bg-[#E6F4EC] items-center justify-center"
        >
          <Plus size={20} color="#0F5132" />
        </Pressable>
      </View>

      {/* Status Filter Tabs */}
      <View className="px-5 pt-4 pb-2">
        <View className="flex-row bg-[#EAE7DF] rounded-xl p-1 gap-1">
          {(
            [
              { id: "all", label: "All" },
              { id: "active", label: "Active" },
              { id: "rented", label: "Rented" },
              { id: "other", label: "Review" },
            ] as const
          ).map((tab) => (
            <Pressable
              key={tab.id}
              onPress={() => setFilter(tab.id)}
              className={`flex-1 h-10 rounded-lg items-center justify-center ${
                filter === tab.id ? "bg-white" : ""
              }`}
            >
              <Text
                className={`text-[12px] font-semibold ${
                  filter === tab.id ? "text-[#0F172A]" : "text-[#475569]"
                }`}
              >
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-2 pb-10 gap-3.5"
      >
        {actionError && (
          <View className="flex-row items-start justify-between gap-2 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3">
            <View className="flex-row items-start gap-2 flex-1">
              <AlertCircle size={16} color="#B91C1C" />
              <Text className="flex-1 text-[12px] text-[#7F1D1D]">
                {actionError}
              </Text>
            </View>
            {onDismissError && (
              <Pressable onPress={onDismissError}>
                <Text className="text-[11px] font-semibold text-[#B91C1C]">
                  Dismiss
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {visibleListings.length === 0 ? (
          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-6 items-center">
            <Text className="text-[16px] font-bold text-[#0F172A] mb-1">
              No properties here yet
            </Text>
            <Text className="text-[13px] text-[#475569] text-center mb-4">
              Publish your first verified rental directly to tenants with zero broker fees.
            </Text>
            <Pressable
              onPress={onCreateNew}
              className="h-12 px-5 rounded-xl bg-[#0F5132] active:bg-[#093622] flex-row items-center justify-center gap-2"
            >
              <Plus size={18} color="#FFFFFF" />
              <Text className="text-[14px] font-semibold text-white">
                Add New Property
              </Text>
            </Pressable>
          </View>
        ) : (
          visibleListings.map((item) => {
            const isBusy = processingPropertyId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;
            const nextStatus = item.status === "active" ? "rented" : "active";

            return (
              <View
                key={item.id}
                className="bg-white border border-[#E6E4DD] rounded-2xl p-4"
              >
                <View className="flex-row gap-3 mb-3">
                  <Image
                    source={{ uri: item.media[0]?.url }}
                    className="w-20 h-20 rounded-xl bg-[#EAE7DF]"
                  />
                  <View className="flex-1">
                    <View className="flex-row items-start justify-between gap-2">
                      <Text
                        numberOfLines={2}
                        className="flex-1 text-[15px] font-bold text-[#0F172A]"
                      >
                        {item.title}
                      </Text>
                      <Text
                        className={`text-[12px] font-semibold ${
                          item.status === "active"
                            ? "text-[#0F5132]"
                            : item.status === "rented"
                              ? "text-[#D97706]"
                              : "text-[#B91C1C]"
                        }`}
                      >
                        {item.status === "active"
                          ? "Active"
                          : item.status === "rented"
                            ? "Rented"
                            : item.status === "pending_review"
                              ? "Pending"
                              : "Rejected"}
                      </Text>
                    </View>

                    <Text className="text-[14px] font-mono font-bold text-[#0F5132] tabular-nums mt-1">
                      UGX {item.priceUgx.toLocaleString("en-US")}{" "}
                      <Text className="text-[12px] font-normal text-[#475569]">
                        / {item.billingCycle === "monthly" ? "mo" : "sem"}
                      </Text>
                    </Text>

                    <View className="flex-row items-center gap-1 mt-1">
                      <MapPin size={12} color="#475569" />
                      <Text className="text-[12px] text-[#475569]">
                        {item.location.parishZone}, {item.location.district} ·{" "}
                        {item.media.length} photos
                      </Text>
                    </View>
                  </View>
                </View>

                {isConfirmingDelete ? (
                  <View className="pt-3 border-t border-[#E6E4DD] gap-2">
                    <Text className="text-[12px] font-semibold text-[#7F1D1D]">
                      Remove this listing from active rentals?
                    </Text>
                    <View className="flex-row gap-2">
                      <Pressable
                        onPress={() => setConfirmDeleteId(null)}
                        className="flex-1 h-10 rounded-xl border border-[#E6E4DD] items-center justify-center"
                      >
                        <Text className="text-[13px] font-semibold text-[#475569]">
                          Cancel
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={async () => {
                          await onDeleteListing(item.id);
                          setConfirmDeleteId(null);
                        }}
                        disabled={isBusy}
                        className="flex-1 h-10 rounded-xl bg-[#B91C1C] items-center justify-center"
                      >
                        <Text className="text-[13px] font-semibold text-white">
                          Confirm Remove
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View className="pt-3 border-t border-[#E6E4DD] flex-row items-center gap-2">
                    <Pressable
                      onPress={() => onEditListing(item)}
                      disabled={isBusy}
                      className="h-10 px-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] flex-row items-center gap-1.5"
                    >
                      <Edit3 size={14} color="#0F172A" />
                      <Text className="text-[12px] font-semibold text-[#0F172A]">
                        Edit
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => onToggleStatus(item.id, nextStatus)}
                      disabled={isBusy}
                      className="flex-1 h-10 px-3 rounded-xl bg-[#E6F4EC] flex-row items-center justify-center gap-1.5"
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#0F5132" />
                      ) : (
                        <>
                          <CheckCircle2 size={14} color="#0F5132" />
                          <Text className="text-[12px] font-semibold text-[#0F5132]">
                            {item.status === "active"
                              ? "Mark as Rented"
                              : "Reactivate"}
                          </Text>
                        </>
                      )}
                    </Pressable>

                    <Pressable
                      onPress={() => setConfirmDeleteId(item.id)}
                      disabled={isBusy}
                      accessibilityLabel="Remove listing"
                      className="w-10 h-10 rounded-xl border border-[#FECACA] bg-[#FEF2F2] items-center justify-center"
                    >
                      <Trash2 size={15} color="#B91C1C" />
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
};
