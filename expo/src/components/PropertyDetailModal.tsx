import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Home,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from "lucide-react-native";
import {
  reverseGeocodeLocation,
  type GeocodedPlace,
} from "../services/locationService";
import type {
  PropertyCategory,
  PropertyListing,
  PropertySecurityFeature,
  PropertyUtility,
} from "../types/property";
import type {
  ContactUnlockRecord,
  RollingQuotaSummary,
} from "../types/sprint4";
import {
  buildPhoneDialUrl,
  buildWhatsAppDeepLink,
  formatResetCountdown,
} from "../utils/leadConnection";
import { inferBedroomCount } from "../utils/tenantDiscovery";
import { LeafletMapPickerWebView } from "./LeafletMapPickerWebView";

export interface PropertyDetailModalProps {
  property: PropertyListing;
  isAuthenticated: boolean;
  isSaved: boolean;
  isTogglingSave?: boolean;
  activeUnlock: ContactUnlockRecord | null;
  quotaSummary: RollingQuotaSummary;
  nowMs?: number;
  isUnlocking?: boolean;
  unlockError?: string | null;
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

export const PropertyDetailModal: React.FC<PropertyDetailModalProps> = ({
  property,
  isAuthenticated,
  isSaved,
  isTogglingSave = false,
  activeUnlock,
  quotaSummary,
  nowMs = Date.now(),
  isUnlocking = false,
  unlockError = null,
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
  const [authPromptReason, setAuthPromptReason] = useState<string | null>(null);

  useEffect(() => {
    setGalleryIndex(0);
    setAuthPromptReason(null);
    void reverseGeocodeLocation(
      property.location.latitude,
      property.location.longitude
    ).then((place) => setResolvedPlace(place));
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

  const handleOpenExternalUrl = async (url: string, label: string) => {
    if (!url) return;
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert(
          `${label} Unavailable`,
          `Unable to launch ${label} on this device. Contact number: ${landlordPhone}`
        );
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        `${label} Error`,
        `Could not open ${label}. Landlord number: ${landlordPhone}`
      );
    }
  };

  const handleSavePress = () => {
    if (!isAuthenticated) {
      setAuthPromptReason(
        "Sign in via WhatsApp OTP to save properties to your Wishlist."
      );
      return;
    }
    void onToggleSave(property);
  };

  const handleUnlockPress = () => {
    if (!isAuthenticated) {
      setAuthPromptReason(
        "Sign in via WhatsApp OTP before unlocking verified landlord contacts."
      );
      return;
    }
    void onUnlockContact(property);
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F7F6F2]">
      <View className="flex-row items-center justify-between px-3.5 h-14 bg-white border-b border-[#E6E4DD]">
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to discovery feed"
          className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1EFEA]"
        >
          <ArrowLeft size={22} color="#0F172A" />
        </Pressable>

        <Text
          numberOfLines={1}
          className="flex-1 text-center text-[15px] font-semibold text-[#0F172A] px-2"
        >
          {property.location.parishZone}, {property.location.district}
        </Text>

        <Pressable
          onPress={handleSavePress}
          disabled={isTogglingSave}
          accessibilityRole="button"
          accessibilityLabel={
            isSaved ? "Remove from Wishlist" : "Save to Wishlist"
          }
          className={`w-11 h-11 rounded-xl items-center justify-center ${
            isSaved ? "bg-[#E6F4EC]" : "active:bg-[#F1EFEA]"
          }`}
        >
          <Bookmark
            size={20}
            color={isSaved ? "#0F5132" : "#0F172A"}
            fill={isSaved ? "#0F5132" : "none"}
          />
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pt-4 pb-8 gap-4"
      >
        <View className="bg-white border border-[#E6E4DD] rounded-2xl overflow-hidden">
          <View className="relative h-[220px] bg-[#EAE7DF]">
            {currentPhoto && !failedImages[currentPhoto.url] ? (
              <Image
                source={{ uri: currentPhoto.url }}
                resizeMode="cover"
                onError={() =>
                  setFailedImages((prev) => ({
                    ...prev,
                    [currentPhoto.url]: true,
                  }))
                }
                className="w-full h-full"
              />
            ) : (
              <View className="w-full h-full bg-[#0F5132] items-center justify-center p-4">
                <Home size={28} color="#FFFFFF" />
                <Text className="text-[13px] font-semibold text-white mt-2 text-center">
                  {property.title}
                </Text>
              </View>
            )}

            {photos.length > 1 && (
              <>
                <Pressable
                  onPress={() =>
                    setGalleryIndex((prev) =>
                      prev === 0 ? photos.length - 1 : prev - 1
                    )
                  }
                  className="absolute left-2.5 top-[88px] w-11 h-11 rounded-full bg-black/55 items-center justify-center"
                >
                  <ChevronLeft size={20} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  onPress={() =>
                    setGalleryIndex((prev) =>
                      prev === photos.length - 1 ? 0 : prev + 1
                    )
                  }
                  className="absolute right-2.5 top-[88px] w-11 h-11 rounded-full bg-black/55 items-center justify-center"
                >
                  <ChevronRight size={20} color="#FFFFFF" />
                </Pressable>
              </>
            )}

            {photos.length > 0 && (
              <View className="absolute bottom-2.5 right-2.5 bg-black/65 px-2 py-0.5 rounded-md">
                <Text className="text-[11px] font-mono text-white tabular-nums">
                  {safeIndex + 1}/{photos.length}
                </Text>
              </View>
            )}
          </View>

          {photos.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="p-2.5 gap-2 border-t border-[#E6E4DD]"
            >
              {photos.map((photo, idx) => (
                <Pressable
                  key={photo.publicId || idx}
                  onPress={() => setGalleryIndex(idx)}
                  className={`w-16 h-12 rounded-lg overflow-hidden border-2 ${
                    idx === safeIndex
                      ? "border-[#0F5132]"
                      : "border-transparent opacity-70"
                  }`}
                >
                  <Image
                    source={{ uri: photo.url }}
                    resizeMode="cover"
                    className="w-full h-full"
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        <View className="bg-white border border-[#E6E4DD] rounded-2xl p-4 gap-2.5">
          <View className="flex-row items-baseline justify-between gap-2">
            <Text className="text-[20px] font-bold text-[#0F5132] tabular-nums">
              {formatUgx(property.priceUgx)}
              <Text className="text-[12px] font-medium text-[#475569]">
                {" "}
                / {property.billingCycle === "semester" ? "semester" : "month"}
              </Text>
            </Text>
            <Text className="text-[12px] font-semibold text-[#475569] tabular-nums">
              {beds} {beds === 1 ? "Bed" : "Beds"} ·{" "}
              {CATEGORY_LABELS[property.category]}
            </Text>
          </View>

          <Text className="text-[16px] font-bold text-[#0F172A] leading-[22px]">
            {property.title}
          </Text>

          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1.5 flex-1">
              <MapPin size={15} color="#0F5132" />
              <Text className="text-[13px] text-[#475569] flex-1">
                {property.location.parishZone} · {property.location.district}{" "}
                District
              </Text>
            </View>
            <Text className="text-[11px] font-mono text-[#64748B]">
              Ref #{property.id}
            </Text>
          </View>

          <View className="pt-2.5 border-t border-[#E6E4DD] flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2 flex-1">
              <BadgeCheck size={16} color="#0F5132" />
              <Text className="text-[12px] font-semibold text-[#0F5132]">
                {landlordContact?.fullName
                  ? `${landlordContact.fullName} · Verified Landlord`
                  : "Verified Landlord (NIN & Ownership Checked)"}
              </Text>
            </View>
            <ShieldCheck size={16} color="#0F5132" />
          </View>
        </View>

        <View className="bg-white border border-[#E6E4DD] rounded-2xl p-4">
          <Text className="text-[13px] font-bold text-[#0F172A] mb-1.5">
            Description
          </Text>
          <Text className="text-[13px] leading-[20px] text-[#475569]">
            {property.description}
          </Text>
        </View>

        <View className="bg-white border border-[#E6E4DD] rounded-2xl p-4 gap-3">
          <Text className="text-[13px] font-bold text-[#0F172A]">
            Utilities &amp; Security
          </Text>
          <View className="flex-row flex-wrap gap-y-2.5">
            {property.utilities.map((util) => (
              <View key={util} className="w-1/2 flex-row items-center gap-2">
                <CheckCircle2 size={15} color="#0F5132" />
                <Text className="text-[12px] text-[#0F172A]">
                  {UTILITY_LABELS[util]}
                </Text>
              </View>
            ))}
            {property.securityFeatures.map((sec) => (
              <View key={sec} className="w-1/2 flex-row items-center gap-2">
                <CheckCircle2 size={15} color="#0F5132" />
                <Text className="text-[12px] text-[#0F172A]">
                  {SECURITY_LABELS[sec]}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View className="bg-white border border-[#E6E4DD] rounded-2xl p-4 gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-[13px] font-bold text-[#0F172A]">
              Neighbourhood &amp; Map Preview
            </Text>
            <Text className="text-[11px] font-mono font-semibold text-[#0F5132] tabular-nums">
              {property.location.latitude.toFixed(4)},{" "}
              {property.location.longitude.toFixed(4)}
            </Text>
          </View>
          {resolvedPlace ? (
            <View className="rounded-xl bg-[#F7F6F2] border border-[#E6E4DD] p-2.5">
              <Text className="text-[12px] font-semibold text-[#0F172A]">
                {resolvedPlace.name}
              </Text>
              <Text className="text-[11px] text-[#475569] mt-0.5">
                {resolvedPlace.displayName}
              </Text>
            </View>
          ) : null}
          <LeafletMapPickerWebView
            latitude={property.location.latitude}
            longitude={property.location.longitude}
            readOnly
          />
        </View>

        {/* Direct Contact & Daily Quota Card */}
        <View className="bg-white border border-[#E6E4DD] rounded-2xl p-4 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              {activeUnlock ? (
                <Unlock size={16} color="#0F5132" />
              ) : (
                <Lock size={16} color="#D97706" />
              )}
              <Text className="text-[14px] font-bold text-[#0F172A]">
                Direct Landlord Contact
              </Text>
            </View>
            <Text className="text-[11px] font-mono font-semibold text-[#0F5132] tabular-nums">
              {quotaSummary.remainingQuota}/{quotaSummary.dailyLimit} left (24h)
            </Text>
          </View>

          {unlockError ? (
            <View className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 flex-row items-start gap-2">
              <AlertCircle size={16} color="#B91C1C" />
              <View className="flex-1">
                <Text className="text-[12px] font-semibold text-[#7F1D1D]">
                  {unlockError}
                </Text>
                {onDismissUnlockError && (
                  <Pressable onPress={onDismissUnlockError}>
                    <Text className="text-[11px] text-[#B91C1C] underline mt-1">
                      Dismiss
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          ) : null}

          {authPromptReason && !isAuthenticated ? (
            <View className="bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-xl p-3.5 gap-2.5">
              <View className="flex-row items-start gap-2">
                <ShieldAlert size={16} color="#D97706" />
                <Text className="flex-1 text-[12px] text-[#6E3900]">
                  {authPromptReason}
                </Text>
              </View>
              <Pressable
                onPress={() => onRequireSignIn(authPromptReason)}
                className="h-11 rounded-xl bg-[#0F5132] items-center justify-center"
              >
                <Text className="text-[12px] font-semibold text-white">
                  Sign in via WhatsApp OTP
                </Text>
              </Pressable>
            </View>
          ) : null}

          {activeUnlock ? (
            <View className="gap-3">
              <View className="rounded-xl bg-[#E6F4EC] border border-[#0F5132]/20 p-3 flex-row items-start justify-between gap-2">
                <View className="flex-1">
                  <Text className="text-[12px] font-bold text-[#093622]">
                    Unlocked ·{" "}
                    {landlordContact?.fullName || "Verified Landlord"}
                  </Text>
                  <Text className="text-[11px] text-[#093622] mt-0.5">
                    Re-opening this property within 24 hours does not consume extra quota.
                  </Text>
                </View>
                <Clock size={16} color="#0F5132" />
              </View>

              {landlordPhone ? (
                <View className="flex-row gap-2.5">
                  <Pressable
                    onPress={() =>
                      void handleOpenExternalUrl(phoneUrl, "Phone Dialer")
                    }
                    className="flex-1 h-12 rounded-xl bg-[#0F5132] flex-row items-center justify-center gap-2"
                  >
                    <Phone size={16} color="#FFFFFF" />
                    <Text className="text-[13px] font-semibold text-white">
                      Call Landlord
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      void handleOpenExternalUrl(whatsappUrl, "WhatsApp")
                    }
                    className="flex-1 h-12 rounded-xl bg-[#16A34A] flex-row items-center justify-center gap-2"
                  >
                    <MessageCircle size={16} color="#FFFFFF" />
                    <Text className="text-[13px] font-semibold text-white">
                      WhatsApp
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-3">
                  <Text className="text-[12px] text-[#6E3900]">
                    Contact unlock logged cleanly in Firestore. Deploy `unlockLandlordContact` Cloud Function and set `EXPO_PUBLIC_CLOUD_FUNCTIONS_URL` to retrieve landlord numbers server-side.
                  </Text>
                </View>
              )}
            </View>
          ) : isLimitReached ? (
            <View className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-3.5 gap-1">
              <Text className="text-[13px] font-bold text-[#6E3900]">
                Daily Contact Limit Reached ({quotaSummary.dailyLimit}/
                {quotaSummary.dailyLimit} used)
              </Text>
              <Text className="text-[12px] leading-[18px] text-[#6E3900]">
                Next unlock available in {resetCountdown}. Already-unlocked contacts remain accessible.
              </Text>
            </View>
          ) : (
            <Text className="text-[12px] leading-[18px] text-[#475569]">
              Unlock the landlord&apos;s verified phone number and pre-filled WhatsApp inquiry. Re-opening within 24h charges 0 extra quota.
            </Text>
          )}
        </View>
      </ScrollView>

      {/* Bottom Sticky Action Bar */}
      <View className="bg-white border-t border-[#E6E4DD] px-4 py-3 flex-row items-center gap-2.5">
        <Pressable
          onPress={handleSavePress}
          disabled={isTogglingSave}
          className={`h-12 px-4 rounded-xl border flex-row items-center justify-center gap-2 ${
            isSaved
              ? "bg-[#E6F4EC] border-[#0F5132]"
              : "bg-[#F7F6F2] border-[#E6E4DD]"
          }`}
        >
          <Bookmark
            size={16}
            color={isSaved ? "#0F5132" : "#0F172A"}
            fill={isSaved ? "#0F5132" : "none"}
          />
          <Text
            className={`text-[13px] font-semibold ${
              isSaved ? "text-[#0F5132]" : "text-[#0F172A]"
            }`}
          >
            {isSaved ? "Saved" : "Save"}
          </Text>
        </Pressable>

        {activeUnlock && landlordPhone ? (
          <Pressable
            onPress={() => void handleOpenExternalUrl(whatsappUrl, "WhatsApp")}
            className="flex-1 h-12 rounded-xl bg-[#0F5132] flex-row items-center justify-center gap-2"
          >
            <MessageCircle size={16} color="#FFFFFF" />
            <Text className="text-[13px] font-semibold text-white">
              Message on WhatsApp
            </Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={handleUnlockPress}
            disabled={isUnlocking || isLimitReached}
            className={`flex-1 h-12 rounded-xl flex-row items-center justify-center gap-2 ${
              isLimitReached ? "bg-[#EAE7DF]" : "bg-[#0F5132]"
            }`}
          >
            {isUnlocking ? (
              <>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text className="text-[13px] font-semibold text-white">
                  Checking Quota...
                </Text>
              </>
            ) : isLimitReached ? (
              <Text className="text-[13px] font-semibold text-[#64748B]">
                Daily Limit Reached ({resetCountdown})
              </Text>
            ) : (
              <>
                <Unlock size={16} color="#FFFFFF" />
                <Text className="text-[13px] font-semibold text-white">
                  Unlock Landlord Contact
                </Text>
              </>
            )}
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
};
