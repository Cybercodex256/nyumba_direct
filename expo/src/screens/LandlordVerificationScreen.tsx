import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileCheck,
  FileText,
  Lock,
  Trash2,
  UploadCloud,
} from "lucide-react-native";
import type {
  LandlordVerificationPayload,
  UploadedDocumentFile,
  VerificationDocumentType,
} from "../types/auth";

export type DocumentUploadSlot = "idFront" | "idBack" | "ownershipProof";

export interface LandlordVerificationScreenProps {
  userId: string;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  /** Integrate with expo-image-picker or expo-document-picker */
  onPickDocument: (
    slot: DocumentUploadSlot
  ) => Promise<UploadedDocumentFile | null>;
  /** Uploads to Cloudinary (nyumba-direct/verifications/{userId}/...) & creates landlordVerifications record */
  onSubmit: (payload: LandlordVerificationPayload) => Promise<void> | void;
  onBack: () => void;
}

const DOC_TYPES: Array<{
  id: VerificationDocumentType;
  label: string;
  numberLabel: string;
  placeholder: string;
}> = [
  {
    id: "national_id",
    label: "National ID (NIN)",
    numberLabel: "National ID Number (NIN)",
    placeholder: "CM90012104ABCD",
  },
  {
    id: "land_title",
    label: "Land Title",
    numberLabel: "Title / Plot Reference",
    placeholder: "KLA-BLK245-PLT18",
  },
  {
    id: "lc1_letter",
    label: "LC1 Intro Letter",
    numberLabel: "LC1 Zone / Serial Ref",
    placeholder: "LC1-NTINDA-2026-04",
  },
];

export const LandlordVerificationScreen: React.FC<
  LandlordVerificationScreenProps
