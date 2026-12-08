import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BedDouble,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Home,
  Layers,
  List,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  calculateDistanceKm,
  reverseGeocodeLocation,
  searchUgandaLocations,
  type GeocodedPlace,
} from "../../services/locationService";
import {
  DEFAULT_DISCOVERY_FILTERS,
  DISCOVERY_PAGE_SIZE,
  countActiveDiscoveryFilters,
  filterDiscoveryListings,
  inferBedroomCount,
  paginateListings,
  type BedroomFilter,
  type TenantDiscoveryFilters,
} from "../../utils/tenantDiscovery";
import type {
  PropertyCategory,
  PropertyListing,
  PropertySecurityFeature,
  PropertyUtility,
} from "../../types/sprint2";
import { LeafletMapPreview } from "./LeafletMapPreview";
import {
  TenantDiscoveryMap,
  type MapBasemapStyle,
} from "./TenantDiscoveryMap";

interface TenantBrowsePreviewProps {
  listings: PropertyListing[];
  isLoading?: boolean;
  isLoadingMore?: boolean;
  hasMoreRemote?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => Promise<void> | void;
  onLoadMoreRemote?: () => Promise<void> | void;
  onBack: () => void;
}

type ViewMode = "list" | "map";

const CATEGORY_OPTIONS: Array<{ id: "all" | PropertyCategory; label: string }> =
  [
    { id: "all", label: "All Types" },
    { id: "apartment", label: "Apartment" },
    { id: "standalone_house", label: "House" },
    { id: "muzigo_single_room", label: "Muzigo" },
    { id: "hostel", label: "Hostel" },
  ];

const CATEGORY_LABELS: Record<PropertyCategory, string> = {
  apartment: "Apartment",
  standalone_house: "House",
  muzigo_single_room: "Muzigo",
  hostel: "Hostel",
};

const UTILITY_OPTIONS: Array<{ id: PropertyUtility; label: string }> = [
  { id: "independent_yaka", label: "Independent Yaka" },
  { id: "nwsc_water", label: "NWSC Water" },
  { id: "shared_yaka", label: "Shared Yaka" },
  { id: "water_tank", label: "Backup Tank" },
];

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

const PRICE_PRESETS: Array<{
  id: string;
  label: string;
  min: number | null;
  max: number | null;
}> = [
  { id: "any", label: "Any UGX", min: null, max: null },
  { id: "under_500k", label: "≤ 500K", min: null, max: 500_000 },
  { id: "500k_1m", label: "500K – 1M", min: 500_000, max: 1_000_000 },
  { id: "1m_2m", label: "1M – 2M", min: 1_000_000, max: 2_000_000 },
  { id: "over_2m", label: "2M+", min: 2_000_000, max: null },
];

const BEDROOM_OPTIONS: Array<{ id: BedroomFilter; label: string }> = [
  { id: "any", label: "Any Beds" },
  { id: 1, label: "1 Bed" },
  { id: 2, label: "2 Beds" },
  { id: 3, label: "3+ Beds" },
];

function formatUgx(amount: number): string {
  return `UGX ${amount.toLocaleString("en-US")}`;
}

