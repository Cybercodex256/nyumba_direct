import React, { useEffect, useRef, useState } from "react";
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
  Clock,
  RefreshCw,
} from "lucide-react-native";

export interface WhatsAppOtpScreenProps {
  /** Display phone number, e.g. "+256 770 123 456" */
  phoneNumber: string;
  /** Resend cooldown in seconds (default 60) */
  resendCooldownSeconds?: number;
  /** Remaining OTP attempts before lock */
  attemptsRemaining?: number;
  /** Controlled verifying state */
  isLoading?: boolean;
  /** Controlled resending state */
  isResending?: boolean;
  /** Server/network error message (invalid, expired, rate-limited, offline) */
  errorMessage?: string | null;
  /** Submits the 6-digit OTP to verifyWhatsAppOtp -> signInWithCustomToken */
  onVerify: (otpCode: string) => Promise<void> | void;
  /** Requests a fresh WhatsApp OTP */
  onResend: () => Promise<void> | void;
  /** Navigates back to PhoneLoginScreen to change phone number */
  onBack: () => void;
}

const OTP_LENGTH = 6;

export const WhatsAppOtpScreen: React.FC<WhatsAppOtpScreenProps> = ({
  phoneNumber,
  resendCooldownSeconds = 60,
  attemptsRemaining,
  isLoading = false,
  isResending = false,
  errorMessage = null,
  onVerify,
  onResend,
  onBack,
}) => {
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(resendCooldownSeconds);
  const inputRefs = useRef<Array<TextInput | null>>([]);

  useEffect(() => {
    setSecondsLeft(resendCooldownSeconds);
  }, [resendCooldownSeconds]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const otpCode = digits.join("");
  const isComplete = otpCode.length === OTP_LENGTH && !digits.includes("");
  const isVerifyDisabled = isLoading || isResending || !isComplete;

  const formattedCountdown = `0:${String(secondsLeft).padStart(2, "0")}`;

  const handleDigitChange = (value: string, index: number) => {
    const clean = value.replace(/\D/g, "");

    // Handle pasted 6-digit OTP
    if (clean.length > 1) {
      const next = Array(OTP_LENGTH).fill("");
      clean
        .slice(0, OTP_LENGTH)
        .split("")
        .forEach((char, idx) => {
          next[idx] = char;
        });
      setDigits(next);
      const focusIdx = Math.min(clean.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);

    if (clean && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === "Backspace" && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyPress = async () => {
    if (isVerifyDisabled) return;
    await onVerify(otpCode);
  };

  const handleResendPress = async () => {
    if (secondsLeft > 0 || isResending || isLoading) return;
    setDigits(Array(OTP_LENGTH).fill(""));
    await onResend();
    setSecondsLeft(resendCooldownSeconds);
    inputRefs.current[0]?.focus();
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F8FAFC]">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Top App Bar */}
        <View className="flex-row items-center justify-between px-4 h-14 border-b border-[#E2E8F0] bg-white">
          <Pressable
            onPress={onBack}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1F5F9]"
          >
            <ArrowLeft size={22} color="#0F172A" />
          </Pressable>
          <Text className="text-[16px] font-semibold text-[#0F172A]">
            Verify WhatsApp
          </Text>
          <View className="w-11" />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pt-6 pb-8"
          keyboardShouldPersistTaps="handled"
        >
          <Text className="text-[24px] leading-[30px] font-bold text-[#0F172A] tracking-tight mb-2">
            Enter the 6-digit code
          </Text>
          <View className="flex-row flex-wrap items-center gap-1.5 mb-6">
            <Text className="text-[14px] text-[#475569]">
              Sent via WhatsApp to
            </Text>
            <Text className="text-[14px] font-semibold text-[#0F172A] font-mono tabular-nums">
              {phoneNumber}
            </Text>
            <Pressable onPress={onBack} hitSlop={8}>
              <Text className="text-[14px] font-semibold text-[#0F5132] underline">
                Change
              </Text>
            </Pressable>
          </View>

          {/* 6-Digit OTP Card */}
          <View className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm">
            <View className="flex-row justify-between gap-2">
              {digits.map((digit, index) => {
                const isBoxFocused = focusedIndex === index;
                return (
                  <TextInput
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    value={digit}
                    onChangeText={(val) => handleDigitChange(val, index)}
                    onKeyPress={({ nativeEvent }) =>
                      handleKeyPress(nativeEvent.key, index)
                    }
                    onFocus={() => setFocusedIndex(index)}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    maxLength={index === 0 ? OTP_LENGTH : 1}
                    editable={!isLoading && !isResending}
                    accessibilityLabel={`OTP digit ${index + 1}`}
                    className={`flex-1 h-14 rounded-xl border text-center text-[22px] font-bold font-mono tabular-nums ${
                      errorMessage
                        ? "border-[#B91C1C] bg-[#FEF2F2] text-[#7F1D1D]"
                        : isBoxFocused
                          ? "border-2 border-[#0F5132] bg-white text-[#0F172A]"
                          : digit
                            ? "border-[#0F5132]/50 bg-[#E6F4EC]/30 text-[#0F172A]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                    }`}
                  />
                );
              })}
            </View>

            {/* Error Banner (Invalid / Expired / Rate-Limited / Offline) */}
            {errorMessage ? (
              <View
                accessibilityRole="alert"
                className="mt-4 flex-row items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5"
              >
                <AlertCircle size={18} color="#B91C1C" />
                <View className="flex-1">
                  <Text className="text-[13px] leading-[18px] text-[#7F1D1D]">
                    {errorMessage}
                  </Text>
                  {typeof attemptsRemaining === "number" && attemptsRemaining > 0 && (
                    <Text className="text-[12px] font-medium text-[#B91C1C] mt-1 font-mono tabular-nums">
                      {attemptsRemaining} attempt{attemptsRemaining === 1 ? "" : "s"} remaining
                    </Text>
                  )}
                </View>
              </View>
            ) : null}

            {/* Resend Row */}
            <View className="mt-5 flex-row items-center justify-between">
              {secondsLeft > 0 ? (
                <View className="flex-row items-center gap-1.5">
                  <Clock size={15} color="#475569" />
                  <Text className="text-[13px] text-[#475569]">
                    Resend code in{" "}
                    <Text className="font-mono font-semibold text-[#0F172A] tabular-nums">
                      {formattedCountdown}
                    </Text>
                  </Text>
                </View>
              ) : (
                <Pressable
                  onPress={handleResendPress}
                  disabled={isResending || isLoading}
                  accessibilityRole="button"
                  className="flex-row items-center gap-2 min-h-[44px] px-1"
                >
                  {isResending ? (
                    <ActivityIndicator size="small" color="#0F5132" />
                  ) : (
                    <RefreshCw size={15} color="#0F5132" />
                  )}
                  <Text className="text-[14px] font-semibold text-[#0F5132]">
                    {isResending ? "Sending new code..." : "Resend WhatsApp code"}
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Verify CTA */}
            <Pressable
              onPress={handleVerifyPress}
              disabled={isVerifyDisabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: isVerifyDisabled, busy: isLoading }}
              className={`mt-5 h-[52px] rounded-xl flex-row items-center justify-center gap-2 px-5 ${
                isVerifyDisabled
                  ? "bg-[#0F5132]/40"
                  : "bg-[#0F5132] active:bg-[#0B3D26]"
              }`}
            >
              {isLoading ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text className="text-[15px] font-semibold text-white">
                    Verifying Code...
                  </Text>
                </>
              ) : (
                <>
                  <CheckCircle2 size={18} color="#FFFFFF" />
                  <Text className="text-[15px] font-semibold text-white">
                    Verify & Sign In
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};
