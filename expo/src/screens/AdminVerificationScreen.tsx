import React, { useMemo, useState } from "react";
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
  ArrowLeft,
  CheckCircle2,
  FileText,
  Shield,
  XCircle,
} from "lucide-react-native";
import type { LandlordVerificationRecord } from "../types/auth";

export interface AdminVerificationScreenProps {
  verifications: LandlordVerificationRecord[];
  processingId?: string | null;
  onApprove: (verificationId: string, userId: string) => Promise<void> | void;
  onReject: (
    verificationId: string,
    userId: string,
    reason: string
  ) => Promise<void> | void;
  onBack: () => void;
}

const PRESET_REASONS = [
  "Blurry or unreadable ID photo",
  "NIN does not match applicant name",
  "Missing valid ownership proof",
];

export const AdminVerificationScreen: React.FC<
  AdminVerificationScreenProps
> = ({
  verifications,
  processingId = null,
  onApprove,
  onReject,
  onBack,
}) => {
  const [filter, setFilter] = useState<"pending" | "reviewed">("pending");
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const filteredList = useMemo(() => {
    if (filter === "pending") {
      return verifications.filter((v) => v.status === "pending");
    }
    return verifications.filter((v) => v.status !== "pending");
  }, [verifications, filter]);

  const pendingCount = verifications.filter((v) => v.status === "pending").length;

  const handleConfirmReject = async (record: LandlordVerificationRecord) => {
    const trimmed = rejectReason.trim();
    if (!trimmed) return;
    await onReject(record.id, record.userId, trimmed);
    setRejectingId(null);
    setRejectReason("");
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F7F6F2]">
      {/* Header */}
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
          Admin Review Queue
        </Text>
        <View className="w-11 items-end">
          <Shield size={18} color="#D97706" />
        </View>
      </View>

      {/* Filter Tabs */}
      <View className="px-5 pt-4 pb-2">
        <View className="flex-row bg-[#EAE7DF] rounded-xl p-1 gap-1">
          <Pressable
            onPress={() => setFilter("pending")}
            className={`flex-1 h-10 rounded-lg items-center justify-center ${
              filter === "pending" ? "bg-white" : ""
            }`}
          >
            <Text
              className={`text-[13px] font-semibold ${
                filter === "pending" ? "text-[#0F172A]" : "text-[#475569]"
              }`}
            >
              Pending ({pendingCount})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter("reviewed")}
            className={`flex-1 h-10 rounded-lg items-center justify-center ${
              filter === "reviewed" ? "bg-white" : ""
            }`}
          >
            <Text
              className={`text-[13px] font-semibold ${
                filter === "reviewed" ? "text-[#0F172A]" : "text-[#475569]"
              }`}
            >
              Reviewed ({verifications.length - pendingCount})
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-2 pb-10 gap-3.5"
      >
        {filteredList.length === 0 ? (
          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-6 items-center">
            <Text className="text-[15px] font-semibold text-[#0F172A]">
              No {filter} submissions
            </Text>
            <Text className="text-[13px] text-[#475569] text-center mt-1">
              New landlord KYC submissions will appear here for review.
            </Text>
          </View>
        ) : (
          filteredList.map((item) => {
            const isBusy = processingId === item.id;
            const isRejectOpen = rejectingId === item.id;

            return (
              <View
                key={item.id}
                className="bg-white border border-[#E6E4DD] rounded-2xl p-4"
              >
                <View className="flex-row items-start justify-between mb-2">
                  <View className="flex-1 pr-2">
                    <Text className="text-[15px] font-bold text-[#0F172A]">
                      {item.applicantName}
                    </Text>
                    <Text className="text-[12px] text-[#475569] font-mono tabular-nums mt-0.5">
                      {item.applicantPhone} · {item.documentNumber}
                    </Text>
                  </View>

                  <Text
                    className={`text-[12px] font-semibold ${
                      item.status === "approved"
                        ? "text-[#0F5132]"
                        : item.status === "rejected"
                          ? "text-[#B91C1C]"
                          : "text-[#D97706]"
                    }`}
                  >
                    {item.status === "approved"
                      ? "Approved"
                      : item.status === "rejected"
                        ? "Rejected"
                        : "Pending"}
                  </Text>
                </View>

                {/* Cloudinary document URLs */}
                <View className="bg-[#F7F6F2] border border-[#E6E4DD] rounded-xl p-3 mb-3 gap-1.5">
                  {item.documentUrls.map((url) => (
                    <View key={url} className="flex-row items-center gap-2">
                      <FileText size={14} color="#475569" />
                      <Text
                        numberOfLines={1}
                        className="flex-1 text-[11px] font-mono text-[#475569]"
                      >
                        {url}
                      </Text>
                    </View>
                  ))}
                </View>

                {item.status === "rejected" && item.rejectionReason ? (
                  <Text className="text-[12px] text-[#7F1D1D] bg-[#FEF2F2] rounded-lg p-2.5">
                    Rejection reason: {item.rejectionReason}
                  </Text>
                ) : null}

                {item.status === "pending" && !isRejectOpen && (
                  <View className="flex-row gap-2.5">
                    <Pressable
                      onPress={() => onApprove(item.id, item.userId)}
                      disabled={isBusy}
                      accessibilityRole="button"
                      className="flex-1 h-11 rounded-xl bg-[#0F5132] active:bg-[#093622] flex-row items-center justify-center gap-1.5"
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <CheckCircle2 size={16} color="#FFFFFF" />
                          <Text className="text-[13px] font-semibold text-white">
                            Approve
                          </Text>
                        </>
                      )}
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setRejectingId(item.id);
                        setRejectReason("");
                      }}
                      disabled={isBusy}
                      accessibilityRole="button"
                      className="flex-1 h-11 rounded-xl border border-[#FECACA] bg-[#FEF2F2] flex-row items-center justify-center gap-1.5"
                    >
                      <XCircle size={16} color="#B91C1C" />
                      <Text className="text-[13px] font-semibold text-[#B91C1C]">
                        Reject
                      </Text>
                    </Pressable>
                  </View>
                )}

                {item.status === "pending" && isRejectOpen && (
                  <View className="mt-2 pt-3 border-t border-[#E6E4DD]">
                    <Text className="text-[12px] font-semibold text-[#0F172A] mb-2">
                      Select or enter rejection reason
                    </Text>
                    <View className="gap-1.5 mb-2.5">
                      {PRESET_REASONS.map((reason) => (
                        <Pressable
                          key={reason}
                          onPress={() => setRejectReason(reason)}
                          className={`px-3 py-2 rounded-lg border ${
                            rejectReason === reason
                              ? "border-[#B91C1C] bg-[#FEF2F2]"
                              : "border-[#E6E4DD] bg-[#F7F6F2]"
                          }`}
                        >
                          <Text className="text-[12px] text-[#0F172A]">
                            {reason}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    <TextInput
                      value={rejectReason}
                      onChangeText={setRejectReason}
                      placeholder="Custom rejection reason..."
                      className="h-11 px-3 rounded-xl border border-[#E6E4DD] bg-white text-[13px] text-[#0F172A] mb-2.5"
                    />

                    <View className="flex-row gap-2">
                      <Pressable
                        onPress={() => setRejectingId(null)}
                        className="flex-1 h-10 rounded-xl border border-[#E6E4DD] items-center justify-center"
                      >
                        <Text className="text-[13px] font-semibold text-[#475569]">
                          Cancel
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleConfirmReject(item)}
                        disabled={!rejectReason.trim() || isBusy}
                        className={`flex-1 h-10 rounded-xl items-center justify-center ${
                          !rejectReason.trim() || isBusy
                            ? "bg-[#B91C1C]/40"
                            : "bg-[#B91C1C]"
                        }`}
                      >
                        <Text className="text-[13px] font-semibold text-white">
                          Confirm Reject
                        </Text>
                      </Pressable>
                    </View>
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
