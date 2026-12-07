import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Home,
  Loader2,
  MessageCircle,
  ShieldCheck,
  X,
} from "lucide-react";

interface PhoneLoginPreviewProps {
  initialPhone?: string;
  isLoading?: boolean;
  errorMessage?: string | null;
  onDismissError?: () => void;
  onSubmit: (e164Phone: string) => Promise<void> | void;
}

function formatLocalUgandanPhone(digits: string): string {
  const clean = digits.replace(/\D/g, "").replace(/^256/, "").replace(/^0/, "").slice(0, 9);
  if (clean.length <= 3) return clean;
  if (clean.length <= 6) return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  return `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6, 9)}`;
}

export const PhoneLoginPreview: React.FC<PhoneLoginPreviewProps> = ({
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
  const isValidUgandanMobile = useMemo(() => /^(7|3|4)\d{8}$/.test(rawDigits), [rawDigits]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
    <div className="flex flex-col justify-between min-h-full bg-[#F8FAFC] px-5 pt-6 pb-8">
      <div>
        {/* Brand Lockup */}
        <div className="flex items-center gap-3 mb-8">
          <div className="w-11 h-11 rounded-xl bg-[#0F5132] flex items-center justify-center shrink-0">
            <Home className="w-[22px] h-[22px] text-white" strokeWidth={2.2} />
          </div>
          <div>
            <div className="text-[18px] font-bold text-[#0F172A] tracking-tight leading-tight">
              Nyumba Direct
            </div>
            <div className="text-[12px] text-[#475569] mt-0.5">
              Kampala · Wakiso · Mukono · Entebbe
            </div>
          </div>
        </div>

        {/* Hero Headline */}
        <h2 className="text-[24px] leading-[30px] font-bold text-[#0F172A] tracking-tight mb-2">
          Find your next home directly from verified landlords
        </h2>
        <p className="text-[14px] leading-[21px] text-[#475569] mb-6">
          Sign in or create an account with your WhatsApp number. Zero broker fees, ever.
        </p>

        {/* Primary Auth Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm"
        >
          <label
            htmlFor="ug-phone-input"
            className="block text-[14px] font-semibold text-[#0F172A] mb-2"
          >
            WhatsApp phone number
          </label>

          {/* Phone Input Field */}
          <div
            className={`flex items-center h-[54px] rounded-xl border px-3.5 transition-colors ${
              activeError
                ? "border-[#B91C1C] bg-[#FEF2F2]/40"
                : isFocused
                  ? "border-[#0F5132] bg-white ring-2 ring-[#0F5132]/15"
                  : "border-[#E2E8F0] bg-[#F8FAFC]"
            }`}
          >
            <div className="flex items-center pr-3 border-r border-[#E2E8F0] mr-3 shrink-0">
              <span className="text-[14px] font-semibold text-[#0F172A] mr-1.5">UG</span>
              <span className="text-[15px] font-semibold text-[#0F5132] font-mono tabular-nums">
                +256
              </span>
            </div>

            <input
              id="ug-phone-input"
              type="tel"
              inputMode="numeric"
              value={formattedDisplay}
              onChange={(e) => handlePhoneChange(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="770 123 456"
              disabled={isLoading}
              maxLength={11}
              className="flex-1 min-w-0 bg-transparent text-[17px] font-semibold text-[#0F172A] placeholder:text-[#94A3B8] font-mono tabular-nums focus:outline-none"
            />

            {rawDigits.length > 0 && !isLoading && (
              <button
                type="button"
                onClick={() => handlePhoneChange("")}
                aria-label="Clear phone number"
                className="w-8 h-8 flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-200/60 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-[12px] text-[#475569] mt-2">
            Use an active MTN or Airtel Uganda WhatsApp number.
          </p>

          {/* Inline Error Banner */}
          {activeError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5"
            >
              <AlertCircle className="w-[18px] h-[18px] text-[#B91C1C] shrink-0 mt-0.5" />
              <p className="text-[13px] leading-[18px] text-[#7F1D1D]">{activeError}</p>
            </div>
          )}

          {/* Submit CTA */}
          <button
            type="submit"
            disabled={isSubmitDisabled}
            className={`mt-5 w-full h-[52px] rounded-xl flex items-center justify-center gap-2.5 px-5 text-[15px] font-semibold text-white transition-all whitespace-nowrap ${
              isSubmitDisabled
                ? "bg-[#0F5132]/40 cursor-not-allowed"
                : "bg-[#0F5132] hover:bg-[#0B3D26] active:scale-[0.98]"
            }`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
                <span>Sending WhatsApp Code...</span>
              </>
            ) : (
              <>
                <MessageCircle className="w-[18px] h-[18px]" />
                <span>Send WhatsApp OTP</span>
                <ArrowRight className="w-[18px] h-[18px]" />
              </>
            )}
          </button>
        </form>
      </div>

      {/* Trust & Privacy Reassurance Footer */}
      <div className="mt-8 bg-[#E6F4EC] border border-[#BBF7D0] rounded-2xl p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" />
        <div>
          <p className="text-[13px] font-semibold text-[#0F5132] mb-0.5">
            One account for Tenants &amp; Landlords
          </p>
          <p className="text-[12px] leading-[18px] text-[#0F5132]/85">
            We send a 6-digit verification code directly to your WhatsApp. Switch between searching and listing properties anytime.
          </p>
        </div>
      </div>
    </div>
  );
};
