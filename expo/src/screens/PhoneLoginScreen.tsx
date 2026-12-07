import React, { useMemo, useState } from "react";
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
  ArrowRight,
  Home,
  MessageCircle,
  ShieldCheck,
  X,
} from "lucide-react-native";

export interface PhoneLoginScreenProps {
  /** Pre-populated Ugandan local digits (e.g. "770123456") or E.164 string */
  initialPhone?: string;
  /** Controlled loading state while calling requestWhatsAppOtp / Render API */
  isLoading?: boolean;
  /** Error banner message (rate limit, offline network, Neonize error) */
  errorMessage?: string | null;
  /** Clear banner callback */
  onDismissError?: () => void;
  /** Receives normalized E.164 phone number, e.g. "+256770123456" */
  onSubmit: (e164Phone: string) => Promise<void> | void;
}

/**
 * Formats 9 local Ugandan digits into readable groups: "770 123 456"
 */
function formatLocalUgandanPhone(digits: string): string {
  const clean = digits.replace(/\D/g, "").replace(/^256/, "").replace(/^0/, "").slice(0, 9);
  if (clean.length <= 3) return clean;
  if (clean.length <= 6) return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  return `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6, 9)}`;
}

export const PhoneLoginScreen: React.FC<PhoneLoginScreenProps> = ({
  initialPhone = "",
  isLoading = false,
  errorMessage = null,
  onDismissError,
  onSubmit,
}) => {
  const [rawDigits, setRawDigits] = useState<string>(() =>
    initialPhone.replace(/\D/g, "").replace(/^256/, "").replace(/^0/, "").slice(0, 9)
  );
  const [isFocused, setIsFocused] = useState(false);
  const [localValidationError, setLocalValidationError] = useState<string | null>(null);

  const formattedDisplay = useMemo(() => formatLocalUgandanPhone(rawDigits), [rawDigits]);
  const isValidUgandanMobile = useMemo(
    () => /^(7|3|4)\d{8}$/.test(rawDigits),
    [rawDigits]
  );

  const activeError = errorMessage || localValidationError;
  const isSubmitDisabled = isLoading || rawDigits.length < 9;

  const handlePhoneChange = (text: string) => {
    if (localValidationError) setLocalValidationError(null);
    if (errorMessage && onDismissError) onDismissError();

    const cleaned = text
      .replace(/\D/g, "")
      .replace(/^256/, "")
      .replace(/^0/, "")
      .slice(0, 9);
    setRawDigits(cleaned);
  };

  const handleSubmit = async () => {
    if (isLoading) return;
    if (!isValidUgandanMobile) {
      setLocalValidationError(
        "Enter a valid 9-digit Ugandan number starting with 7, 3, or 4 (e.g. 770 123 456)."
      );
      return;
    }
    setLocalValidationError(null);
    await onSubmit(`+256${rawDigits}`);
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F8FAFC]">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow justify-between px-5 pt-6 pb-8"
          keyboardShouldPersistTaps="handled"
        >
          <View>
            {/* Brand Lockup */}
            <View className="flex-row items-center gap-3 mb-8">
              <View className="w-11 h-11 rounded-xl bg-[#0F5132] items-center justify-center">
                <Home size={22} color="#FFFFFF" strokeWidth={2.2} />
              </View>
              <View>
                <Text className="text-[18px] font-bold text-[#0F172A] tracking-tight">
                  Nyumba Direct
                </Text>
                <Text className="text-[12px] text-[#475569]">
                  Kampala · Wakiso · Mukono · Entebbe
                </Text>
              </View>
            </View>

            {/* Hero Headline */}
            <Text className="text-[26px] leading-[32px] font-bold text-[#0F172A] tracking-tight mb-2">
              Find your next home directly from verified landlords
            </Text>
            <Text className="text-[15px] leading-[22px] text-[#475569] mb-6">
              Sign in or create an account with your WhatsApp number. Zero broker fees, ever.
            </Text>

            {/* Primary Auth Card */}
            <View className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm">
              <Text className="text-[14px] font-semibold text-[#0F172A] mb-2">
                WhatsApp phone number
              </Text>

              {/* Phone Input Field (+256 Prefix + Monospace Input) */}
              <View
                className={`flex-row items-center h-[54px] rounded-xl border px-3.5 bg-[#F8FAFC] ${
                  activeError
                    ? "border-[#B91C1C] bg-[#FEF2F2]/40"
                    : isFocused
                      ? "border-[#0F5132] bg-white"
                      : "border-[#E2E8F0]"
                }`}
              >
                <View className="flex-row items-center pr-3 border-r border-[#E2E8F0] mr-3">
                  <Text className="text-[15px] font-semibold text-[#0F172A] mr-1.5">
                    UG
                  </Text>
                  <Text className="text-[15px] font-semibold text-[#0F5132] font-mono tabular-nums">
                    +256
                  </Text>
                </View>

                <TextInput
                  value={formattedDisplay}
                  onChangeText={handlePhoneChange}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  placeholder="770 123 456"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  editable={!isLoading}
                  maxLength={11}
                  accessibilityLabel="Ugandan WhatsApp phone number"
                  className="flex-1 text-[17px] font-semibold text-[#0F172A] font-mono tabular-nums py-2"
                />

                {rawDigits.length > 0 && !isLoading && (
                  <Pressable
                    onPress={() => handlePhoneChange("")}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Clear phone number"
                    className="w-8 h-8 items-center justify-center rounded-full"
                  >
                    <X size={16} color="#64748B" />
                  </Pressable>
                )}
              </View>

              <Text className="text-[12px] text-[#475569] mt-2">
                Use an active MTN or Airtel Uganda WhatsApp number.
              </Text>

              {/* Inline Error / Rate-Limit / Offline Banner */}
              {activeError ? (
                <View
                  accessibilityRole="alert"
                  className="mt-4 flex-row items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5"
                >
                  <AlertCircle size={18} color="#B91C1C" className="mt-0.5" />
                  <Text className="flex-1 text-[13px] leading-[18px] text-[#7F1D1D]">
                    {activeError}
                  </Text>
                </View>
              ) : null}

              {/* Submit Button */}
              <Pressable
                onPress={handleSubmit}
                disabled={isSubmitDisabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: isSubmitDisabled, busy: isLoading }}
                className={`mt-5 h-[52px] rounded-xl flex-row items-center justify-center gap-2.5 px-5 ${
                  isSubmitDisabled
                    ? "bg-[#0F5132]/40"
                    : "bg-[#0F5132] active:bg-[#0B3D26]"
                }`}
              >
                {isLoading ? (
                  <>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text className="text-[15px] font-semibold text-white">
                      Sending WhatsApp Code...
                    </Text>
                  </>
                ) : (
                  <>
                    <MessageCircle size={18} color="#FFFFFF" />
                    <Text className="text-[15px] font-semibold text-white">
                      Send WhatsApp OTP
                    </Text>
                    <ArrowRight size={18} color="#FFFFFF" />
                  </>
                )}
              </Pressable>
            </View>
          </View>

          {/* Trust & Privacy Reassurance Footer */}
          <View className="mt-8 bg-[#E6F4EC] border border-[#BBF7D0] rounded-2xl p-4 flex-row items-start gap-3">
            <ShieldCheck size={20} color="#0F5132" />
            <View className="flex-1">
              <Text className="text-[13px] font-semibold text-[#0F5132] mb-0.5">
                One account for Tenants & Landlords
              </Text>
              <Text className="text-[12px] leading-[18px] text-[#0F5132]/85">
                We send a 6-digit verification code directly to your WhatsApp. Switch between searching and listing properties anytime.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};