export const TenantBrowsePreview: React.FC<TenantBrowsePreviewProps> = ({
  listings,
  isLoading = false,
  isLoadingMore = false,
  hasMoreRemote = false,
  errorMessage = null,
  onRefresh,
  onLoadMoreRemote,
  onBack,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [isFullScreenMap, setIsFullScreenMap] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapBasemapStyle>("streets");
  const [fitAllTrigger, setFitAllTrigger] = useState(0);

  const [filters, setFilters] = useState<TenantDiscoveryFilters>(
    DEFAULT_DISCOVERY_FILTERS
  );
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [visibleCount, setVisibleCount] = useState(DISCOVERY_PAGE_SIZE);

  const [selectedMapPropertyId, setSelectedMapPropertyId] = useState<
    string | null
  >(null);
  const [detailPropertyId, setDetailPropertyId] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Live Uganda place search + reverse-geocoded coordinate inspector
  const [placeResults, setPlaceResults] = useState<GeocodedPlace[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [placeSearchError, setPlaceSearchError] = useState<string | null>(null);
  const [showPlaceDropdown, setShowPlaceDropdown] = useState(false);

  const [inspectedLocation, setInspectedLocation] =
    useState<GeocodedPlace | null>(null);
  const [isResolvingCoords, setIsResolvingCoords] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Live reverse-geocoded place info on property detail sheet
  const [detailResolvedPlace, setDetailResolvedPlace] =
    useState<GeocodedPlace | null>(null);
  const [isLoadingDetailPlace, setIsLoadingDetailPlace] = useState(false);

  const searchAbortRef = useRef<AbortController | null>(null);

  // Enforce status == "active" && isDeleted == false + all active filters
  const matchingListings = useMemo(
    () => filterDiscoveryListings(listings, filters),
    [listings, filters]
  );

  // Reset visible batch cursor when search/filter criteria change
  useEffect(() => {
    setVisibleCount(DISCOVERY_PAGE_SIZE);
  }, [filters]);

  // Debounced Uganda place lookup via OpenStreetMap Nominatim when typing in Map View
  useEffect(() => {
    const query = filters.searchQuery.trim();
    if (viewMode !== "map" || query.length < 2) {
      setPlaceResults([]);
      setPlaceSearchError(null);
      setIsSearchingPlaces(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearchingPlaces(true);
      setPlaceSearchError(null);
      try {
        const results = await searchUgandaLocations(query, controller.signal);
        setPlaceResults(results);
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          setPlaceSearchError(
            "Could not fetch live place coordinates right now."
          );
        }
      } finally {
        setIsSearchingPlaces(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [filters.searchQuery, viewMode]);

  const paginated = useMemo(
    () => paginateListings(matchingListings, DISCOVERY_PAGE_SIZE, visibleCount),
    [matchingListings, visibleCount]
  );

  const activeFilterCount = useMemo(
    () => countActiveDiscoveryFilters(filters),
    [filters]
  );

  const selectedMapProperty = useMemo(
    () =>
      matchingListings.find((item) => item.id === selectedMapPropertyId) ??
      null,
    [matchingListings, selectedMapPropertyId]
  );

  const detailProperty = useMemo(
    () => matchingListings.find((item) => item.id === detailPropertyId) ?? null,
    [matchingListings, detailPropertyId]
  );

  // Auto-resolve real street/parish details when opening property detail view
  useEffect(() => {
    if (!detailProperty) {
      setDetailResolvedPlace(null);
      return;
    }
    const controller = new AbortController();
    setIsLoadingDetailPlace(true);
    void reverseGeocodeLocation(
      detailProperty.location.latitude,
      detailProperty.location.longitude,
      controller.signal
    )
      .then((place) => setDetailResolvedPlace(place))
      .finally(() => setIsLoadingDetailPlace(false));

    return () => controller.abort();
  }, [detailProperty?.id]);

  // Nearest active listing to the currently inspected/searched location
  const nearestToInspected = useMemo(() => {
    if (!inspectedLocation || matchingListings.length === 0) return null;
    let bestListing: PropertyListing | null = null;
    let bestKm = Infinity;
    for (const item of matchingListings) {
      const d = calculateDistanceKm(
        inspectedLocation.latitude,
        inspectedLocation.longitude,
        item.location.latitude,
        item.location.longitude
      );
      if (d < bestKm) {
        bestKm = d;
        bestListing = item;
      }
    }
    return bestListing ? { listing: bestListing, distanceKm: bestKm } : null;
  }, [inspectedLocation, matchingListings]);

  const switchViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    if (mode === "map") {
      setIsFullScreenMap(true);
    } else {
      setIsFullScreenMap(false);
      setShowPlaceDropdown(false);
    }
  };

  const toggleUtility = (utility: PropertyUtility) => {
    setFilters((prev) => ({
      ...prev,
      utilities: prev.utilities.includes(utility)
        ? prev.utilities.filter((u) => u !== utility)
        : [...prev.utilities, utility],
    }));
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_DISCOVERY_FILTERS);
    setSelectedMapPropertyId(null);
    setInspectedLocation(null);
    setShowPlaceDropdown(false);
  };

  const handleLoadMore = async () => {
    if (paginated.hasMore) {
      setVisibleCount(paginated.nextCount);
      return;
    }
    if (hasMoreRemote && onLoadMoreRemote && !isLoadingMore) {
      await onLoadMoreRemote();
      setVisibleCount((prev) => prev + DISCOVERY_PAGE_SIZE);
    }
  };

  const markImageFailed = (url: string) => {
    setFailedImages((prev) => ({ ...prev, [url]: true }));
  };

  const openDetail = (listing: PropertyListing) => {
    setDetailPropertyId(listing.id);
    setGalleryIndex(0);
  };

  const handleSelectPlaceResult = (place: GeocodedPlace) => {
    setInspectedLocation(place);
    setSelectedMapPropertyId(null);
    setShowPlaceDropdown(false);
    setLocationNotice(null);
  };

  const handleMapCoordinateTap = async (coords: {
    latitude: number;
    longitude: number;
  }) => {
    setSelectedMapPropertyId(null);
    setShowPlaceDropdown(false);
    setLocationNotice(null);
    setIsResolvingCoords(true);
    setInspectedLocation({
      id: `pending_${coords.latitude}_${coords.longitude}`,
      name: "Fetching location name...",
      displayName: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
      parishZone: "Looking up area",
      districtLabel: "Uganda",
      latitude: coords.latitude,
      longitude: coords.longitude,
      source: "coordinates",
    });

    try {
      const resolved = await reverseGeocodeLocation(
        coords.latitude,
        coords.longitude
      );
      setInspectedLocation(resolved);
    } finally {
      setIsResolvingCoords(false);
    }
  };

  const handleLocateMe = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationNotice("Geolocation is not supported in this browser.");
      return;
    }
    setIsLocatingGps(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        try {
          const resolved = await reverseGeocodeLocation(lat, lng);
          setInspectedLocation(resolved);
          setSelectedMapPropertyId(null);
        } finally {
          setIsLocatingGps(false);
        }
      },
      (err) => {
        setIsLocatingGps(false);
        setLocationNotice(
          err.message ||
            "Location permission denied. Tap anywhere on the map to inspect coordinates."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCopyCoordinates = async (lat: number, lng: number) => {
    try {
      await navigator.clipboard.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 1800);
    } catch {
      // ignore if clipboard blocked
    }
  };

  // ==================== PROPERTY OVERVIEW (READ-ONLY SPRINT 3) ====================
  if (detailProperty) {
    const photos = detailProperty.media ?? [];
    const safeIndex =
      photos.length > 0 ? Math.min(galleryIndex, photos.length - 1) : 0;
    const currentPhoto = photos[safeIndex];
    const beds = inferBedroomCount(detailProperty);

    const detailShellClass = isFullScreenMap
      ? "fixed inset-0 z-50 bg-[#F7F6F2] overflow-y-auto thin-scroll"
      : "flex flex-col min-h-full bg-[#F7F6F2]";

    return (
      <div className={detailShellClass}>
        <div className="sticky top-0 z-20 flex items-center justify-between px-3.5 h-14 bg-white/95 backdrop-blur-md border-b border-[#E6E4DD] shrink-0">
          <button
            type="button"
            onClick={() => setDetailPropertyId(null)}
            aria-label="Back to discovery feed"
            className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A]"
          >
            <ArrowLeft className="w-[20px] h-[20px]" />
          </button>
          <span className="text-[14px] font-semibold text-[#0F172A] truncate px-2">
            {detailProperty.location.parishZone},{" "}
            {detailProperty.location.district}
          </span>
          {viewMode === "map" ? (
            <button
              type="button"
              onClick={() => setIsFullScreenMap((prev) => !prev)}
              aria-label="Toggle full screen"
              className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A]"
            >
              {isFullScreenMap ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          ) : (
            <div className="w-11" />
          )}
        </div>

        <div
          className={`p-4 pb-8 flex flex-col gap-4 ${
            isFullScreenMap ? "max-w-3xl mx-auto w-full" : ""
          }`}
        >
          <div className="bg-white border border-[#E6E4DD] rounded-2xl overflow-hidden">
            <div className="relative aspect-[4/3] bg-[#EAE7DF]">
              {currentPhoto && !failedImages[currentPhoto.url] ? (
                <img
                  src={currentPhoto.url}
                  alt={detailProperty.title}
                  referrerPolicy="no-referrer"
                  onError={() => markImageFailed(currentPhoto.url)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0F5132] to-[#1C1B18] text-white p-4 text-center">
                  <Home className="w-8 h-8 mb-2 opacity-90" />
                  <span className="text-[13px] font-semibold">
                    {detailProperty.title}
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
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex((prev) =>
                        prev === photos.length - 1 ? 0 : prev + 1
                      )
                    }
                    aria-label="Next photo"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {photos.length > 0 && (
                <div className="absolute bottom-2.5 right-2.5 bg-black/65 text-white text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md">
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
                        onError={() => markImageFailed(photo.url)}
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

          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-[20px] font-bold text-[#0F5132] tabular-nums">
                {formatUgx(detailProperty.priceUgx)}
                <span className="text-[12px] font-medium text-[#475569]">
                  {" "}
                  / {detailProperty.billingCycle === "semester" ? "semester" : "month"}
                </span>
              </div>
              <span className="text-[12px] font-semibold text-[#475569] tabular-nums">
                {beds} {beds === 1 ? "Bed" : "Beds"} ·{" "}
                {CATEGORY_LABELS[detailProperty.category]}
              </span>
            </div>

            <h2 className="text-[16px] font-bold text-[#0F172A] leading-[22px]">
              {detailProperty.title}
            </h2>

            <div className="flex items-center gap-1.5 text-[13px] text-[#475569]">
              <MapPin className="w-4 h-4 text-[#0F5132] shrink-0" />
              <span>
                {detailProperty.location.parishZone} ·{" "}
                {detailProperty.location.district} District
              </span>
            </div>

            <div className="pt-2.5 border-t border-[#E6E4DD] flex items-center gap-2 text-[12px] text-[#0F5132] font-semibold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Verified Active Listing</span>
            </div>
          </div>

          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4">
            <h3 className="text-[13px] font-bold text-[#0F172A] mb-1.5">
              Description
            </h3>
            <p className="text-[13px] leading-[20px] text-[#475569]">
              {detailProperty.description}
            </p>
          </div>

          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-3">
            <h3 className="text-[13px] font-bold text-[#0F172A]">
              Utilities &amp; Security
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {detailProperty.utilities.map((util) => (
                <div
                  key={util}
                  className="flex items-center gap-2 text-[12px] text-[#0F172A]"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#0F5132] shrink-0" />
                  <span>{UTILITY_LABELS[util]}</span>
                </div>
              ))}
              {detailProperty.securityFeatures.map((sec) => (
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

          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-bold text-[#0F172A]">
                Neighbourhood Location &amp; Coordinates
              </h3>
              <button
                type="button"
                onClick={() =>
                  void handleCopyCoordinates(
                    detailProperty.location.latitude,
                    detailProperty.location.longitude
                  )
                }
                className="h-7 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] text-[11px] font-mono font-semibold text-[#0F5132] flex items-center gap-1"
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
                      {detailProperty.location.latitude.toFixed(4)},{" "}
                      {detailProperty.location.longitude.toFixed(4)}
                    </span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-xl bg-[#F7F6F2] border border-[#E6E4DD] px-3 py-2.5 text-[12px] text-[#475569]">
              {isLoadingDetailPlace ? (
                <span className="flex items-center gap-1.5 text-[#0F5132] font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Fetching OpenStreetMap place name...</span>
                </span>
              ) : detailResolvedPlace ? (
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-[#0F172A]">
                    {detailResolvedPlace.name}
                  </span>
                  <span className="text-[11px] text-[#475569]">
                    {detailResolvedPlace.displayName}
                  </span>
                </div>
              ) : (
                <span>
                  {detailProperty.location.parishZone} ·{" "}
                  {detailProperty.location.district}
                </span>
              )}
            </div>

            <LeafletMapPreview
              latitude={detailProperty.location.latitude}
              longitude={detailProperty.location.longitude}
              readOnly
              heightClassName={isFullScreenMap ? "h-[300px]" : "h-[210px]"}
            />
          </div>
        </div>
      </div>
    );
  }

  // ==================== SHARED FILTER PANEL CONTENT ====================
  const renderFilterDrawerContent = () => (
    <div className="flex flex-col gap-3">
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
            Rent Range (UGX)
          </span>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-[11px] font-semibold text-[#0F5132] hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll mb-2">
          {PRICE_PRESETS.map((preset) => {
            const isActive =
              filters.minPriceUgx === preset.min &&
              filters.maxPriceUgx === preset.max;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    minPriceUgx: preset.min,
                    maxPriceUgx: preset.max,
                  }))
                }
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? "bg-[#0F5132] border-[#0F5132] text-white"
                    : "bg-[#F7F6F2] border-[#E6E4DD] text-[#475569]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            inputMode="numeric"
            value={filters.minPriceUgx ?? ""}
            onChange={(e) => {
              const val = e.target.value.trim();
              setFilters((prev) => ({
                ...prev,
                minPriceUgx: val ? Number(val) : null,
              }));
            }}
            placeholder="Min UGX (e.g. 400000)"
            className="h-9 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] text-[12px] text-[#0F172A] tabular-nums outline-none focus:border-[#0F5132]"
          />
          <input
            type="number"
            inputMode="numeric"
            value={filters.maxPriceUgx ?? ""}
            onChange={(e) => {
              const val = e.target.value.trim();
              setFilters((prev) => ({
                ...prev,
                maxPriceUgx: val ? Number(val) : null,
              }));
            }}
            placeholder="Max UGX (e.g. 1200000)"
            className="h-9 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] text-[12px] text-[#0F172A] tabular-nums outline-none focus:border-[#0F5132]"
          />
        </div>
      </div>

      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] block mb-1.5">
          Property Category
        </span>
        <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll">
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() =>
                setFilters((prev) => ({ ...prev, category: cat.id }))
              }
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filters.category === cat.id
                  ? "bg-[#E6F4EC] border-[#0F5132] text-[#0F5132]"
                  : "bg-[#F7F6F2] border-[#E6E4DD] text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] block mb-1.5">
          Bedrooms
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {BEDROOM_OPTIONS.map((opt) => (
            <button
              key={String(opt.id)}
              type="button"
              onClick={() =>
                setFilters((prev) => ({ ...prev, bedrooms: opt.id }))
              }
              className={`h-8 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filters.bedrooms === opt.id
                  ? "bg-[#0F5132] border-[#0F5132] text-white"
                  : "bg-[#F7F6F2] border-[#E6E4DD] text-[#475569]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569] block mb-1.5">
          Required Utilities
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {UTILITY_OPTIONS.map((util) => {
            const selected = filters.utilities.includes(util.id);
            return (
              <button
                key={util.id}
                type="button"
                onClick={() => toggleUtility(util.id)}
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center transition-colors whitespace-nowrap ${
                  selected
                    ? "bg-[#E6F4EC] border-[#0F5132] text-[#0F5132]"
                    : "bg-[#F7F6F2] border-[#E6E4DD] text-[#475569]"
                }`}
              >
                {util.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  // ==================== FULL-BLEED / FULL-SCREEN MAP VIEW (US-302) ====================
  if (viewMode === "map") {
    const mapShellClass = isFullScreenMap
      ? "fixed inset-0 z-50 w-screen h-screen bg-[#EAE7DF] overflow-hidden"
      : "relative w-full h-full min-h-[640px] bg-[#EAE7DF] overflow-hidden";

    return (
      <div className={mapShellClass}>
        {/* Full-bleed Leaflet map canvas */}
        <TenantDiscoveryMap
          listings={matchingListings}
          selectedPropertyId={selectedMapPropertyId}
          inspectedLocation={inspectedLocation}
          mapStyle={mapStyle}
          fitAllTrigger={fitAllTrigger}
          onSelectProperty={setSelectedMapPropertyId}
          onMapCoordinateTap={(coords) => void handleMapCoordinateTap(coords)}
        />

        {/* Floating Top HUD (Search, List/Map Toggle, Place Lookup, Filters, Full Screen) */}
        <div
          className={`absolute top-3 left-3 right-3 z-20 flex flex-col gap-2 pointer-events-none ${
            isFullScreenMap ? "max-w-3xl mx-auto" : ""
          }`}
        >
          <div className="bg-white/95 backdrop-blur-md border border-[#E6E4DD] rounded-2xl shadow-[0_10px_30px_rgba(15,23,42,0.14)] p-2.5 flex flex-col gap-2 pointer-events-auto">
            {/* Row 1: Back, List/Map Toggle, Expand/Collapse */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsFullScreenMap(false);
                  onBack();
                }}
                aria-label="Back to account"
                className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A] shrink-0"
              >
                <ArrowLeft className="w-[18px] h-[18px]" />
              </button>

              <div className="flex items-center bg-[#EAE7DF] rounded-xl p-1 gap-1">
                <button
                  type="button"
                  onClick={() => switchViewMode("list")}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
                >
                  <List className="w-3.5 h-3.5" />
                  <span>List View</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchViewMode("map")}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 bg-[#0F5132] text-white whitespace-nowrap"
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Map View</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsFullScreenMap((prev) => !prev)}
                aria-label={
                  isFullScreenMap ? "Exit full screen map" : "Expand full screen map"
                }
                className="h-9 px-2.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#EAE7DF] text-[11px] font-semibold text-[#0F172A] flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                {isFullScreenMap ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5 text-[#0F5132]" />
                    <span className="hidden sm:inline">Exit Full Screen</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5 text-[#0F5132]" />
                    <span>Full Screen</span>
                  </>
                )}
              </button>
            </div>

            {/* Row 2: Live Location & Parish Search + Filters */}
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={filters.searchQuery}
                  onFocus={() => setShowPlaceDropdown(true)}
                  onChange={(e) => {
                    setShowPlaceDropdown(true);
                    setFilters((prev) => ({
                      ...prev,
                      searchQuery: e.target.value,
                    }));
                  }}
                  placeholder="Search parish or lookup Uganda place (e.g. Ntinda, Kira, Entebbe)..."
                  className="w-full h-10 pl-9 pr-8 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] focus:bg-white focus:border-[#0F5132] outline-none text-[12px] text-[#0F172A]"
                />
                {filters.searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, searchQuery: "" }));
                      setPlaceResults([]);
                      setShowPlaceDropdown(false);
                    }}
                    aria-label="Clear search"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] absolute right-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowPlaceDropdown(false);
                  setShowFiltersPanel((prev) => !prev);
                }}
                aria-label="Toggle discovery filters"
                className={`h-10 px-3 rounded-xl border text-[12px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap ${
                  showFiltersPanel || activeFilterCount > 0
                    ? "bg-[#0F5132] border-[#0F5132] text-white"
                    : "bg-[#F7F6F2] border-[#E6E4DD] text-[#0F172A]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="font-mono tabular-nums">
                    ({activeFilterCount})
                  </span>
                )}
              </button>
            </div>

            {/* Compact Pin / Coordinate Status Strip */}
            <div className="flex items-center justify-between text-[11px] text-[#475569] px-0.5">
              <span className="font-medium tabular-nums">
                {matchingListings.length} active{" "}
                {matchingListings.length === 1 ? "pin" : "pins"} · Tap map for lat/long &amp; place name
              </span>
              {inspectedLocation && (
                <button
                  type="button"
                  onClick={() => setInspectedLocation(null)}
                  className="text-[#0F5132] font-semibold hover:underline"
                >
                  Clear Pin
                </button>
              )}
            </div>
          </div>

          {/* Live Nominatim Place Suggestions Dropdown */}
          {showPlaceDropdown &&
            filters.searchQuery.trim().length >= 2 &&
            (isSearchingPlaces ||
              placeResults.length > 0 ||
              placeSearchError) && (
              <div className="bg-white/95 backdrop-blur-md border border-[#E6E4DD] rounded-2xl shadow-[0_12px_32px_rgba(15,23,42,0.18)] p-2 pointer-events-auto max-h-60 overflow-y-auto thin-scroll">
                <div className="px-2 py-1 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    Live Uganda Locations (OpenStreetMap)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPlaceDropdown(false)}
                    className="text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A]"
                  >
                    Close
                  </button>
                </div>

                {isSearchingPlaces ? (
                  <div className="p-3 flex items-center gap-2 text-[12px] text-[#0F5132] font-medium">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Fetching place coordinates...</span>
                  </div>
                ) : placeSearchError ? (
                  <div className="p-2.5 text-[12px] text-[#B91C1C]">
                    {placeSearchError}
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {placeResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => handleSelectPlaceResult(place)}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#E6F4EC]/70 flex items-start justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-bold text-[#0F172A] truncate">
                            {place.name}
                          </div>
                          <div className="text-[11px] text-[#475569] truncate">
                            {place.displayName}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono font-semibold text-[#0F5132] bg-[#E6F4EC] px-2 py-0.5 rounded-md shrink-0 tabular-nums">
                          {place.latitude.toFixed(4)},{" "}
                          {place.longitude.toFixed(4)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

          {/* Floating Filter Drawer inside Map View */}
          {showFiltersPanel && (
            <div className="bg-white/95 backdrop-blur-md border border-[#E6E4DD] rounded-2xl shadow-[0_14px_34px_rgba(15,23,42,0.18)] p-3.5 pointer-events-auto max-h-[55vh] overflow-y-auto thin-scroll">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-bold text-[#0F172A]">
                  Filter Map Pins
                </span>
                <button
                  type="button"
                  onClick={() => setShowFiltersPanel(false)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[#F1EFEA] text-[#475569]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderFilterDrawerContent()}
            </div>
          )}

          {locationNotice && (
            <div className="bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-xl px-3 py-2 text-[11px] text-[#6E3900] flex items-center justify-between gap-2 pointer-events-auto">
              <span>{locationNotice}</span>
              <button
                type="button"
                onClick={() => setLocationNotice(null)}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Right Floating Map Controls: GPS Locate, Streets/Satellite, Fit All */}
        <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={isLocatingGps}
            title="Fetch my GPS coordinates & place name"
            aria-label="Locate me"
            className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-md border border-[#E6E4DD] shadow-md flex items-center justify-center text-[#0F5132] hover:bg-[#E6F4EC]"
          >
            {isLocatingGps ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LocateFixed className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setMapStyle((prev) =>
                prev === "streets" ? "satellite" : "streets"
              )
            }
            title={`Switch to ${mapStyle === "streets" ? "Satellite" : "Street"} map`}
            aria-label="Toggle map style"
            className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-md border border-[#E6E4DD] shadow-md flex items-center justify-center text-[#0F172A] hover:bg-[#F1EFEA]"
          >
            <Layers className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setInspectedLocation(null);
              setSelectedMapPropertyId(null);
              setFitAllTrigger((n) => n + 1);
            }}
            title="Fit all active pins"
            aria-label="Fit all pins"
            className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-md border border-[#E6E4DD] shadow-md flex items-center justify-center text-[#0F172A] hover:bg-[#F1EFEA]"
          >
            <Compass className="w-4 h-4" />
          </button>
        </div>

        {/* Empty State Floating Over Map (US-302) */}
        {matchingListings.length === 0 && !inspectedLocation && (
          <div className="absolute inset-x-4 bottom-6 z-20 flex justify-center pointer-events-none">
            <div className="w-full max-w-md bg-white/95 backdrop-blur-md border border-[#E6E4DD] rounded-2xl shadow-xl p-5 text-center flex flex-col items-center gap-2.5 pointer-events-auto">
              <div className="w-10 h-10 rounded-xl bg-[#EAE7DF] flex items-center justify-center">
                <MapPin className="w-5 h-5 text-[#475569]" />
              </div>
              <div>
                <p className="text-[14px] font-bold text-[#0F172A]">
                  No matching properties
                </p>
                <p className="text-[12px] leading-[18px] text-[#475569] mt-0.5">
                  Adjust your neighborhood search or reset filters to show rental pins.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="h-9 px-4 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[12px] font-semibold transition-colors"
              >
                Reset Filters
              </button>
            </div>
          </div>
        )}

        {/* Bottom Floating Fetched Location Data Card (Lat, Long, Place Name) */}
        {inspectedLocation && !selectedMapProperty && (
          <div
            className={`absolute left-3 right-3 bottom-3 z-20 pointer-events-none ${
              isFullScreenMap ? "max-w-xl mx-auto" : ""
            }`}
          >
            <div className="bg-white/95 backdrop-blur-md border border-[#E6E4DD] rounded-2xl shadow-[0_14px_36px_rgba(15,23,42,0.2)] p-3.5 flex flex-col gap-2 pointer-events-auto">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                    <span className="text-[13px] font-bold text-[#0F172A] truncate">
                      {inspectedLocation.name}
                    </span>
                    {isResolvingCoords && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F5132] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#475569] truncate mt-0.5">
                    {inspectedLocation.displayName}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectedLocation(null)}
                  aria-label="Close location inspector"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F1EFEA]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E6E4DD]">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyCoordinates(
                      inspectedLocation.latitude,
                      inspectedLocation.longitude
                    )
                  }
                  className="h-7 px-2.5 rounded-lg bg-[#F7F6F2] border border-[#E6E4DD] text-[11px] font-mono font-semibold text-[#0F5132] flex items-center gap-1.5 tabular-nums"
                >
                  {copiedCoords ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Copied coords</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>
                        Lat {inspectedLocation.latitude.toFixed(5)} · Lng{" "}
                        {inspectedLocation.longitude.toFixed(5)}
                      </span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  {nearestToInspected && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMapPropertyId(nearestToInspected.listing.id)
                      }
                      className="h-7 px-2.5 rounded-lg bg-[#E6F4EC] text-[#0F5132] text-[11px] font-semibold"
                    >
                      Nearest ({nearestToInspected.distanceKm} km)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({
                        ...prev,
                        searchQuery: inspectedLocation.parishZone,
                      }));
                      setShowPlaceDropdown(false);
                    }}
                    className="h-7 px-2.5 rounded-lg bg-[#0F5132] text-white text-[11px] font-semibold"
                  >
                    Filter Area
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Floating Property Pin Preview Card (US-302) */}
        {selectedMapProperty && (
          <div
            className={`absolute left-3 right-3 bottom-3 z-20 pointer-events-none ${
              isFullScreenMap ? "max-w-xl mx-auto" : ""
            }`}
          >
            <div className="bg-white border border-[#E6E4DD] rounded-2xl shadow-[0_14px_36px_rgba(15,23,42,0.22)] overflow-hidden pointer-events-auto">
              <div className="p-3 flex gap-3">
                <div className="w-24 h-24 rounded-xl overflow-hidden bg-[#EAE7DF] shrink-0">
                  {selectedMapProperty.media?.[0] &&
                  !failedImages[selectedMapProperty.media[0].url] ? (
                    <img
                      src={selectedMapProperty.media[0].url}
                      alt={selectedMapProperty.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        markImageFailed(selectedMapProperty.media[0].url)
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#0F5132] flex items-center justify-center text-white">
                      <Home className="w-5 h-5" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[14px] font-bold text-[#0F5132] tabular-nums">
                        {formatUgx(selectedMapProperty.priceUgx)}
                        <span className="text-[11px] font-normal text-[#475569]">
                          /
                          {selectedMapProperty.billingCycle === "semester"
                            ? "sem"
                            : "mo"}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedMapPropertyId(null)}
                        aria-label="Close pin preview"
                        className="w-6 h-6 rounded-md flex items-center justify-center text-[#64748B] hover:bg-[#F1EFEA]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h4 className="text-[13px] font-bold text-[#0F172A] truncate mt-0.5">
                      {selectedMapProperty.title}
                    </h4>

                    <p className="text-[11px] text-[#475569] truncate">
                      {selectedMapProperty.location.parishZone} ·{" "}
                      {selectedMapProperty.location.district} ·{" "}
                      {inferBedroomCount(selectedMapProperty)}{" "}
                      {inferBedroomCount(selectedMapProperty) === 1
                        ? "Bed"
                        : "Beds"}
                      {inspectedLocation
                        ? ` · ${calculateDistanceKm(
                            inspectedLocation.latitude,
                            inspectedLocation.longitude,
                            selectedMapProperty.location.latitude,
                            selectedMapProperty.location.longitude
                          )} km`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5">
                    <span className="text-[10px] font-mono text-[#0F5132] truncate tabular-nums">
                      {selectedMapProperty.location.latitude.toFixed(4)},{" "}
                      {selectedMapProperty.location.longitude.toFixed(4)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openDetail(selectedMapProperty)}
                      className="h-7 px-3 rounded-lg bg-[#0F5132] hover:bg-[#093622] text-white text-[11px] font-semibold shrink-0 whitespace-nowrap"
                    >
                      Details
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== PAGINATED LIST VIEW (US-301) ====================
  return (
    <div className="flex flex-col min-h-full bg-[#F7F6F2]">
      {/* Sticky Top Header with List / Map Toggle */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E6E4DD] px-3.5 h-14 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to account"
          className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A] shrink-0"
        >
          <ArrowLeft className="w-[20px] h-[20px]" />
        </button>

        {/* US-302: List View / Map View Switcher */}
        <div className="flex items-center bg-[#EAE7DF] rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={() => switchViewMode("list")}
            className="h-8 px-3 rounded-lg text-[12px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap bg-[#0F5132] text-white"
          >
            <List className="w-3.5 h-3.5" />
            <span>List View</span>
          </button>
          <button
            type="button"
            onClick={() => switchViewMode("map")}
            className="h-8 px-3 rounded-lg text-[12px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap text-[#475569] hover:text-[#0F172A]"
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>Map View</span>
          </button>
        </div>

        {onRefresh ? (
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={isLoading}
            aria-label="Refresh active listings"
            className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#475569] shrink-0 disabled:opacity-50"
          >
            <RefreshCw
              className={`w-[17px] h-[17px] ${isLoading ? "animate-spin text-[#0F5132]" : ""}`}
            />
          </button>
        ) : (
          <div className="w-11 shrink-0" />
        )}
      </div>

      {/* Neighborhood / Parish Search & Filter Bar */}
      <div className="bg-white border-b border-[#E6E4DD] px-4 pt-3 pb-3 flex flex-col gap-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 flex items-center">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={filters.searchQuery}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  searchQuery: e.target.value,
                }))
              }
              placeholder="Search parish, neighborhood, or zone..."
              className="w-full h-11 pl-9 pr-9 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] focus:bg-white focus:border-[#0F5132] outline-none text-[13px] text-[#0F172A]"
            />
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, searchQuery: "" }))
                }
                aria-label="Clear neighborhood search"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] absolute right-1"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersPanel((prev) => !prev)}
            aria-label="Toggle discovery filters"
            className={`h-11 px-3 rounded-xl border text-[12px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap ${
              showFiltersPanel || activeFilterCount > 0
                ? "bg-[#0F5132] border-[#0F5132] text-white"
                : "bg-[#F7F6F2] border-[#E6E4DD] text-[#0F172A]"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="font-mono tabular-nums">
                ({activeFilterCount})
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll">
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() =>
                setFilters((prev) => ({ ...prev, category: cat.id }))
              }
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filters.category === cat.id
                  ? "bg-[#E6F4EC] border-[#0F5132] text-[#0F5132]"
                  : "bg-white border-[#E6E4DD] text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {showFiltersPanel && (
          <div className="pt-2.5 border-t border-[#E6E4DD]">
            {renderFilterDrawerContent()}
          </div>
        )}
      </div>

      {/* Inline Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="mx-4 mt-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 text-[12px] text-[#7F1D1D] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
          <span className="flex-1">{errorMessage}</span>
        </div>
      )}

      {/* Paginated List */}
      <div className="px-4 pt-3 pb-8 flex flex-col gap-3">
        <div className="flex items-center justify-between text-[12px] text-[#475569] px-0.5">
          <span className="font-medium tabular-nums">
            Showing {paginated.items.length} of {matchingListings.length} active{" "}
            {matchingListings.length === 1 ? "property" : "properties"}
          </span>
          {(filters.searchQuery || activeFilterCount > 0) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-[12px] font-semibold text-[#0F5132] hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>

        {isLoading && paginated.items.length === 0 ? (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-2.5">
            <Loader2 className="w-6 h-6 text-[#0F5132] animate-spin" />
            <p className="text-[13px] font-semibold text-[#0F172A]">
              Loading active properties...
            </p>
          </div>
        ) : matchingListings.length === 0 ? (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-7 text-center flex flex-col items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#EAE7DF] flex items-center justify-center">
              <Home className="w-5 h-5 text-[#475569]" />
            </div>
            <div>
              <p className="text-[14px] font-bold text-[#0F172A]">
                No matching properties
              </p>
              <p className="text-[12px] leading-[18px] text-[#475569] mt-1">
                Try another parish or reset your price, bedroom, and utility filters.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-10 px-4 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            {paginated.items.map((item) => {
              const cover = item.media?.[0];
              const beds = inferBedroomCount(item);
              const utilitiesSummary = item.utilities
                .slice(0, 2)
                .map((u) => UTILITY_LABELS[u])
                .join(" · ");

              return (
                <article
                  key={item.id}
                  className="bg-white border border-[#E6E4DD] rounded-2xl overflow-hidden transition-colors hover:border-[#0F5132]/40"
                >
                  <button
                    type="button"
                    onClick={() => openDetail(item)}
                    className="w-full text-left block"
                  >
                    <div className="relative aspect-[16/10] bg-[#EAE7DF]">
                      {cover && !failedImages[cover.url] ? (
                        <img
                          src={cover.url}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => markImageFailed(cover.url)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0F5132] to-[#1C1B18] text-white p-4">
                          <Home className="w-7 h-7 mb-1.5 opacity-90" />
                          <span className="text-[12px] font-semibold text-center">
                            {item.location.parishZone} · {item.location.district}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[17px] font-bold text-[#0F5132] tabular-nums">
                          {formatUgx(item.priceUgx)}
                          <span className="text-[12px] font-medium text-[#475569]">
                            {" "}
                            / {item.billingCycle === "semester" ? "sem" : "mo"}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 text-[12px] font-semibold text-[#475569] tabular-nums">
                          <BedDouble className="w-3.5 h-3.5 text-[#0F5132]" />
                          <span>
                            {beds} {beds === 1 ? "Bed" : "Beds"}
                          </span>
                        </span>
                      </div>

                      <h3 className="text-[15px] font-bold text-[#0F172A] leading-[20px]">
                        {item.title}
                      </h3>

                      <div className="flex items-center justify-between gap-2 text-[12px] text-[#475569]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <MapPin className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                          <span className="truncate">
                            {item.location.parishZone} · {item.location.district}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[#64748B] shrink-0 tabular-nums">
                          {item.location.latitude.toFixed(3)},{" "}
                          {item.location.longitude.toFixed(3)}
                        </span>
                      </div>

                      <p className="text-[12px] text-[#475569] truncate">
                        {CATEGORY_LABELS[item.category]}
                        {utilitiesSummary ? ` · ${utilitiesSummary}` : ""}
                      </p>
                    </div>
                  </button>
                </article>
              );
            })}

            {(paginated.hasMore || hasMoreRemote) && (
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={isLoadingMore}
                className="h-11 rounded-xl border border-[#E6E4DD] bg-white hover:bg-[#F1EFEA] text-[13px] font-semibold text-[#0F5132] flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading next batch...</span>
                  </>
                ) : (
                  <span>Load More Properties</span>
                )}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
