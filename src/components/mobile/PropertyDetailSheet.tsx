import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Home,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import {
  reverseGeocodeLocation,
  type GeocodedPlace,
} from "../../services/locationService";
import type {
  PropertyCategory,
  PropertyListing,
  PropertySecurityFeature,
  PropertyUtility,
} from "../../types/sprint2";
import type {
  ContactUnlockRecord,
  RollingQuotaSummary,
} from "../../types/sprint4";
import { inferBedroomCount } from "../../utils/tenantDiscovery";
import {
  buildPhoneDialUrl,
  buildWhatsAppDeepLink,
  formatResetCountdown,
} from "../../utils/leadConnection";
import { LeafletMapPreview } from "./LeafletMapPreview";

interface PropertyDetailSheetProps {
  property: PropertyListing;
  isAuthenticated: boolean;
  isSaved: boolean;
  isTogglingSave?: boolean;
  activeUnlock: ContactUnlockRecord | null;
  quotaSummary: RollingQuotaSummary;
  nowMs?: number;
  isUnlocking?: boolean;
  unlockError?: string | null;
  isFullScreen?: boolean;
  onToggleFullScreen?: () => void;
  onToggleSave: (property: PropertyListing) => Promise<void> | void;
  onUnlockContact: (property: PropertyListing) => Promise<void> | void;
  onRequireSignIn: (reason: string) => void;
  onDismissUnlockError?: () => void;
  onBack: () => void;
}

const CATEGORY_LABELS: Record<PropertyCategory, string> = {
  apartment: "Apartment",
  standalone_house: "House",
  muzigo_single_room: "Muzigo",
  hostel: "Hostel",
};

const UTILITY_LABELS: Record<PropertyUtility, string> = {
  independent_yaka: "Independent Yaka",
  shared_yaka: "Shared Yaka",
  nwsc_water: "NWSC Water",
  water_tank: "Backup Tank",
};

const SECURITY_LABELS: Record<PropertySecurityFeature, string> = {
  gate: "Lockable Gate",
  askari: "24/7 Askari",
  perimeter_wall: "Perimeter Wall",
};

function formatUgx(amount: number): string {
  return `UGX ${amount.toLocaleString("en-US")}`;
}

