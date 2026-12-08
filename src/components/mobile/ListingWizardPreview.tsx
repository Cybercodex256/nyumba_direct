import React, { useMemo, useRef, useState } from "react";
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
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  reverseGeocodeLocation,
  searchUgandaLocations,
  type GeocodedPlace,
} from "../../services/locationService";
import { compressImageOnCanvasWeb } from "../../services/nyumbaServices";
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
} from "../../types/sprint2";
import { LeafletMapPreview } from "./LeafletMapPreview";

interface ListingWizardPreviewProps {
  landlordId: string;
  initialListing?: PropertyListing | null;
  isSubmitting?: boolean;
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

const SAMPLE_PROPERTY_MEDIA = [
  {
    uri: "/src/assets/images/kampala_living_room_1796725280936.jpg",
    fileName: "kampala_living_room.jpg",
  },
  {
    uri: "/src/assets/images/kampala_kitchen_interior_1796725281339.jpg",
    fileName: "kampala_kitchen_yaka.jpg",
  },
  {
    uri: "/src/assets/images/kampala_compound_gate_1796725283333.jpg",
    fileName: "kampala_compound_gate.jpg",
  },
];

async function generateCompressedSamplePhoto(
  sample: { uri: string; fileName: string },
  index: number
): Promise<PropertyPhotoDraft> {
  return {
    id: `sample_${Date.now()}_${index}`,
    uri: sample.uri,
    fileName: sample.fileName,
    mimeType: "image/jpeg",
    width: 1280,
    height: 960,
    compressedBytes: 92400,
    uploadStatus: "ready",
  };
}

export const ListingWizardPreview: React.FC<ListingWizardPreviewProps> = ({
  landlordId,
  initialListing = null,
  isSubmitting = false,
  onUploadSinglePhoto,
  onSubmitListing,
  onBack,
}) => {
  const isEditing = Boolean(initialListing);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<number>(0);

  // Step 1: Basics
  const [title, setTitle] = useState(initialListing?.title ?? "");
  const [description, setDescription] = useState(
    initialListing?.description ?? ""
  );
  const [category, setCategory] = useState<PropertyCategory>(
    initialListing?.category ?? "apartment"
  );
  const [priceText, setPriceText] = useState(
    initialListing?.priceUgx ? String(initialListing.priceUgx) : ""
  );
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    initialListing?.billingCycle ?? "monthly"
  );

  // Step 2: Amenities
  const [utilities, setUtilities] = useState<PropertyUtility[]>(
    initialListing?.utilities ?? ["independent_yaka", "nwsc_water"]
  );
  const [securityFeatures, setSecurityFeatures] = useState<
    PropertySecurityFeature[]
  >(initialListing?.securityFeatures ?? ["gate", "perimeter_wall"]);

  // Step 3: Compressed Photos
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
  const [isResolvingPin, setIsResolvingPin] = useState(false);
  const [isFullScreenPinPicker, setIsFullScreenPinPicker] = useState(false);

  const propertyUploadKey = useMemo(
    () => initialListing?.id || `draft_${landlordId}_${Date.now()}`,
    [initialListing?.id, landlordId]
  );

  const numericPrice = Number(priceText.replace(/\D/g, "")) || 0;
  const formattedUgx =
    numericPrice > 0 ? `UGX ${numericPrice.toLocaleString("en-US")}` : "";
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
    setIsResolvingPin(true);
    try {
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
    } finally {
      setIsResolvingPin(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!fileList.length) return;

    setStepError(null);
    setIsPickingPhotos(true);
    try {
      const remaining = Math.max(0, 8 - photos.length);
      const selected = fileList.slice(0, remaining);
      const compressed: PropertyPhotoDraft[] = [];
      for (let i = 0; i < selected.length; i++) {
        const draft = await compressImageOnCanvasWeb(selected[i], i);
        compressed.push(draft);
      }
      setPhotos((prev) => [...prev, ...compressed]);
    } catch (err) {
      setStepError(
        err instanceof Error ? err.message : "Could not compress photos."
      );
    } finally {
      setIsPickingPhotos(false);
    }
  };

