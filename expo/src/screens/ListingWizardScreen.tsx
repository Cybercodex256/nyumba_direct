import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Droplets,
  Home,
  MapPin,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Zap,
} from "lucide-react-native";
import { LeafletMapPickerWebView } from "../components/LeafletMapPickerWebView";
import {
  reverseGeocodeLocation,
  searchUgandaLocations,
  type GeocodedPlace,
} from "../services/locationService";
import {
  UGANDA_DISTRICT_COORDS,
  isWithinUgandaBounds,
  type BillingCycle,
  type PropertyCategory,
  type PropertyDistrict,
  type PropertyListing,
  type PropertyMediaItem,
  type PropertyPhotoDraft,
  type PropertySecurityFeature,
  type PropertyUtility,
  type PropertyWizardInput,
} from "../types/property";

export interface ListingWizardScreenProps {
  landlordId: string;
  initialListing?: PropertyListing | null;
  isSubmitting?: boolean;
  onPickAndCompressPhotos: (maxRemaining: number) => Promise<PropertyPhotoDraft[]>;
  onUploadSinglePhoto: (
    photo: PropertyPhotoDraft,
    propertyKey: string,
    index: number
  ) => Promise<PropertyMediaItem>;
  onSubmitListing: (
    input: PropertyWizardInput,
    editingPropertyId?: string
  ) => Promise<void> | void;
  onBack: () => void;
}

const CATEGORIES: Array<{ id: PropertyCategory; label: string }> = [
  { id: "apartment", label: "Apartment" },
  { id: "standalone_house", label: "Standalone House" },
  { id: "muzigo_single_room", label: "Muzigo / Room" },
  { id: "hostel", label: "Hostel" },
];

const UTILITIES: Array<{ id: PropertyUtility; label: string }> = [
  { id: "independent_yaka", label: "Independent Yaka" },
  { id: "shared_yaka", label: "Shared Yaka" },
  { id: "nwsc_water", label: "NWSC Water" },
  { id: "water_tank", label: "Water Tank" },
];

const SECURITY_OPTIONS: Array<{ id: PropertySecurityFeature; label: string }> = [
  { id: "gate", label: "Lockable Gate" },
  { id: "askari", label: "24/7 Askari" },
  { id: "perimeter_wall", label: "Perimeter Wall" },
];

const DISTRICTS: PropertyDistrict[] = ["Kampala", "Wakiso", "Mukono", "Entebbe"];
const STEP_LABELS = ["Basics", "Amenities", "Photos", "Map Pin"];