> = ({
  userId,
  isSubmitting = false,
  errorMessage = null,
  onPickDocument,
  onSubmit,
  onBack,
}) => {
  const [documentType, setDocumentType] =
    useState<VerificationDocumentType>("national_id");
  const [documentNumber, setDocumentNumber] = useState("");
  const [idFront, setIdFront] = useState<UploadedDocumentFile | null>(null);
  const [idBack, setIdBack] = useState<UploadedDocumentFile | null>(null);
  const [ownershipProof, setOwnershipProof] =
    useState<UploadedDocumentFile | null>(null);
  const [pickingSlot, setPickingSlot] = useState<DocumentUploadSlot | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const activeDocMeta =
    DOC_TYPES.find((item) => item.id === documentType) ?? DOC_TYPES[0];

  const requiresIdBack = documentType === "national_id";
  const isFormReady =
    documentNumber.trim().length >= 5 &&
    Boolean(idFront) &&
    (!requiresIdBack || Boolean(idBack)) &&
    Boolean(ownershipProof);

  const handlePick = async (slot: DocumentUploadSlot) => {
    if (isSubmitting || pickingSlot) return;
    setValidationError(null);
    setPickingSlot(slot);
    try {
      const picked = await onPickDocument(slot);
      if (!picked) return;
      if (slot === "idFront") setIdFront(picked);
      if (slot === "idBack") setIdBack(picked);
      if (slot === "ownershipProof") setOwnershipProof(picked);
    } finally {
      setPickingSlot(null);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!isFormReady || !idFront || !ownershipProof) {
      setValidationError(
        "Complete your document number and attach all required verification files."
      );
      return;
    }
    setValidationError(null);
    await onSubmit({
      userId,
      documentType,
      documentNumber: documentNumber.trim().toUpperCase(),
      idFront,
      idBack,
      ownershipProof,
    });
  };

  const renderUploadSlot = (
    slot: DocumentUploadSlot,
    title: string,
    hint: string,
    file: UploadedDocumentFile | null,
    onRemove: () => void
  ) => {
    const isPicking = pickingSlot === slot;
    return (
      <View className="mb-3.5">
        <Text className="text-[13px] font-semibold text-[#0F172A] mb-1.5">
          {title}
        </Text>
        {file ? (
          <View className="bg-[#E6F4EC]/50 border border-[#0F5132]/40 rounded-2xl p-3.5 flex-row items-center justify-between">
            <View className="flex-row items-center gap-3 flex-1 pr-2">
              <View className="w-10 h-10 rounded-xl bg-[#0F5132] items-center justify-center">
                <CheckCircle2 size={18} color="#FFFFFF" />
              </View>
              <View className="flex-1">
                <Text
                  numberOfLines={1}
                  className="text-[13px] font-semibold text-[#0F172A]"
                >
                  {file.fileName}
                </Text>
                <Text className="text-[11px] text-[#0F5132] mt-0.5">
                  Attached · Ready for private upload
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onRemove}
              disabled={isSubmitting}
              hitSlop={8}
              accessibilityLabel={`Remove ${title}`}
              className="w-10 h-10 rounded-xl items-center justify-center"
            >
              <Trash2 size={17} color="#B91C1C" />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => handlePick(slot)}
            disabled={isSubmitting || Boolean(pickingSlot)}
            accessibilityRole="button"
            className="border-2 border-dashed border-[#D6D3C9] bg-[#F7F6F2] rounded-2xl p-4 flex-row items-center gap-3 active:bg-[#F1EFEA]"
          >
            <View className="w-10 h-10 rounded-xl bg-white border border-[#E6E4DD] items-center justify-center">
              {isPicking ? (
                <ActivityIndicator size="small" color="#0F5132" />
              ) : (
                <UploadCloud size={19} color="#0F5132" />
              )}
            </View>
            <View className="flex-1">
              <Text className="text-[13px] font-semibold text-[#0F172A]">
                {isPicking ? "Selecting file..." : "Tap to upload photo or PDF"}
              </Text>
              <Text className="text-[12px] text-[#475569] mt-0.5">{hint}</Text>
            </View>
          </Pressable>
        )}
      </View>
    );
  };

  const activeError = errorMessage || validationError;

  return (
    <SafeAreaView className="flex-1 bg-[#F7F6F2]">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Top Bar */}
        <View className="flex-row items-center justify-between px-4 h-14 bg-white border-b border-[#E6E4DD]">
          <Pressable
            onPress={onBack}
            disabled={isSubmitting}
            accessibilityRole="button"
            accessibilityLabel="Back to profile"
            className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1EFEA]"
          >
            <ArrowLeft size={22} color="#0F172A" />
          </Pressable>
          <Text className="text-[16px] font-semibold text-[#0F172A]">
            Landlord Verification
          </Text>
          <View className="w-11 items-end">
            <Lock size={17} color="#0F5132" />
          </View>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pt-5 pb-10"
          keyboardShouldPersistTaps="handled"
        >
          {/* Cloudinary Upload Security Notice */}
          <View className="bg-[#E6F4EC] border border-[#BBF7D0] rounded-2xl p-3.5 flex-row items-start gap-2.5 mb-5">
            <Lock size={16} color="#0F5132" />
            <Text className="flex-1 text-[12px] leading-[18px] text-[#0F5132]">
              Documents are uploaded over HTTPS to Cloudinary (`nyumba-direct/verifications/{userId}`) and linked in Firestore for admin review.
            </Text>
          </View>

          {/* Document Type Chips */}
          <Text className="text-[14px] font-semibold text-[#0F172A] mb-2.5">
            Select verification document type
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 pb-4"
          >
            {DOC_TYPES.map((item) => {
              const selected = item.id === documentType;
              const IconComp =
                item.id === "national_id"
                  ? CreditCard
                  : item.id === "land_title"
                    ? FileText
                    : FileCheck;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setDocumentType(item.id)}
                  disabled={isSubmitting}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className={`h-10 px-4 rounded-xl border flex-row items-center gap-2 ${
                    selected
                      ? "bg-[#0F5132] border-[#0F5132]"
                      : "bg-white border-[#E6E4DD]"
                  }`}
                >
                  <IconComp
                    size={15}
                    color={selected ? "#FFFFFF" : "#475569"}
                  />
                  <Text
                    className={`text-[13px] font-semibold ${
                      selected ? "text-white" : "text-[#0F172A]"
                    }`}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Main Form Card */}
          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
            <Text className="text-[13px] font-semibold text-[#0F172A] mb-1.5">
              {activeDocMeta.numberLabel}
            </Text>
            <TextInput
              value={documentNumber}
              onChangeText={(t) => {
                setValidationError(null);
                setDocumentNumber(t.toUpperCase());
              }}
              placeholder={activeDocMeta.placeholder}
              placeholderTextColor="#94A3B8"
              autoCapitalize="characters"
              editable={!isSubmitting}
              className="h-12 px-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[15px] font-semibold font-mono text-[#0F172A] mb-5"
            />

            {renderUploadSlot(
              "idFront",
              "1. National ID — Front Side",
              "Clear photo showing your face and NIN",
              idFront,
              () => setIdFront(null)
            )}

            {requiresIdBack &&
              renderUploadSlot(
                "idBack",
                "2. National ID — Back Side",
                "Clear photo of the card barcode side",
                idBack,
                () => setIdBack(null)
              )}

            {renderUploadSlot(
              "ownershipProof",
              requiresIdBack
                ? "3. Property Ownership Proof"
                : "2. Property Ownership Proof",
              "Land title, UMEME/NWSC bill, or stamped LC1 letter",
              ownershipProof,
              () => setOwnershipProof(null)
            )}

            {activeError ? (
              <View
                accessibilityRole="alert"
                className="mt-2 mb-3 flex-row items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5"
              >
                <AlertCircle size={18} color="#B91C1C" />
                <Text className="flex-1 text-[13px] leading-[18px] text-[#7F1D1D]">
                  {activeError}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={!isFormReady || isSubmitting}
              accessibilityRole="button"
              accessibilityState={{
                disabled: !isFormReady || isSubmitting,
                busy: isSubmitting,
              }}
              className={`mt-2 h-[52px] rounded-xl flex-row items-center justify-center gap-2 px-5 ${
                !isFormReady || isSubmitting
                  ? "bg-[#0F5132]/40"
                  : "bg-[#0F5132] active:bg-[#093622]"
              }`}
            >
              {isSubmitting ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text className="text-[15px] font-semibold text-white">
                    Uploading Documents...
                  </Text>
                </>
              ) : (
                <Text className="text-[15px] font-semibold text-white">
                  Submit for Verification
                </Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};
