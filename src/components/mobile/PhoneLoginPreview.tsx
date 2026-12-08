import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);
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
    <div className="flex flex-col justify-between min-h-full bg-[#F7F6F2] px-5 pt-4 pb-6">
      <div>
        {/* Editorial Kampala Property Banner */}
        <div className="relative h-36 rounded-2xl overflow-hidden border border-[#E6E4DD] mb-5 bg-[#093622]">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/kampala_apartment_exterior_1796725280832.jpg"
              alt="Modern residential apartments in Ntinda, Kampala"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#0F5132] to-[#093622] flex items-center justify-center">
              <Building2 className="w-10 h-10 text-white/40" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#093622]/90 via-[#093622]/40 to-transparent" />
          <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/95 flex items-center justify-center shrink-0">
                <Home className="w-[18px] h-[18px] text-[#0F5132]" strokeWidth={2.3} />
              </div>
              <div>
                <div className="text-[15px] font-bold text-white tracking-tight leading-tight">
                  Nyumba Direct
                </div>
                <div className="text-[11px] text-white/80">
                  Kampala · Wakiso · Mukono · Entebbe
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Hero Headline */}
        <h2 className="text-[22px] leading-[28px] font-bold text-[#0F172A] tracking-tight mb-1.5">
          Rent directly from verified Ugandan landlords
        </h2>
        <p className="text-[13.5px] leading-[20px] text-[#475569] mb-5">
          Sign in once with WhatsApp. Your session stays active across visits with zero broker fees.
        </p>

        {/* Primary Auth Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E6E4DD] rounded-2xl p-5"
        >
          <label
            htmlFor="ug-phone-input"
            className="block text-[13px] font-semibold text-[#0F172A] mb-2"
          >
            WhatsApp phone number
          </label>

          {/* Phone Input Field */}
          <div
            className={`flex items-center h-[52px] rounded-xl border px-3.5 transition-colors ${
              activeError
                ? "border-[#B91C1C] bg-[#FEF2F2]/40"
                : isFocused
                  ? "border-[#0F5132] bg-white ring-2 ring-[#0F5132]/15"
                  : "border-[#E6E4DD] bg-[#F7F6F2]"
            }`}
          >
            <div className="flex items-center pr-3 border-r border-[#E6E4DD] mr-3 shrink-0">
              <span className="text-[13px] font-semibold text-[#0F172A] mr-1.5">UG</span>
              <span className="text-[14px] font-semibold text-[#0F5132] font-mono tabular-nums">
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
              className="flex-1 min-w-0 bg-transparent text-[16px] font-semibold text-[#0F172A] placeholder:text-[#94A3B8] font-mono tabular-nums focus:outline-none"
            />

            {rawDigits.length > 0 && !isLoading && (
              <button
                type="button"
                onClick={() => handlePhoneChange("")}
                aria-label="Clear phone number"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#64748B] hover:bg-[#E6E4DD]/60 transition-colors"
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
              className="mt-4 flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3"
            >
              <AlertCircle className="w-[17px] h-[17px] text-[#B91C1C] shrink-0 mt-0.5" />
              <p className="text-[12.5px] leading-[18px] text-[#7F1D1D]">{activeError}</p>
            </div>
          )}

          {/* Submit CTA */}
          <button
            type="submit"
            disabled={isSubmitDisabled}
            className={`mt-5 w-full h-[48px] rounded-xl flex items-center justify-center gap-2 px-5 text-[14px] font-semibold text-white transition-all whitespace-nowrap ${
              isSubmitDisabled
                ? "bg-[#0F5132]/40 cursor-not-allowed"
                : "bg-[#0F5132] hover:bg-[#093622] active:scale-[0.98]"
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
                <span>Continue with WhatsApp</span>
                <ArrowRight className="w-[17px] h-[17px]" />
              </>
            )}
          </button>
        </form>
      </div>

      {/* Hairline Trust Reassurance */}
      <div className="mt-5 pt-4 border-t border-[#E6E4DD] flex items-start gap-2.5 px-1">
        <ShieldCheck className="w-[18px] h-[18px] text-[#0F5132] shrink-0 mt-0.5" />
        <p className="text-[12px] leading-[17px] text-[#475569]">
          One verified account lets you switch anytime between Tenant search and Landlord property management.
        </p>
      </div>
    </div>
  );
};