  const handleAttachSamplePhotos = async () => {
    if (isPickingPhotos || busyPublishing || photos.length >= 8) return;
    setStepError(null);
    setIsPickingPhotos(true);
    try {
      const samples = await Promise.all(
        SAMPLE_PROPERTY_MEDIA.map((sample, idx) =>
          generateCompressedSamplePhoto(sample, idx)
        )
      );
      const remaining = Math.max(0, 8 - photos.length);
      setPhotos((prev) => [...prev, ...samples.slice(0, remaining)]);
    } finally {
      setIsPickingPhotos(false);
    }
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
        p.id === draft.id
          ? { ...p, uploadStatus: "uploading", errorMessage: undefined }
          : p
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
        err instanceof Error
          ? err.message
          : "Upload interrupted on slow connection.";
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
        setStepError(
          "Add a short description (at least 15 characters) for tenants."
        );
        return false;
      }
    }
    if (targetStep === 1 && utilities.length === 0) {
      setStepError("Select at least one utility setup (Yaka or Water).");
      return false;
    }
    if (targetStep === 2 && photos.length < 3) {
      setStepError(
        `Add at least 3 compressed photos before continuing (${photos.length}/3 added).`
      );
      return false;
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
    <div className="flex flex-col min-h-full bg-[#F7F6F2]">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-3 h-14 bg-white border-b border-[#E6E4DD] shrink-0">
        <button
          type="button"
          onClick={() => (step > 0 ? setStep((s) => s - 1) : onBack())}
          disabled={busyPublishing}
          aria-label="Go back"
          className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A]"
        >
          <ArrowLeft className="w-[20px] h-[20px]" />
        </button>
        <span className="text-[15px] font-semibold text-[#0F172A]">
          {isEditing ? "Edit Property" : "List a Property"}
        </span>
        <span className="text-[12px] font-mono font-semibold text-[#0F5132] tabular-nums pr-2">
          {step + 1}/4
        </span>
      </div>

      {/* Step Progress Strip */}
      <div className="bg-white border-b border-[#E6E4DD] px-5 py-3 shrink-0">
        <div className="grid grid-cols-4 gap-2">
          {STEP_LABELS.map((label, idx) => {
            const active = idx === step;
            const completed = idx < step;
            return (
              <div key={label} className="flex flex-col items-center">
                <div
                  className={`h-1.5 w-full rounded-full mb-1.5 transition-colors ${
                    active || completed ? "bg-[#0F5132]" : "bg-[#E6E4DD]"
                  }`}
                />
                <span
                  className={`text-[11px] font-semibold truncate ${
                    active
                      ? "text-[#0F5132]"
                      : completed
                        ? "text-[#0F172A]"
                        : "text-[#64748B]"
                  }`}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="px-5 pt-4 pb-8 flex flex-col gap-4">
        {/* STEP 1: BASICS */}
        {step === 0 && (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-4">
            <div>
              <label className="block text-[13px] font-semibold text-[#0F172A] mb-2">
                Property category
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((item) => {
                  const selected = item.id === category;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setCategory(item.id);
                        if (item.id === "hostel") setBillingCycle("semester");
                      }}
                      className={`h-10 px-3 rounded-xl border flex items-center gap-1.5 text-[12px] font-semibold transition-colors ${
                        selected
                          ? "bg-[#0F5132] border-[#0F5132] text-white"
                          : "bg-[#F7F6F2] border-[#E6E4DD] text-[#0F172A] hover:bg-[#F1EFEA]"
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#0F172A] mb-1.5">
                Listing title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Spacious 2-Bedroom Apartment in Ntinda"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[14px] text-[#0F172A] focus:outline-none focus:border-[#0F5132] focus:bg-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[13px] font-semibold text-[#0F172A]">
                  Rent price (UGX)
                </label>
                {formattedUgx && (
                  <span className="text-[12px] font-mono font-semibold text-[#0F5132] tabular-nums">
                    {formattedUgx}
                  </span>
                )}
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={priceText}
                onChange={(e) => setPriceText(e.target.value.replace(/\D/g, ""))}
                placeholder="850000"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[15px] font-mono font-semibold text-[#0F172A] focus:outline-none focus:border-[#0F5132] focus:bg-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#0F172A] mb-1.5">
                Billing cycle
              </label>
              <div className="grid grid-cols-2 bg-[#EAE7DF] rounded-xl p-1 gap-1">
                {(["monthly", "semester"] as const).map((cycle) => (
                  <button
                    key={cycle}
                    type="button"
                    onClick={() => setBillingCycle(cycle)}
                    className={`h-9 rounded-lg text-[12px] font-semibold transition-colors ${
                      billingCycle === cycle
                        ? "bg-[#0F5132] text-white shadow-sm"
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    {cycle === "monthly" ? "Monthly" : "Per Semester"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#0F172A] mb-1.5">
                Description &amp; house rules
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe rooms, tarmac access, parking, and deposit terms..."
                className="w-full p-3 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F5132] focus:bg-white"
              />
            </div>
          </div>
        )}

        {/* STEP 2: AMENITIES */}
        {step === 1 && (
          <div className="flex flex-col gap-3.5">
            <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Zap className="w-[17px] h-[17px] text-[#0F5132]" />
                <h3 className="text-[14px] font-bold text-[#0F172A]">
                  Power &amp; Water Utilities
                </h3>
              </div>
              <div className="flex flex-col gap-2">
                {UTILITIES.map((item) => {
                  const selected = utilities.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleUtility(item.id)}
                      className={`h-11 px-3.5 rounded-xl border flex items-center justify-between transition-colors ${
                        selected
                          ? "bg-[#E6F4EC] border-[#0F5132] text-[#0F5132]"
                          : "bg-[#F7F6F2] border-[#E6E4DD] text-[#0F172A] hover:bg-[#F1EFEA]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Droplets className="w-4 h-4" />
                        <span className="text-[13px] font-semibold">
                          {item.label}
                        </span>
                      </div>
                      {selected && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Shield className="w-[17px] h-[17px] text-[#D97706]" />
                <h3 className="text-[14px] font-bold text-[#0F172A]">
                  Compound Security
                </h3>
              </div>
              <div className="flex flex-col gap-2">
                {SECURITY_OPTIONS.map((item) => {
                  const selected = securityFeatures.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleSecurity(item.id)}
                      className={`h-11 px-3.5 rounded-xl border flex items-center justify-between transition-colors ${
                        selected
                          ? "bg-[#E6F4EC] border-[#0F5132] text-[#0F5132]"
                          : "bg-[#F7F6F2] border-[#E6E4DD] text-[#0F172A] hover:bg-[#F1EFEA]"
                      }`}
                    >
                      <span className="text-[13px] font-semibold">
                        {item.label}
                      </span>
                      {selected && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: COMPRESSED PHOTOS */}
        {step === 2 && (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-[15px] font-bold text-[#0F172A]">
                Property Photos
              </h3>
              <span
                className={`text-[12px] font-mono font-semibold tabular-nums ${
                  photos.length >= 3 ? "text-[#0F5132]" : "text-[#D97706]"
                }`}
              >
                {photos.length}/3 minimum
              </span>
            </div>
            <p className="text-[12px] leading-[18px] text-[#475569] mb-3">
              Photos are compressed client-side (max 1280px JPEG) before uploading to Cloudinary.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />

            <div className="flex flex-col gap-2 mb-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isPickingPhotos || busyPublishing || photos.length >= 8}
                className="w-full border-2 border-dashed border-[#0F5132]/40 bg-[#E6F4EC]/40 hover:bg-[#E6F4EC]/70 rounded-xl p-3 flex items-center justify-center gap-2 text-[13px] font-semibold text-[#0F5132] transition-colors"
              >
                {isPickingPhotos ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>
                  {isPickingPhotos
                    ? "Compressing photos..."
                    : "Select & Compress Local Photos"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleAttachSamplePhotos}
                disabled={isPickingPhotos || busyPublishing || photos.length >= 8}
                className="w-full h-9 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#F1EFEA] text-[12px] font-semibold text-[#475569] flex items-center justify-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Add 3 Sample Kampala Photos</span>
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {photos.map((photo, index) => (
                <div
                  key={photo.id}
                  className="border border-[#E6E4DD] rounded-xl p-2.5 flex items-center gap-3 bg-[#F7F6F2]"
                >
                  <img
                    src={photo.uri}
                    alt={photo.fileName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-cover bg-[#EAE7DF] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-[#0F172A] truncate">
                      Photo {index + 1} · {photo.fileName}
                    </div>
                    <div
                      className={`text-[11px] truncate ${
                        photo.uploadStatus === "error"
                          ? "text-[#B91C1C] font-semibold"
                          : "text-[#475569]"
                      }`}
                    >
                      {photo.uploadStatus === "uploaded"
                        ? "Uploaded to Cloudinary"
                        : photo.uploadStatus === "uploading"
                          ? "Uploading..."
                          : photo.uploadStatus === "error"
                            ? photo.errorMessage || "Upload failed"
                            : "Compressed JPEG ready"}
                    </div>
                  </div>

                  {photo.uploadStatus === "error" ? (
                    <button
                      type="button"
                      onClick={() => uploadSingleDraft(photo, index)}
                      className="px-2.5 h-8 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[11px] font-semibold flex items-center gap-1 shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  ) : photo.uploadStatus === "uploaded" ? (
                    <CheckCircle2 className="w-4 h-4 text-[#0F5132] shrink-0" />
                  ) : photo.uploadStatus === "uploading" ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#0F5132] shrink-0" />
                  ) : null}

                  <button
                    type="button"
                    onClick={() =>
                      !busyPublishing &&
                      setPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                    }
                    disabled={busyPublishing}
                    aria-label="Remove photo"
                    className="w-8 h-8 flex items-center justify-center text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 4: INTERACTIVE LEAFLET MAP PIN */}
        {step === 3 && (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-3.5">
            <div>
              <label className="block text-[13px] font-semibold text-[#0F172A] mb-1.5">
                Search Location in Uganda (Fetch Lat, Long &amp; Name)
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 flex items-center">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleLookupLocation();
                      }
                    }}
                    placeholder="e.g. Ntinda, Najjera, Kololo, Entebbe..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F5132] focus:bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleLookupLocation()}
                  disabled={isSearchingPlace || locationQuery.trim().length < 2}
                  className="h-10 px-3 rounded-xl bg-[#0F5132] text-white text-[12px] font-semibold shrink-0 disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSearchingPlace ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <span>Fetch</span>
                  )}
                </button>
              </div>

              {placeMatches.length > 0 && (
                <div className="mt-2 border border-[#E6E4DD] rounded-xl bg-[#F7F6F2] p-1.5 flex flex-col gap-1 max-h-40 overflow-y-auto thin-scroll">
                  {placeMatches.map((place) => (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => {
                        setLatitude(place.latitude);
                        setLongitude(place.longitude);
                        setParishZone(place.parishZone);
                        if (place.matchedDistrict) {
                          setDistrict(place.matchedDistrict);
                        }
                        setResolvedPinPlace(place);
                        setPlaceMatches([]);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-semibold text-[#0F172A] truncate">
                          {place.name}
                        </div>
                        <div className="text-[10px] text-[#475569] truncate">
                          {place.parishZone} · {place.districtLabel}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#0F5132] shrink-0 tabular-nums">
                        {place.latitude.toFixed(4)}, {place.longitude.toFixed(4)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#0F172A] mb-1.5">
                District
              </label>
              <div className="grid grid-cols-2 gap-2">
                {DISTRICTS.map((d) => {
                  const selected = d === district;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleDistrictSelect(d)}
                      className={`h-9 px-3 rounded-xl border text-[12px] font-semibold transition-colors ${
                        selected
                          ? "bg-[#0F5132] border-[#0F5132] text-white"
                          : "bg-[#F7F6F2] border-[#E6E4DD] text-[#0F172A] hover:bg-[#F1EFEA]"
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#0F172A] mb-1.5">
                Parish / Zone
              </label>
              <input
                type="text"
                value={parishZone}
                onChange={(e) => setParishZone(e.target.value)}
                placeholder="e.g. Ntinda, Kisaasi, Kira, Najjera"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[14px] text-[#0F172A] focus:outline-none focus:border-[#0F5132] focus:bg-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#0F5132]" />
                  <span className="text-[13px] font-semibold text-[#0F172A]">
                    Interactive Map Pin
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFullScreenPinPicker(true)}
                  className="h-7 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#EAE7DF] text-[11px] font-semibold text-[#0F5132] flex items-center gap-1"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Full Screen Map</span>
                </button>
              </div>

              {resolvedPinPlace && (
                <div className="mb-2 rounded-xl bg-[#E6F4EC]/70 border border-[#0F5132]/20 px-3 py-2 text-[11px] text-[#0F172A] flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    {isResolvingPin
                      ? "Resolving location name..."
                      : `${resolvedPinPlace.name} (${resolvedPinPlace.parishZone})`}
                  </span>
                  <span className="font-mono text-[#0F5132] shrink-0">
                    {latitude.toFixed(4)}, {longitude.toFixed(4)}
                  </span>
                </div>
              )}

              <LeafletMapPreview
                latitude={latitude}
                longitude={longitude}
                onSelectCoordinates={(coords) =>
                  void handleMapCoordinatesPicked(coords)
                }
              />
            </div>

            {isFullScreenPinPicker && (
              <div className="fixed inset-0 z-50 bg-[#F7F6F2] flex flex-col">
                <div className="h-14 bg-white border-b border-[#E6E4DD] px-4 flex items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[#0F172A] truncate">
                      Pick Exact Property Pin ({district})
                    </div>
                    <div className="text-[11px] font-mono text-[#0F5132] tabular-nums">
                      {parishZone || "Tap map to fetch location"} ·{" "}
                      {latitude.toFixed(5)}, {longitude.toFixed(5)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsFullScreenPinPicker(false)}
                    className="h-9 px-3 rounded-xl bg-[#0F5132] text-white text-[12px] font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Done</span>
                  </button>
                </div>
                <div className="flex-1 p-4 flex flex-col gap-3">
                  <div className="flex-1">
                    <LeafletMapPreview
                      latitude={latitude}
                      longitude={longitude}
                      heightClassName="h-[calc(100vh-170px)]"
                      onSelectCoordinates={(coords) =>
                        void handleMapCoordinatesPicked(coords)
                      }
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {stepError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 text-[12px] leading-[17px] text-[#7F1D1D]"
          >
            <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
            <span>{stepError}</span>
          </div>
        )}

        {/* Bottom Wizard Bar */}
        <div className="flex items-center gap-2.5">
          {step > 0 && (
            <button
              type="button"
              onClick={() => {
                setStepError(null);
                setStep((s) => s - 1);
              }}
              disabled={busyPublishing}
              className="h-12 px-4 rounded-xl border border-[#E6E4DD] bg-white hover:bg-[#F1EFEA] text-[13px] font-semibold text-[#0F172A]"
            >
              Back
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="flex-1 h-12 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <span>Next: {STEP_LABELS[step + 1]}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePublish}
              disabled={busyPublishing}
              className={`flex-1 h-12 rounded-xl text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors ${
                busyPublishing
                  ? "bg-[#0F5132]/40 cursor-not-allowed"
                  : "bg-[#0F5132] hover:bg-[#093622]"
              }`}
            >
              {busyPublishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Publishing Listing...</span>
                </>
              ) : (
                <>
                  <Home className="w-4 h-4" />
                  <span>{isEditing ? "Save Changes" : "Publish Listing"}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
