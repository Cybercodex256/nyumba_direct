import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
} from "lucide-react";

interface WhatsAppOtpPreviewProps {
  phoneNumber: string;
  resendCooldownSeconds?: number;
  attemptsRemaining?: number;
  isLoading?: boolean;
  isResending?: boolean;
  errorMessage?: string | null;
  onVerify: (otpCode: string) => Promise<void> | void;
  onResend: () => Promise<void> | void;
  onBack: () => void;
}

const OTP_LENGTH = 6;

export const WhatsAppOtpPreview: React.FC<WhatsAppOtpPreviewProps> = ({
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
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    setSecondsLeft(resendCooldownSeconds);
  }, [resendCooldownSeconds]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  const otpCode = digits.join("");
  const isComplete = otpCode.length === OTP_LENGTH && !digits.includes("");
  const isVerifyDisabled = isLoading || isResending || !isComplete;
  const formattedCountdown = `0:${String(secondsLeft).padStart(2, "0")}`;

  const handleDigitChange = (value: string, index: number) => {
    const clean = value.replace(/\D/g, "");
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifyDisabled) return;
    await onVerify(otpCode);
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || isResending || isLoading) return;
    setDigits(Array(OTP_LENGTH).fill(""));
    await onResend();
    setSecondsLeft(resendCooldownSeconds);
    inputRefs.current[0]?.focus();
  };

  return (
    <div className="flex flex-col min-h-full bg-[#F8FAFC]">
      {/* Top App Bar */}
      <div className="flex items-center justify-between px-3 h-14 border-b border-[#E2E8F0] bg-white shrink-0">
        <button
          type="button"
          onClick={onBack}
          disabled={isLoading}
          aria-label="Go back"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
        >
          <ArrowLeft className="w-[22px] h-[22px]" />
        </button>
        <span className="text-[16px] font-semibold text-[#0F172A]">Verify WhatsApp</span>
        <div className="w-11" />
      </div>

      <div className="px-5 pt-6 pb-8 flex-1">
        <h2 className="text-[24px] leading-[30px] font-bold text-[#0F172A] tracking-tight mb-2">
          Enter the 6-digit code
        </h2>
        <div className="flex flex-wrap items-center gap-1.5 mb-6 text-[14px]">
          <span className="text-[#475569]">Sent via WhatsApp to</span>
          <span className="font-semibold text-[#0F172A] font-mono tabular-nums">
            {phoneNumber}
          </span>
          <button
            type="button"
            onClick={onBack}
            className="font-semibold text-[#0F5132] underline hover:text-[#0B3D26]"
          >
            Change
          </button>
        </div>

        <form
          onSubmit={handleVerifySubmit}
          className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm"
        >
          <div className="grid grid-cols-6 gap-2">
            {digits.map((digit, index) => {
              const isBoxFocused = focusedIndex === index;
              return (
                <input
                  key={index}
                  ref={(el) => {
                    inputRefs.current[index] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  value={digit}
                  onChange={(e) => handleDigitChange(e.target.value, index)}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  onFocus={() => setFocusedIndex(index)}
                  maxLength={index === 0 ? OTP_LENGTH : 1}
                  disabled={isLoading || isResending}
                  aria-label={`OTP digit ${index + 1}`}
                  className={`h-14 w-full rounded-xl border text-center text-[22px] font-bold font-mono tabular-nums focus:outline-none transition-colors ${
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
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5"
            >
              <AlertCircle className="w-[18px] h-[18px] text-[#B91C1C] shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-[13px] leading-[18px] text-[#7F1D1D]">{errorMessage}</p>
                {typeof attemptsRemaining === "number" && attemptsRemaining > 0 && (
                  <p className="text-[12px] font-medium text-[#B91C1C] mt-1 font-mono tabular-nums">
                    {attemptsRemaining} attempt{attemptsRemaining === 1 ? "" : "s"} remaining
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Resend Row */}
          <div className="mt-5 flex items-center justify-between min-h-[44px]">
            {secondsLeft > 0 ? (
              <div className="flex items-center gap-1.5 text-[13px] text-[#475569]">
                <Clock className="w-4 h-4" />
                <span>
                  Resend code in{" "}
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                    {formattedCountdown}
                  </span>
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={isResending || isLoading}
                className="flex items-center gap-2 min-h-[44px] px-1 text-[14px] font-semibold text-[#0F5132] hover:text-[#0B3D26]"
              >
                {isResending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>{isResending ? "Sending new code..." : "Resend WhatsApp code"}</span>
              </button>
            )}
          </div>

          {/* Verify CTA */}
          <button
            type="submit"
            disabled={isVerifyDisabled}
            className={`mt-4 w-full h-[52px] rounded-xl flex items-center justify-center gap-2 px-5 text-[15px] font-semibold text-white transition-all whitespace-nowrap ${
              isVerifyDisabled
                ? "bg-[#0F5132]/40 cursor-not-allowed"
                : "bg-[#0F5132] hover:bg-[#0B3D26] active:scale-[0.98]"
            }`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
                <span>Verifying Code...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-[18px] h-[18px]" />
                <span>Verify &amp; Sign In</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