export const ListingWizardScreen: React.FC<ListingWizardScreenProps> = ({
  landlordId,
  initialListing = null,
  isSubmitting = false,
  onPickAndCompressPhotos,
  onUploadSinglePhoto,
  onSubmitListing,
  onBack,
}) => {
  const isEditing = Boolean(initialListing);
  const [step, setStep] = useState<number>(0);

  // Step 1: Basics
  const [title, setTitle] = useState(initialListing?.title ?? "");
  const [description, setDescription] = useState(initialListing?.description ?? "");
  const [category, setCategory] = useState<PropertyCategory>(
    initialListing?.category ?? "apartment"
  );
  const [priceText, setPriceText] = useState(
    initialListing?.priceUgx ? String(initialListing.priceUgx) : ""
  );
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    initialListing?.billingCycle ?? "monthly"
  );

  // Step 2: Utilities & Security
  const [utilities, setUtilities] = useState<PropertyUtility[]>(
    initialListing?.utilities ?? ["independent_yaka", "nwsc_water"]
  );
  const [securityFeatures, setSecurityFeatures] = useState<PropertySecurityFeature[]>(
    initialListing?.securityFeatures ?? ["gate", "perimeter_wall"]
  );

  // Step 3: Photos (min 3 compressed)
  const [photos, setPhotos] = useState<PropertyPhotoDraft[]>(() =>
    (initialListing?.media ?? []).map((m, idx) => ({
      id: `existing_${idx}`,
      uri: m.url,
      fileName: `photo_${idx + 1}.jpg`,
      mimeType: "image/jpeg",
      width: m.width,
      height: m.height,
      uploadStatus: "uploaded",
      cloudinaryUrl: m.url,
      cloudinaryPublicId: m.publicId,
    }))
  );
  const [isPickingPhotos, setIsPickingPhotos] = useState(false);

  // Step 4: Location Pin
  const [district, setDistrict] = useState<PropertyDistrict>(
    initialListing?.location.district ?? "Kampala"
  );
  const [parishZone, setParishZone] = useState(
    initialListing?.location.parishZone ?? ""
  );
  const [latitude, setLatitude] = useState(
    initialListing?.location.latitude ?? UGANDA_DISTRICT_COORDS.Kampala.latitude
  );
  const [longitude, setLongitude] = useState(
    initialListing?.location.longitude ?? UGANDA_DISTRICT_COORDS.Kampala.longitude
  );

  const [stepError, setStepError] = useState<string | null>(null);
  const [isPublishingLocal, setIsPublishingLocal] = useState(false);

  const [locationQuery, setLocationQuery] = useState("");
  const [placeMatches, setPlaceMatches] = useState<GeocodedPlace[]>([]);
  const [isSearchingPlace, setIsSearchingPlace] = useState(false);
  const [resolvedPinPlace, setResolvedPinPlace] = useState<GeocodedPlace | null>(
    null
  );

  const propertyUploadKey = useMemo(
    () => initialListing?.id || `draft_${landlordId}_${Date.now()}`,
    [initialListing?.id, landlordId]
  );

  const numericPrice = Number(priceText.replace(/\D/g, "")) || 0;
  const formattedUgx = numericPrice > 0 ? `UGX ${numericPrice.toLocaleString("en-US")}` : "";
  const busyPublishing = isSubmitting || isPublishingLocal;

  const toggleUtility = (id: PropertyUtility) => {
    setUtilities((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSecurity = (id: PropertySecurityFeature) => {
    setSecurityFeatures((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDistrictSelect = (nextDistrict: PropertyDistrict) => {
    setDistrict(nextDistrict);
    const center = UGANDA_DISTRICT_COORDS[nextDistrict];
    setLatitude(center.latitude);
    setLongitude(center.longitude);
  };

  const handleLookupLocation = async () => {
    const q = locationQuery.trim();
    if (q.length < 2) return;
    setIsSearchingPlace(true);
    try {
      const results = await searchUgandaLocations(q);
      setPlaceMatches(results);
    } catch {
      setPlaceMatches([]);
    } finally {
      setIsSearchingPlace(false);
    }
  };

  const handleMapCoordinatesPicked = async (coords: {
    latitude: number;
    longitude: number;
  }) => {
    setLatitude(coords.latitude);
    setLongitude(coords.longitude);
    const resolved = await reverseGeocodeLocation(
      coords.latitude,
      coords.longitude
    );
    setResolvedPinPlace(resolved);
    if (!parishZone.trim() || resolved.source === "nominatim") {
      setParishZone(resolved.parishZone);
    }
    if (resolved.matchedDistrict) {
      setDistrict(resolved.matchedDistrict);
    }
  };

  const handleAddPhotos = async () => {
    if (isPickingPhotos || busyPublishing) return;
    setStepError(null);
    setIsPickingPhotos(true);
    try {
      const remaining = Math.max(0, 8 - photos.length);
      const picked = await onPickAndCompressPhotos(remaining);
      if (picked.length > 0) {
        setPhotos((prev) => [...prev, ...picked]);
      }
    } catch (err) {
      setStepError(
        err instanceof Error ? err.message : "Could not load photos."
      );
    } finally {
      setIsPickingPhotos(false);
    }
  };

  const handleRemovePhoto = (id: string) => {
    if (busyPublishing) return;
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const uploadSingleDraft = async (
    draft: PropertyPhotoDraft,
    index: number
  ): Promise<PropertyMediaItem | null> => {
    if (draft.uploadStatus === "uploaded" && draft.cloudinaryUrl) {
      return {
        url: draft.cloudinaryUrl,
        publicId: draft.cloudinaryPublicId || `photo_${index + 1}`,
        width: draft.width,
        height: draft.height,
      };
    }

    setPhotos((prev) =>
      prev.map((p) =>
        p.id === draft.id ? { ...p, uploadStatus: "uploading", errorMessage: undefined } : p
      )
    );

    try {
      const uploaded = await onUploadSinglePhoto(draft, propertyUploadKey, index);
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === draft.id
            ? {
                ...p,
                uploadStatus: "uploaded",
                cloudinaryUrl: uploaded.url,
                cloudinaryPublicId: uploaded.publicId,
              }
            : p
        )
      );
      return uploaded;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Network error while uploading photo.";
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === draft.id ? { ...p, uploadStatus: "error", errorMessage: msg } : p
        )
      );
      return null;
    }
  };

  const validateStep = (targetStep: number): boolean => {
    setStepError(null);
    if (targetStep === 0) {
      if (title.trim().length < 5) {
        setStepError("Enter a clear property title (at least 5 characters).");
        return false;
      }
      if (numericPrice < 50000) {
        setStepError("Enter a valid UGX rent price (minimum UGX 50,000).");
        return false;
      }
      if (numericPrice > 500000000) {
        setStepError("Enter a realistic UGX rent price (maximum UGX 500,000,000).");
        return false;
      }
      if (description.trim().length < 15) {
        setStepError("Add a short description (at least 15 characters) for tenants.");
        return false;
      }
    }
    if (targetStep === 1) {
      if (utilities.length === 0) {
        setStepError("Select at least one utility setup (Yaka or Water).");
        return false;
      }
    }
    if (targetStep === 2) {
      if (photos.length < 3) {
        setStepError(
          `Add at least 3 compressed photos before continuing (${photos.length}/3 added).`
        );
        return false;
      }
    }
    if (targetStep === 3) {
      if (parishZone.trim().length < 2) {
        setStepError("Enter the parish or zone (e.g. Ntinda, Kisaasi, Kira).");
        return false;
      }
      if (!isWithinUgandaBounds(latitude, longitude)) {
        setStepError("Pin location must fall within Uganda boundaries.");
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((prev) => Math.min(3, prev + 1));
  };

  const handlePublish = async () => {
    if (busyPublishing) return;
    if (!validateStep(0)) {
      setStep(0);
      return;
    }
    if (!validateStep(1)) {
      setStep(1);
      return;
    }
    if (!validateStep(2)) {
      setStep(2);
      return;
    }
    if (!validateStep(3)) return;

    setIsPublishingLocal(true);
    setStepError(null);

    try {
      const uploadedMedia: PropertyMediaItem[] = [];
      for (let i = 0; i < photos.length; i++) {
        const result = await uploadSingleDraft(photos[i], i);
        if (!result) {
          setStep(2);
          setStepError(
            "One or more photos failed to upload on this connection. Tap Retry on failed photos."
          );
          return;
        }
        uploadedMedia.push(result);
      }

      await onSubmitListing(
        {
          title: title.trim(),
          description: description.trim(),
          category,
          priceUgx: numericPrice,
          billingCycle,
          utilities,
          securityFeatures,
          location: {
            latitude,
            longitude,
            parishZone: parishZone.trim(),
            district,
          },
          media: uploadedMedia,
        },
        initialListing?.id
      );
    } catch (err) {
      setStepError(
        err instanceof Error ? err.message : "Could not save property listing."
      );
    } finally {
      setIsPublishingLocal(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F7F6F2]">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Top App Bar */}
        <View className="flex-row items-center justify-between px-4 h-14 bg-white border-b border-[#E6E4DD]">
          <Pressable
            onPress={() => (step > 0 ? setStep((s) => s - 1) : onBack())}
            disabled={busyPublishing}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1EFEA]"
          >
            <ArrowLeft size={22} color="#0F172A" />
          </Pressable>
          <Text className="text-[16px] font-semibold text-[#0F172A]">
            {isEditing ? "Edit Property" : "List a Property"}
          </Text>
          <Text className="text-[12px] font-mono font-semibold text-[#0F5132] tabular-nums pr-2">
            {step + 1}/4
          </Text>
        </View>

        {/* Step Progress Strip */}
        <View className="bg-white border-b border-[#E6E4DD] px-5 py-3">
          <View className="flex-row items-center justify-between gap-2">
            {STEP_LABELS.map((label, idx) => {
              const active = idx === step;
              const completed = idx < step;
              return (
                <View key={label} className="flex-1 items-center">
                  <View
                    className={`h-1.5 w-full rounded-full mb-1.5 ${
                      active || completed ? "bg-[#0F5132]" : "bg-[#E6E4DD]"
                    }`}
                  />
                  <Text
                    numberOfLines={1}
                    className={`text-[11px] font-semibold ${
                      active
                        ? "text-[#0F5132]"
                        : completed
                          ? "text-[#0F172A]"
                          : "text-[#64748B]"
                    }`}
                  >
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pt-5 pb-10"
          keyboardShouldPersistTaps="handled"
        >
          {/* STEP 1: BASICS */}
          {step === 0 && (
            <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5 gap-4">
              <View>
                <Text className="text-[13px] font-semibold text-[#0F172A] mb-1.5">
                  Property category
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {CATEGORIES.map((item) => {
                    const selected = item.id === category;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => {
                          setCategory(item.id);
                          if (item.id === "hostel") setBillingCycle("semester");
                        }}
                        className={`h-10 px-3.5 rounded-xl border flex-row items-center gap-1.5 ${
                          selected
                            ? "bg-[#0F5132] border-[#0F5132]"
                            : "bg-[#F7F6F2] border-[#E6E4DD]"
                        }`}
                      >
                        <Building2
                          size={14}
                          color={selected ? "#FFFFFF" : "#475569"}
                        />
                        <Text
                          className={`text-[12px] font-semibold ${
                            selected ? "text-white" : "text-[#0F172A]"
                          }`}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text className="text-[13px] font-semibold text-[#0F172A] mb-1.5">
                  Listing title
                </Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g. Spacious 2-Bedroom Apartment in Ntinda"
                  placeholderTextColor="#94A3B8"
                  className="h-12 px-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[14px] text-[#0F172A]"
                />
              </View>

              <View>
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text className="text-[13px] font-semibold text-[#0F172A]">
                    Rent price (UGX)
                  </Text>
                  {formattedUgx ? (
                    <Text className="text-[12px] font-mono font-semibold text-[#0F5132] tabular-nums">
                      {formattedUgx}
                    </Text>
                  ) : null}
                </View>
                <TextInput
                  value={priceText}
                  onChangeText={(t) => setPriceText(t.replace(/\D/g, ""))}
                  placeholder="850000"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  className="h-12 px-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[16px] font-mono font-semibold text-[#0F172A]"
                />
              </View>

              <View>
                <Text className="text-[13px] font-semibold text-[#0F172A] mb-1.5">
                  Billing cycle
                </Text>
                <View className="flex-row bg-[#EAE7DF] rounded-xl p-1 gap-1">
                  {(["monthly", "semester"] as const).map((cycle) => (
                    <Pressable
                      key={cycle}
                      onPress={() => setBillingCycle(cycle)}
                      className={`flex-1 h-10 rounded-lg items-center justify-center ${
                        billingCycle === cycle ? "bg-[#0F5132]" : ""
                      }`}
                    >
                      <Text
                        className={`text-[13px] font-semibold ${
                          billingCycle === cycle ? "text-white" : "text-[#475569]"
                        }`}
                      >
                        {cycle === "monthly" ? "Monthly" : "Per Semester"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View>
                <Text className="text-[13px] font-semibold text-[#0F172A] mb-1.5">
                  Description & house rules
                </Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Describe rooms, tarmac access, parking, and deposit terms..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  className="min-h-[96px] p-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[14px] text-[#0F172A]"
                />
              </View>
            </View>
          )}

          {/* STEP 2: UTILITIES & SECURITY */}
          {step === 1 && (
            <View className="gap-4">
              <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
                <View className="flex-row items-center gap-2 mb-3">
                  <Zap size={18} color="#0F5132" />
                  <Text className="text-[15px] font-bold text-[#0F172A]">
                    Power &amp; Water Utilities
                  </Text>
                </View>
                <View className="gap-2.5">
                  {UTILITIES.map((item) => {
                    const selected = utilities.includes(item.id);
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => toggleUtility(item.id)}
                        className={`h-12 px-4 rounded-xl border flex-row items-center justify-between ${
                          selected
                            ? "bg-[#E6F4EC] border-[#0F5132]"
                            : "bg-[#F7F6F2] border-[#E6E4DD]"
                        }`}
                      >
                        <View className="flex-row items-center gap-2.5">
                          <Droplets
                            size={16}
                            color={selected ? "#0F5132" : "#475569"}
                          />
                          <Text
                            className={`text-[14px] font-semibold ${
                              selected ? "text-[#0F5132]" : "text-[#0F172A]"
                            }`}
                          >
                            {item.label}
                          </Text>
                        </View>
                        {selected && <Check size={17} color="#0F5132" />}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
                <View className="flex-row items-center gap-2 mb-3">
                  <Shield size={18} color="#D97706" />
                  <Text className="text-[15px] font-bold text-[#0F172A]">
                    Compound Security
                  </Text>
                </View>
                <View className="gap-2.5">
                  {SECURITY_OPTIONS.map((item) => {
                    const selected = securityFeatures.includes(item.id);
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => toggleSecurity(item.id)}
                        className={`h-12 px-4 rounded-xl border flex-row items-center justify-between ${
                          selected
                            ? "bg-[#E6F4EC] border-[#0F5132]"
                            : "bg-[#F7F6F2] border-[#E6E4DD]"
                        }`}
                      >
                        <Text
                          className={`text-[14px] font-semibold ${
                            selected ? "text-[#0F5132]" : "text-[#0F172A]"
                          }`}
                        >
                          {item.label}
                        </Text>
                        {selected && <Check size={17} color="#0F5132" />}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          )}

          {/* STEP 3: COMPRESSED PHOTOS (MIN 3) */}
          {step === 2 && (
            <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5">
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-[15px] font-bold text-[#0F172A]">
                  Property Photos
                </Text>
                <Text
                  className={`text-[12px] font-mono font-semibold tabular-nums ${
                    photos.length >= 3 ? "text-[#0F5132]" : "text-[#D97706]"
                  }`}
                >
                  {photos.length}/3 minimum
                </Text>
              </View>
              <Text className="text-[13px] leading-[19px] text-[#475569] mb-4">
                Photos are compressed automatically to save mobile data before uploading to Cloudinary.
              </Text>

              <Pressable
                onPress={handleAddPhotos}
                disabled={isPickingPhotos || busyPublishing || photos.length >= 8}
                className="border-2 border-dashed border-[#0F5132]/40 bg-[#E6F4EC]/40 rounded-2xl p-4 flex-row items-center justify-center gap-2.5 mb-4"
              >
                {isPickingPhotos ? (
                  <ActivityIndicator size="small" color="#0F5132" />
                ) : (
                  <Camera size={20} color="#0F5132" />
                )}
                <Text className="text-[14px] font-semibold text-[#0F5132]">
                  {isPickingPhotos
                    ? "Compressing photos..."
                    : "Select & Compress Photos"}
                </Text>
              </Pressable>

              <View className="gap-2.5">
                {photos.map((photo, index) => (
                  <View
                    key={photo.id}
                    className="border border-[#E6E4DD] rounded-xl p-2.5 flex-row items-center gap-3 bg-[#F7F6F2]"
                  >
                    <Image
                      source={{ uri: photo.uri }}
                      className="w-14 h-14 rounded-lg bg-[#EAE7DF]"
                    />
                    <View className="flex-1">
                      <Text
                        numberOfLines={1}
                        className="text-[13px] font-semibold text-[#0F172A]"
                      >
                        Photo {index + 1} · {photo.fileName}
                      </Text>
                      <Text className="text-[11px] text-[#475569] mt-0.5">
                        {photo.uploadStatus === "uploaded"
                          ? "Uploaded to Cloudinary"
                          : photo.uploadStatus === "uploading"
                            ? "Uploading..."
                            : photo.uploadStatus === "error"
                              ? photo.errorMessage || "Upload failed"
                              : "Compressed JPEG ready"}
                      </Text>
                    </View>

                    {photo.uploadStatus === "error" ? (
                      <Pressable
                        onPress={() => uploadSingleDraft(photo, index)}
                        className="px-2.5 h-9 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex-row items-center gap-1"
                      >
                        <RefreshCw size={14} color="#B91C1C" />
                        <Text className="text-[11px] font-semibold text-[#B91C1C]">
                          Retry
                        </Text>
                      </Pressable>
                    ) : photo.uploadStatus === "uploaded" ? (
                      <CheckCircle2 size={18} color="#0F5132" />
                    ) : null}

                    <Pressable
                      onPress={() => handleRemovePhoto(photo.id)}
                      disabled={busyPublishing}
                      hitSlop={8}
                      className="w-9 h-9 items-center justify-center"
                    >
                      <Trash2 size={16} color="#B91C1C" />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* STEP 4: INTERACTIVE LEAFLET MAP PIN */}
          {step === 3 && (
            <View className="bg-white border border-[#E6E4DD] rounded-2xl p-5 gap-4">
              <View>
                <Text className="text-[13px] font-semibold text-[#0F172A] mb-1.5">
                  Search Location in Uganda (Fetch Lat, Long &amp; Name)
                </Text>
                <View className="flex-row items-center gap-2">
                  <View className="flex-1 flex-row items-center h-11 px-3 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2]">
                    <Search size={15} color="#64748B" />
                    <TextInput
                      value={locationQuery}
                      onChangeText={setLocationQuery}
                      placeholder="e.g. Ntinda, Najjera, Kololo, Entebbe..."
                      placeholderTextColor="#94A3B8"
                      className="flex-1 ml-2 text-[13px] text-[#0F172A]"
                    />
                  </View>
                  <Pressable
                    onPress={() => void handleLookupLocation()}
                    disabled={isSearchingPlace || locationQuery.trim().length < 2}
                    className="h-11 px-3.5 rounded-xl bg-[#0F5132] items-center justify-center"
                  >
                    {isSearchingPlace ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text className="text-[12px] font-semibold text-white">
                        Fetch
                      </Text>
                    )}
                  </Pressable>
                </View>

                {placeMatches.length > 0 && (
                  <View className="mt-2 border border-[#E6E4DD] rounded-xl bg-[#F7F6F2] p-1.5 gap-1">
                    {placeMatches.map((place) => (
                      <Pressable
                        key={place.id}
                        onPress={() => {
                          setLatitude(place.latitude);
                          setLongitude(place.longitude);
                          setParishZone(place.parishZone);
                          if (place.matchedDistrict) {
                            setDistrict(place.matchedDistrict);
                          }
                          setResolvedPinPlace(place);
                          setPlaceMatches([]);
                        }}
                        className="px-2.5 py-2 rounded-lg bg-white flex-row items-center justify-between gap-2"
                      >
                        <View className="flex-1">
                          <Text
                            numberOfLines={1}
                            className="text-[12px] font-semibold text-[#0F172A]"
                          >
                            {place.name}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="text-[10px] text-[#475569]"
                          >
                            {place.parishZone} · {place.districtLabel}
                          </Text>
                        </View>
                        <Text className="text-[10px] font-mono text-[#0F5132]">
                          {place.latitude.toFixed(4)}, {place.longitude.toFixed(4)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>

              <View>
                <Text className="text-[13px] font-semibold text-[#0F172A] mb-2">
                  District
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {DISTRICTS.map((d) => {
                    const selected = d === district;
                    return (
                      <Pressable
                        key={d}
                        onPress={() => handleDistrictSelect(d)}
                        className={`h-10 px-4 rounded-xl border items-center justify-center ${
                          selected
                            ? "bg-[#0F5132] border-[#0F5132]"
                            : "bg-[#F7F6F2] border-[#E6E4DD]"
                        }`}
                      >
                        <Text
                          className={`text-[13px] font-semibold ${
                            selected ? "text-white" : "text-[#0F172A]"
                          }`}
                        >
                          {d}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text className="text-[13px] font-semibold text-[#0F172A] mb-1.5">
                  Parish / Zone
                </Text>
                <TextInput
                  value={parishZone}
                  onChangeText={setParishZone}
                  placeholder="e.g. Ntinda, Kisaasi, Kira, Najjera"
                  placeholderTextColor="#94A3B8"
                  className="h-12 px-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[14px] text-[#0F172A]"
                />
              </View>

              <View>
                <View className="flex-row items-center gap-1.5 mb-2">
                  <MapPin size={16} color="#0F5132" />
                  <Text className="text-[13px] font-semibold text-[#0F172A]">
                    Interactive Map Pin (OpenStreetMap)
                  </Text>
                </View>
                {resolvedPinPlace ? (
                  <View className="mb-2 rounded-xl bg-[#E6F4EC] px-3 py-2 flex-row items-center justify-between gap-2">
                    <Text
                      numberOfLines={1}
                      className="flex-1 text-[11px] font-medium text-[#0F172A]"
                    >
                      {resolvedPinPlace.name} ({resolvedPinPlace.parishZone})
                    </Text>
                    <Text className="text-[11px] font-mono text-[#0F5132]">
                      {latitude.toFixed(4)}, {longitude.toFixed(4)}
                    </Text>
                  </View>
                ) : null}
                <LeafletMapPickerWebView
                  latitude={latitude}
                  longitude={longitude}
                  onSelectCoordinates={(coords) =>
                    void handleMapCoordinatesPicked(coords)
                  }
                />
              </View>
            </View>
          )}

          {stepError && (
            <View
              role="alert"
              className="mt-4 flex-row items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5"
            >
              <AlertCircle size={18} color="#B91C1C" />
              <Text className="flex-1 text-[13px] leading-[18px] text-[#7F1D1D]">
                {stepError}
              </Text>
            </View>
          )}

          {/* Bottom Wizard Action Bar */}
          <View className="mt-5 flex-row gap-3">
            {step > 0 && (
              <Pressable
                onPress={() => {
                  setStepError(null);
                  setStep((s) => s - 1);
                }}
                disabled={busyPublishing}
                className="h-[52px] px-5 rounded-xl border border-[#E6E4DD] bg-white active:bg-[#F1EFEA] items-center justify-center"
              >
                <Text className="text-[14px] font-semibold text-[#0F172A]">
                  Back
                </Text>
              </Pressable>
            )}

            {step < 3 ? (
              <Pressable
                onPress={handleNext}
                className="flex-1 h-[52px] rounded-xl bg-[#0F5132] active:bg-[#093622] flex-row items-center justify-center gap-2 px-5"
              >
                <Text className="text-[15px] font-semibold text-white">
                  Next: {STEP_LABELS[step + 1]}
                </Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </Pressable>
            ) : (
              <Pressable
                onPress={handlePublish}
                disabled={busyPublishing}
                accessibilityState={{ disabled: busyPublishing, busy: busyPublishing }}
                className={`flex-1 h-[52px] rounded-xl flex-row items-center justify-center gap-2 px-5 ${
                  busyPublishing
                    ? "bg-[#0F5132]/40"
                    : "bg-[#0F5132] active:bg-[#093622]"
                }`}
              >
                {busyPublishing ? (
                  <>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text className="text-[15px] font-semibold text-white">
                      Publishing Listing...
                    </Text>
                  </>
                ) : (
                  <>
                    <Home size={18} color="#FFFFFF" />
                    <Text className="text-[15px] font-semibold text-white">
                      {isEditing ? "Save Changes" : "Publish Listing"}
                    </Text>
                  </>
                )}
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};