export const PropertyDetailSheet: React.FC<PropertyDetailSheetProps> = ({
  property,
  isAuthenticated,
  isSaved,
  isTogglingSave = false,
  activeUnlock,
  quotaSummary,
  nowMs = Date.now(),
  isUnlocking = false,
  unlockError = null,
  isFullScreen = false,
  onToggleFullScreen,
  onToggleSave,
  onUnlockContact,
  onRequireSignIn,
  onDismissUnlockError,
  onBack,
}) => {
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [resolvedPlace, setResolvedPlace] = useState<GeocodedPlace | null>(
    null
  );
  const [isLoadingPlace, setIsLoadingPlace] = useState(false);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState<string | null>(null);

  useEffect(() => {
    setGalleryIndex(0);
    setAuthPromptReason(null);
  }, [property.id]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingPlace(true);
    void reverseGeocodeLocation(
      property.location.latitude,
      property.location.longitude,
      controller.signal
    )
      .then((place) => setResolvedPlace(place))
      .finally(() => setIsLoadingPlace(false));

    return () => controller.abort();
  }, [property.id, property.location.latitude, property.location.longitude]);

  const photos = property.media ?? [];
  const safeIndex =
    photos.length > 0 ? Math.min(galleryIndex, photos.length - 1) : 0;
  const currentPhoto = photos[safeIndex];
  const beds = inferBedroomCount(property);

  const landlordContact = activeUnlock?.landlordContact;
  const landlordPhone = landlordContact?.phoneNumber ?? null;
  const phoneUrl = landlordPhone ? buildPhoneDialUrl(landlordPhone) : "";
  const whatsappUrl = landlordPhone
    ? buildWhatsAppDeepLink({
        phoneNumber: landlordPhone,
        listingTitle: property.title,
        referenceId: property.id,
        priceUgx: property.priceUgx,
        billingCycle: property.billingCycle,
        parishZone: property.location.parishZone,
      })
    : "";

  const isLimitReached =
    !activeUnlock && quotaSummary.remainingQuota <= 0;
  const resetCountdown = formatResetCountdown(quotaSummary.nextResetAtMs, nowMs);

  const handleSaveTap = () => {
    if (!isAuthenticated) {
      setAuthPromptReason(
        "Sign in with your WhatsApp phone number to save properties to your Wishlist across devices."
      );
      return;
    }
    void onToggleSave(property);
  };

  const handleUnlockTap = () => {
    if (!isAuthenticated) {
      setAuthPromptReason(
        "Sign in via WhatsApp OTP before unlocking verified landlord phone numbers."
      );
      return;
    }
    void onUnlockContact(property);
  };

  const handleCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(
        `${property.location.latitude.toFixed(6)}, ${property.location.longitude.toFixed(6)}`
      );
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // ignore
    }
  };

  const shellClass = isFullScreen
    ? "fixed inset-0 z-50 bg-[#F7F6F2] flex flex-col"
    : "flex flex-col min-h-full bg-[#F7F6F2]";

  return (
    <div className={shellClass}>
      {/* Compact Sticky Top Bar (<=56px) */}
      <div className="sticky top-0 z-20 flex items-center justify-between px-3 h-14 bg-white/95 backdrop-blur-md border-b border-[#E6E4DD] shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to listings"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A]"
        >
          <ArrowLeft className="w-[20px] h-[20px]" />
        </button>

        <span className="text-[14px] font-semibold text-[#0F172A] truncate px-2">
          {property.location.parishZone}, {property.location.district}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleFullScreen && (
            <button
              type="button"
              onClick={onToggleFullScreen}
              aria-label="Toggle full screen"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A]"
            >
              {isFullScreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveTap}
            disabled={isTogglingSave}
            aria-label={isSaved ? "Remove from Saved Wishlist" : "Save to Wishlist"}
            className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition-colors ${
              isSaved
                ? "bg-[#E6F4EC] text-[#0F5132]"
                : "hover:bg-[#F1EFEA] text-[#0F172A]"
            }`}
          >
            <Bookmark
              className="w-[19px] h-[19px]"
              fill={isSaved ? "#0F5132" : "none"}
            />
          </button>
        </div>
      </div>

      {/* Scrollable Property Content */}
      <div className="flex-1 min-h-0 overflow-y-auto thin-scroll">
        <div
          className={`p-4 pb-6 flex flex-col gap-4 ${
            isFullScreen ? "max-w-3xl mx-auto w-full" : ""
          }`}
        >
          {/* Full Photo Gallery */}
          <div className="bg-white border border-[#E6E4DD] rounded-2xl overflow-hidden">
            <div className="relative aspect-[4/3] bg-[#EAE7DF]">
              {currentPhoto && !failedImages[currentPhoto.url] ? (
                <img
                  src={currentPhoto.url}
                  alt={property.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({
                      ...prev,
                      [currentPhoto.url]: true,
                    }))
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0F5132] to-[#1C1B18] text-white p-4 text-center">
                  <Home className="w-8 h-8 mb-2 opacity-90" />
                  <span className="text-[13px] font-semibold">
                    {property.title}
                  </span>
                </div>
              )}

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex((prev) =>
                        prev === 0 ? photos.length - 1 : prev - 1
                      )
                    }
                    aria-label="Previous photo"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex((prev) =>
                        prev === photos.length - 1 ? 0 : prev + 1
                      )
                    }
                    aria-label="Next photo"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {photos.length > 0 && (
                <div className="absolute bottom-2.5 right-2.5 bg-black/70 text-white text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md">
                  {safeIndex + 1}/{photos.length}
                </div>
              )}
            </div>

            {photos.length > 1 && (
              <div className="p-2.5 flex items-center gap-2 overflow-x-auto thin-scroll border-t border-[#E6E4DD]">
                {photos.map((photo, idx) => (
                  <button
                    key={photo.publicId || idx}
                    type="button"
                    onClick={() => setGalleryIndex(idx)}
                    className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                      idx === safeIndex
                        ? "border-[#0F5132]"
                        : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    {!failedImages[photo.url] ? (
                      <img
                        src={photo.url}
                        alt={`Photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [photo.url]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#EAE7DF] flex items-center justify-center text-[10px] font-mono text-[#475569]">
                        #{idx + 1}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Core Pricing, Reference ID & Verified Landlord Indicator */}
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-[21px] font-bold text-[#0F5132] tabular-nums tracking-tight">
                {formatUgx(property.priceUgx)}
                <span className="text-[12px] font-medium text-[#475569]">
                  {" "}
                  / {property.billingCycle === "semester" ? "semester" : "month"}
                </span>
              </div>
              <span className="text-[12px] font-semibold text-[#475569] tabular-nums">
                {beds} {beds === 1 ? "Bed" : "Beds"} ·{" "}
                {CATEGORY_LABELS[property.category]}
              </span>
            </div>

            <h2 className="text-[16px] font-bold text-[#0F172A] leading-[22px]">
              {property.title}
            </h2>

            <div className="flex items-center justify-between gap-2 text-[13px] text-[#475569]">
              <div className="flex items-center gap-1.5 min-w-0">
                <MapPin className="w-4 h-4 text-[#0F5132] shrink-0" />
                <span className="truncate">
                  {property.location.parishZone} · {property.location.district}{" "}
                  District
                </span>
              </div>
              <span className="text-[11px] font-mono text-[#64748B] shrink-0">
                Ref #{property.id}
              </span>
            </div>

            {/* Verified Landlord Indicator */}
            <div className="pt-3 mt-0.5 border-t border-[#E6E4DD] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-[#0F5132]">
                <BadgeCheck className="w-4 h-4 shrink-0" />
                <span>
                  {landlordContact?.fullName
                    ? `${landlordContact.fullName} · Verified Landlord`
                    : "Verified Landlord (NIN & Ownership Checked)"}
                </span>
              </div>
              <ShieldCheck className="w-4 h-4 text-[#0F5132] shrink-0" />
            </div>
          </div>

          {/* Description */}
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4">
            <h3 className="text-[13px] font-bold text-[#0F172A] mb-1.5">
              Description
            </h3>
            <p className="text-[13px] leading-[20px] text-[#475569]">
              {property.description}
            </p>
          </div>

          {/* Utilities & Security (Zero-Pill Grid) */}
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-3">
            <h3 className="text-[13px] font-bold text-[#0F172A]">
              Utilities &amp; Security
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {property.utilities.map((util) => (
                <div
                  key={util}
                  className="flex items-center gap-2 text-[12px] text-[#0F172A]"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#0F5132] shrink-0" />
                  <span>{UTILITY_LABELS[util]}</span>
                </div>
              ))}
              {property.securityFeatures.map((sec) => (
                <div
                  key={sec}
                  className="flex items-center gap-2 text-[12px] text-[#0F172A]"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#0F5132] shrink-0" />
                  <span>{SECURITY_LABELS[sec]}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Neighbourhood Location & Map Preview */}
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-bold text-[#0F172A]">
                Neighbourhood &amp; Map Preview
              </h3>
              <button
                type="button"
                onClick={() => void handleCopyCoords()}
                className="h-8 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] text-[11px] font-mono font-semibold text-[#0F5132] flex items-center gap-1"
              >
                {copiedCoords ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>
                      {property.location.latitude.toFixed(4)},{" "}
                      {property.location.longitude.toFixed(4)}
                    </span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-xl bg-[#F7F6F2] border border-[#E6E4DD] px-3 py-2 text-[12px] text-[#475569]">
              {isLoadingPlace ? (
                <span className="flex items-center gap-1.5 text-[#0F5132] font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Resolving parish location...</span>
                </span>
              ) : resolvedPlace ? (
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-[#0F172A]">
                    {resolvedPlace.name}
                  </span>
                  <span className="text-[11px] text-[#475569]">
                    {resolvedPlace.displayName}
                  </span>
                </div>
              ) : (
                <span>
                  {property.location.parishZone} · {property.location.district}
                </span>
              )}
            </div>

            <LeafletMapPreview
              latitude={property.location.latitude}
              longitude={property.location.longitude}
              readOnly
              heightClassName={isFullScreen ? "h-[280px]" : "h-[195px]"}
            />
          </div>

          {/* Direct Contact & Anti-Scraping Quota Section (US-402) */}
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {activeUnlock ? (
                  <Unlock className="w-4 h-4 text-[#0F5132]" />
                ) : (
                  <Lock className="w-4 h-4 text-[#D97706]" />
                )}
                <h3 className="text-[14px] font-bold text-[#0F172A]">
                  Direct Landlord Contact
                </h3>
              </div>

              <span
                className={`text-[11px] font-mono font-semibold tabular-nums ${
                  quotaSummary.remainingQuota === 0
                    ? "text-[#B91C1C]"
                    : quotaSummary.remainingQuota === 1
                      ? "text-[#D97706]"
                      : "text-[#0F5132]"
                }`}
              >
                {quotaSummary.remainingQuota}/{quotaSummary.dailyLimit} left (24h)
              </span>
            </div>

            {/* Progress bar for daily contact quota */}
            <div className="w-full h-1.5 bg-[#EAE7DF] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  quotaSummary.remainingQuota === 0
                    ? "bg-[#B91C1C]"
                    : quotaSummary.remainingQuota === 1
                      ? "bg-[#D97706]"
                      : "bg-[#0F5132]"
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    (quotaSummary.usedQuota / quotaSummary.dailyLimit) * 100
                  )}%`,
                }}
              />
            </div>

            {unlockError && (
              <div
                role="alert"
                className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 text-[12px] text-[#7F1D1D] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold">{unlockError}</p>
                  {onDismissUnlockError && (
                    <button
                      type="button"
                      onClick={onDismissUnlockError}
                      className="text-[11px] underline mt-1"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
            )}

            {authPromptReason && !isAuthenticated && (
              <div className="bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-xl p-3.5 flex flex-col gap-2.5">
                <div className="flex items-start gap-2 text-[12px] text-[#6E3900]">
                  <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                  <span>{authPromptReason}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRequireSignIn(authPromptReason)}
                    className="h-10 px-3.5 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[12px] font-semibold"
                  >
                    Sign in via WhatsApp OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthPromptReason(null)}
                    className="h-10 px-3 rounded-xl border border-[#D97706]/30 bg-white text-[12px] font-semibold text-[#6E3900]"
                  >
                    Keep Browsing
                  </button>
                </div>
              </div>
            )}

            {activeUnlock ? (
              <div className="flex flex-col gap-3">
                <div className="rounded-xl bg-[#E6F4EC] border border-[#0F5132]/20 p-3 flex items-start justify-between gap-2">
                  <div className="text-[12px] text-[#093622]">
                    <p className="font-bold">
                      Unlocked ·{" "}
                      {landlordContact?.fullName || "Verified Landlord"}
                    </p>
                    <p className="text-[11px] mt-0.5">
                      Re-opening this property within 24 hours does not consume additional daily quota.
                    </p>
                  </div>
                  <Clock className="w-4 h-4 text-[#0F5132] shrink-0 mt-0.5" />
                </div>

                {landlordPhone ? (
                  <>
                    <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E6E4DD]">
                      <span className="text-[13px] font-mono font-bold text-[#0F172A] tabular-nums">
                        {landlordPhone}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyPhone(landlordPhone)}
                        className="h-8 px-2.5 rounded-lg border border-[#E6E4DD] bg-white text-[11px] font-semibold text-[#0F5132] flex items-center gap-1"
                      >
                        {copiedPhone ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <a
                        href={phoneUrl}
                        className="h-12 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <Phone className="w-4 h-4" />
                        <span>Call Landlord</span>
                      </a>

                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-12 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-3 text-[12px] text-[#6E3900]">
                    Contact unlock logged cleanly in Firestore (`contactUnlocks`). Deploy the Firebase Cloud Function `unlockLandlordContact` and configure `VITE_CLOUD_FUNCTIONS_URL` to retrieve protected landlord phone numbers server-side.
                  </div>
                )}
              </div>
            ) : isLimitReached ? (
              <div className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-3.5 flex flex-col gap-1.5">
                <p className="text-[13px] font-bold text-[#6E3900]">
                  Daily Contact Limit Reached ({quotaSummary.dailyLimit}/
                  {quotaSummary.dailyLimit} used)
                </p>
                <p className="text-[12px] leading-[18px] text-[#6E3900]">
                  To protect landlords from broker scraping, you can unlock up to 5 new properties every 24 hours. Next unlock slot opens in{" "}
                  <span className="font-mono font-bold">{resetCountdown}</span>. You can still view properties you already unlocked today.
                </p>
              </div>
            ) : (
              <p className="text-[12px] leading-[18px] text-[#475569]">
                Unlock the landlord&apos;s verified phone number and a pre-filled WhatsApp inquiry for this listing. Re-visiting within 24 hours uses 0 extra quota.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Thumb-Zone Sticky Action Bar */}
      <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur-md border-t border-[#E6E4DD] px-4 py-3 flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={handleSaveTap}
          disabled={isTogglingSave}
          aria-label={isSaved ? "Saved in Wishlist" : "Save property"}
          className={`h-12 px-4 rounded-xl border text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors shrink-0 ${
            isSaved
              ? "bg-[#E6F4EC] border-[#0F5132] text-[#0F5132]"
              : "bg-[#F7F6F2] border-[#E6E4DD] text-[#0F172A] hover:bg-[#F1EFEA]"
          }`}
        >
          <Bookmark
            className="w-4 h-4"
            fill={isSaved ? "#0F5132" : "none"}
          />
          <span>{isSaved ? "Saved" : "Save"}</span>
        </button>

        {activeUnlock && landlordPhone ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 h-12 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Message on WhatsApp</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={handleUnlockTap}
            disabled={isUnlocking || isLimitReached}
            className={`flex-1 h-12 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors ${
              isLimitReached
                ? "bg-[#EAE7DF] text-[#64748B] cursor-not-allowed"
                : "bg-[#0F5132] hover:bg-[#093622] text-white"
            }`}
          >
            {isUnlocking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Checking Quota...</span>
              </>
            ) : isLimitReached ? (
              <span>Daily Limit Reached ({resetCountdown})</span>
            ) : (
              <>
                <Unlock className="w-4 h-4" />
                <span>Unlock Landlord Contact</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
