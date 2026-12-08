import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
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
  BedDouble,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Home,
  Layers,
  List,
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
} from "lucide-react-native";
import { LeafletMapPickerWebView } from "../components/LeafletMapPickerWebView";
import {
  TenantDiscoveryMapWebView,
  type MapBasemapStyle,
} from "../components/TenantDiscoveryMapWebView";
import {
  calculateDistanceKm,
  reverseGeocodeLocation,
  searchUgandaLocations,
  type GeocodedPlace,
} from "../services/locationService";
import type {
  PropertyCategory,
  PropertyListing,
  PropertySecurityFeature,
  PropertyUtility,
} from "../types/property";
import {
  DEFAULT_DISCOVERY_FILTERS,
  DISCOVERY_PAGE_SIZE,
  countActiveDiscoveryFilters,
  filterDiscoveryListings,
  inferBedroomCount,
  paginateListings,
  type BedroomFilter,
  type TenantDiscoveryFilters,
} from "../utils/tenantDiscovery";

export interface TenantBrowseScreenProps {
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

export const TenantBrowseScreen: React.FC<TenantBrowseScreenProps> = ({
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
  const [showPlaceDropdown, setShowPlaceDropdown] = useState(false);
  const [inspectedLocation, setInspectedLocation] =
    useState<GeocodedPlace | null>(null);
  const [isResolvingCoords, setIsResolvingCoords] = useState(false);
  const [detailResolvedPlace, setDetailResolvedPlace] =
    useState<GeocodedPlace | null>(null);

  const matchingListings = useMemo(
    () => filterDiscoveryListings(listings, filters),
    [listings, filters]
  );

  useEffect(() => {
    setVisibleCount(DISCOVERY_PAGE_SIZE);
  }, [filters]);

  useEffect(() => {
    const query = filters.searchQuery.trim();
    if (viewMode !== "map" || query.length < 2) {
      setPlaceResults([]);
      setIsSearchingPlaces(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingPlaces(true);
      try {
        const results = await searchUgandaLocations(query);
        setPlaceResults(results);
      } catch {
        setPlaceResults([]);
      } finally {
        setIsSearchingPlaces(false);
      }
    }, 350);

    return () => clearTimeout(timer);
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

  useEffect(() => {
    if (!detailProperty) {
      setDetailResolvedPlace(null);
      return;
    }
    void reverseGeocodeLocation(
      detailProperty.location.latitude,
      detailProperty.location.longitude
    ).then((place) => setDetailResolvedPlace(place));
  }, [detailProperty?.id]);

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
    setIsFullScreenMap(false);
    setDetailPropertyId(listing.id);
    setGalleryIndex(0);
  };

  const handleMapCoordinateTap = async (coords: {
    latitude: number;
    longitude: number;
  }) => {
    setSelectedMapPropertyId(null);
    setShowPlaceDropdown(false);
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

  // ==================== PROPERTY OVERVIEW (READ-ONLY SPRINT 3) ====================
  if (detailProperty) {
    const photos = detailProperty.media ?? [];
    const safeIndex =
      photos.length > 0 ? Math.min(galleryIndex, photos.length - 1) : 0;
    const currentPhoto = photos[safeIndex];
    const beds = inferBedroomCount(detailProperty);

    return (
      <SafeAreaView className="flex-1 bg-[#F7F6F2]">
        <View className="flex-row items-center justify-between px-4 h-14 bg-white border-b border-[#E6E4DD]">
          <Pressable
            onPress={() => setDetailPropertyId(null)}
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
            {detailProperty.location.parishZone},{" "}
            {detailProperty.location.district}
          </Text>
          <View className="w-11" />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="px-4 pt-4 pb-10 gap-4"
        >
          <View className="bg-white border border-[#E6E4DD] rounded-2xl overflow-hidden">
            <View className="relative h-[220px] bg-[#EAE7DF]">
              {currentPhoto && !failedImages[currentPhoto.url] ? (
                <Image
                  source={{ uri: currentPhoto.url }}
                  resizeMode="cover"
                  onError={() => markImageFailed(currentPhoto.url)}
                  className="w-full h-full"
                />
              ) : (
                <View className="w-full h-full bg-[#0F5132] items-center justify-center p-4">
                  <Home size={28} color="#FFFFFF" />
                  <Text className="text-[13px] font-semibold text-white mt-2 text-center">
                    {detailProperty.title}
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
                    className="absolute left-2.5 top-[92px] w-9 h-9 rounded-full bg-black/55 items-center justify-center"
                  >
                    <ChevronLeft size={18} color="#FFFFFF" />
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      setGalleryIndex((prev) =>
                        prev === photos.length - 1 ? 0 : prev + 1
                      )
                    }
                    className="absolute right-2.5 top-[92px] w-9 h-9 rounded-full bg-black/55 items-center justify-center"
                  >
                    <ChevronRight size={18} color="#FFFFFF" />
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
                    {!failedImages[photo.url] ? (
                      <Image
                        source={{ uri: photo.url }}
                        resizeMode="cover"
                        onError={() => markImageFailed(photo.url)}
                        className="w-full h-full"
                      />
                    ) : (
                      <View className="w-full h-full bg-[#EAE7DF] items-center justify-center">
                        <Text className="text-[10px] font-mono text-[#475569]">
                          #{idx + 1}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>

          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-4 gap-2.5">
            <View className="flex-row items-baseline justify-between gap-2">
              <Text className="text-[20px] font-bold text-[#0F5132] tabular-nums">
                {formatUgx(detailProperty.priceUgx)}
                <Text className="text-[12px] font-medium text-[#475569]">
                  {" "}
                  / {detailProperty.billingCycle === "semester" ? "semester" : "month"}
                </Text>
              </Text>
              <Text className="text-[12px] font-semibold text-[#475569] tabular-nums">
                {beds} {beds === 1 ? "Bed" : "Beds"} ·{" "}
                {CATEGORY_LABELS[detailProperty.category]}
              </Text>
            </View>

            <Text className="text-[16px] font-bold text-[#0F172A] leading-[22px]">
              {detailProperty.title}
            </Text>

            <View className="flex-row items-center gap-1.5">
              <MapPin size={15} color="#0F5132" />
              <Text className="text-[13px] text-[#475569]">
                {detailProperty.location.parishZone} ·{" "}
                {detailProperty.location.district} District
              </Text>
            </View>

            <View className="pt-2.5 border-t border-[#E6E4DD] flex-row items-center gap-2">
              <ShieldCheck size={16} color="#0F5132" />
              <Text className="text-[12px] font-semibold text-[#0F5132]">
                Verified Active Listing
              </Text>
            </View>
          </View>

          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-4">
            <Text className="text-[13px] font-bold text-[#0F172A] mb-1.5">
              Description
            </Text>
            <Text className="text-[13px] leading-[20px] text-[#475569]">
              {detailProperty.description}
            </Text>
          </View>

          <View className="bg-white border border-[#E6E4DD] rounded-2xl p-4 gap-3">
            <Text className="text-[13px] font-bold text-[#0F172A]">
              Utilities &amp; Security
            </Text>
            <View className="flex-row flex-wrap gap-y-2.5">
              {detailProperty.utilities.map((util) => (
                <View key={util} className="w-1/2 flex-row items-center gap-2">
                  <CheckCircle2 size={15} color="#0F5132" />
                  <Text className="text-[12px] text-[#0F172A]">
                    {UTILITY_LABELS[util]}
                  </Text>
                </View>
              ))}
              {detailProperty.securityFeatures.map((sec) => (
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
                Neighbourhood Location &amp; Coordinates
              </Text>
              <Text className="text-[11px] font-mono font-semibold text-[#0F5132] tabular-nums">
                {detailProperty.location.latitude.toFixed(4)},{" "}
                {detailProperty.location.longitude.toFixed(4)}
              </Text>
            </View>
            {detailResolvedPlace ? (
              <View className="rounded-xl bg-[#F7F6F2] border border-[#E6E4DD] p-2.5">
                <Text className="text-[12px] font-semibold text-[#0F172A]">
                  {detailResolvedPlace.name}
                </Text>
                <Text className="text-[11px] text-[#475569] mt-0.5">
                  {detailResolvedPlace.displayName}
                </Text>
              </View>
            ) : null}
            <LeafletMapPickerWebView
              latitude={detailProperty.location.latitude}
              longitude={detailProperty.location.longitude}
              readOnly
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const renderFiltersModalOrSection = () => (
    <View className="gap-3">
      <View>
        <View className="flex-row items-center justify-between mb-1.5">
          <Text className="text-[11px] font-bold uppercase text-[#475569]">
            Rent Range (UGX)
          </Text>
          {activeFilterCount > 0 && (
            <Pressable onPress={handleResetFilters}>
              <Text className="text-[11px] font-semibold text-[#0F5132]">
                Reset Filters
              </Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-1.5 mb-2"
        >
          {PRICE_PRESETS.map((preset) => {
            const isActive =
              filters.minPriceUgx === preset.min &&
              filters.maxPriceUgx === preset.max;
            return (
              <Pressable
                key={preset.id}
                onPress={() =>
                  setFilters((prev) => ({
                    ...prev,
                    minPriceUgx: preset.min,
                    maxPriceUgx: preset.max,
                  }))
                }
                className={`h-8 px-2.5 rounded-lg border items-center justify-center ${
                  isActive
                    ? "bg-[#0F5132] border-[#0F5132]"
                    : "bg-[#F7F6F2] border-[#E6E4DD]"
                }`}
              >
                <Text
                  className={`text-[11px] font-semibold ${
                    isActive ? "text-white" : "text-[#475569]"
                  }`}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View className="flex-row gap-2">
          <TextInput
            keyboardType="numeric"
            value={
              filters.minPriceUgx !== null ? String(filters.minPriceUgx) : ""
            }
            onChangeText={(text) => {
              const clean = text.replace(/[^0-9]/g, "");
              setFilters((prev) => ({
                ...prev,
                minPriceUgx: clean ? Number(clean) : null,
              }));
            }}
            placeholder="Min UGX"
            className="flex-1 h-9 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] text-[12px] text-[#0F172A] tabular-nums"
          />
          <TextInput
            keyboardType="numeric"
            value={
              filters.maxPriceUgx !== null ? String(filters.maxPriceUgx) : ""
            }
            onChangeText={(text) => {
              const clean = text.replace(/[^0-9]/g, "");
              setFilters((prev) => ({
                ...prev,
                maxPriceUgx: clean ? Number(clean) : null,
              }));
            }}
            placeholder="Max UGX"
            className="flex-1 h-9 px-2.5 rounded-lg border border-[#E6E4DD] bg-[#F7F6F2] text-[12px] text-[#0F172A] tabular-nums"
          />
        </View>
      </View>

      <View>
        <Text className="text-[11px] font-bold uppercase text-[#475569] mb-1.5">
          Bedrooms
        </Text>
        <View className="flex-row gap-1.5">
          {BEDROOM_OPTIONS.map((opt) => (
            <Pressable
              key={String(opt.id)}
              onPress={() =>
                setFilters((prev) => ({ ...prev, bedrooms: opt.id }))
              }
              className={`flex-1 h-8 rounded-lg border items-center justify-center ${
                filters.bedrooms === opt.id
                  ? "bg-[#0F5132] border-[#0F5132]"
                  : "bg-[#F7F6F2] border-[#E6E4DD]"
              }`}
            >
              <Text
                className={`text-[11px] font-semibold ${
                  filters.bedrooms === opt.id ? "text-white" : "text-[#475569]"
                }`}
              >
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View>
        <Text className="text-[11px] font-bold uppercase text-[#475569] mb-1.5">
          Required Utilities
        </Text>
        <View className="flex-row flex-wrap gap-1.5">
          {UTILITY_OPTIONS.map((util) => {
            const selected = filters.utilities.includes(util.id);
            return (
              <Pressable
                key={util.id}
                onPress={() => toggleUtility(util.id)}
                className={`w-[48%] h-8 px-2 rounded-lg border items-center justify-center ${
                  selected
                    ? "bg-[#E6F4EC] border-[#0F5132]"
                    : "bg-[#F7F6F2] border-[#E6E4DD]"
                }`}
              >
                <Text
                  className={`text-[11px] font-semibold ${
                    selected ? "text-[#0F5132]" : "text-[#475569]"
                  }`}
                >
                  {util.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );

  // ==================== FULL-SCREEN MAP VIEW CONTENT ====================
  const renderMapExperience = () => (
    <SafeAreaView className="flex-1 bg-[#EAE7DF]">
      <View className="flex-1 relative">
        <TenantDiscoveryMapWebView
          listings={matchingListings}
          selectedPropertyId={selectedMapPropertyId}
          inspectedLocation={inspectedLocation}
          mapStyle={mapStyle}
          onSelectProperty={setSelectedMapPropertyId}
          onMapCoordinateTap={(coords) => void handleMapCoordinateTap(coords)}
        />

        {/* Floating Top HUD */}
        <View className="absolute top-3 left-3 right-3 gap-2">
          <View className="bg-white/95 border border-[#E6E4DD] rounded-2xl p-2.5 gap-2 shadow-lg">
            <View className="flex-row items-center justify-between gap-2">
              <Pressable
                onPress={() => {
                  setIsFullScreenMap(false);
                  onBack();
                }}
                className="w-9 h-9 rounded-xl items-center justify-center bg-[#F7F6F2]"
              >
                <ArrowLeft size={18} color="#0F172A" />
              </Pressable>

              <View className="flex-row bg-[#EAE7DF] rounded-xl p-1 gap-1">
                <Pressable
                  onPress={() => switchViewMode("list")}
                  className="h-7 px-2.5 rounded-lg flex-row items-center gap-1"
                >
                  <List size={13} color="#475569" />
                  <Text className="text-[11px] font-semibold text-[#475569]">
                    List View
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchViewMode("map")}
                  className="h-7 px-2.5 rounded-lg bg-[#0F5132] flex-row items-center gap-1"
                >
                  <MapIcon size={13} color="#FFFFFF" />
                  <Text className="text-[11px] font-semibold text-white">
                    Map View
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => setIsFullScreenMap((prev) => !prev)}
                className="w-9 h-9 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] items-center justify-center"
              >
                {isFullScreenMap ? (
                  <Minimize2 size={15} color="#0F5132" />
                ) : (
                  <Maximize2 size={15} color="#0F5132" />
                )}
              </Pressable>
            </View>

            <View className="flex-row items-center gap-2">
              <View className="flex-1 flex-row items-center h-10 px-3 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2]">
                <Search size={15} color="#64748B" />
                <TextInput
                  value={filters.searchQuery}
                  onFocus={() => setShowPlaceDropdown(true)}
                  onChangeText={(text) => {
                    setShowPlaceDropdown(true);
                    setFilters((prev) => ({ ...prev, searchQuery: text }));
                  }}
                  placeholder="Search parish or lookup Uganda place..."
                  className="flex-1 ml-2 text-[12px] text-[#0F172A]"
                />
                {filters.searchQuery ? (
                  <Pressable
                    onPress={() => {
                      setFilters((prev) => ({ ...prev, searchQuery: "" }));
                      setPlaceResults([]);
                      setShowPlaceDropdown(false);
                    }}
                  >
                    <X size={15} color="#64748B" />
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                onPress={() => setShowFiltersPanel((prev) => !prev)}
                className={`h-10 px-3 rounded-xl border flex-row items-center gap-1 ${
                  showFiltersPanel || activeFilterCount > 0
                    ? "bg-[#0F5132] border-[#0F5132]"
                    : "bg-[#F7F6F2] border-[#E6E4DD]"
                }`}
              >
                <SlidersHorizontal
                  size={14}
                  color={
                    showFiltersPanel || activeFilterCount > 0
                      ? "#FFFFFF"
                      : "#0F172A"
                  }
                />
                <Text
                  className={`text-[11px] font-semibold ${
                    showFiltersPanel || activeFilterCount > 0
                      ? "text-white"
                      : "text-[#0F172A]"
                  }`}
                >
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                </Text>
              </Pressable>
            </View>

            <Text className="text-[11px] text-[#475569] px-0.5 tabular-nums">
              {matchingListings.length} active{" "}
              {matchingListings.length === 1 ? "pin" : "pins"} · Tap map for lat/lng &amp; place name
            </Text>
          </View>

          {showPlaceDropdown &&
            filters.searchQuery.trim().length >= 2 &&
            (isSearchingPlaces || placeResults.length > 0) && (
              <View className="bg-white border border-[#E6E4DD] rounded-2xl p-2 shadow-lg max-h-52">
                {isSearchingPlaces ? (
                  <View className="p-2.5 flex-row items-center gap-2">
                    <ActivityIndicator size="small" color="#0F5132" />
                    <Text className="text-[12px] text-[#0F5132]">
                      Fetching Uganda place coordinates...
                    </Text>
                  </View>
                ) : (
                  <ScrollView>
                    {placeResults.map((place) => (
                      <Pressable
                        key={place.id}
                        onPress={() => {
                          setInspectedLocation(place);
                          setSelectedMapPropertyId(null);
                          setShowPlaceDropdown(false);
                        }}
                        className="px-2.5 py-2 rounded-xl flex-row items-center justify-between gap-2 active:bg-[#E6F4EC]"
                      >
                        <View className="flex-1">
                          <Text
                            numberOfLines={1}
                            className="text-[12px] font-bold text-[#0F172A]"
                          >
                            {place.name}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="text-[11px] text-[#475569]"
                          >
                            {place.displayName}
                          </Text>
                        </View>
                        <Text className="text-[10px] font-mono font-semibold text-[#0F5132] bg-[#E6F4EC] px-2 py-0.5 rounded-md">
                          {place.latitude.toFixed(4)},{" "}
                          {place.longitude.toFixed(4)}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}

          {showFiltersPanel && (
            <View className="bg-white border border-[#E6E4DD] rounded-2xl p-3.5 shadow-lg">
              {renderFiltersModalOrSection()}
            </View>
          )}
        </View>

        {/* Basemap Switcher */}
        <Pressable
          onPress={() =>
            setMapStyle((prev) => (prev === "streets" ? "satellite" : "streets"))
          }
          className="absolute right-3 top-1/2 w-10 h-10 rounded-xl bg-white border border-[#E6E4DD] shadow-md items-center justify-center"
        >
          <Layers size={16} color="#0F172A" />
        </Pressable>

        {matchingListings.length === 0 && !inspectedLocation && (
          <View className="absolute left-4 right-4 bottom-5 bg-white border border-[#E6E4DD] rounded-2xl p-5 items-center gap-2.5 shadow-lg">
            <MapPin size={20} color="#475569" />
            <Text className="text-[14px] font-bold text-[#0F172A]">
              No matching properties
            </Text>
            <Text className="text-[12px] text-[#475569] text-center">
              Adjust your search or reset filters to show rental pins.
            </Text>
            <Pressable
              onPress={handleResetFilters}
              className="h-9 px-4 rounded-xl bg-[#0F5132] items-center justify-center"
            >
              <Text className="text-[12px] font-semibold text-white">
                Reset Filters
              </Text>
            </Pressable>
          </View>
        )}

        {inspectedLocation && !selectedMapProperty && (
          <View className="absolute left-3 right-3 bottom-3 bg-white border border-[#E6E4DD] rounded-2xl p-3.5 gap-2 shadow-lg">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1">
                <View className="flex-row items-center gap-1.5">
                  <Navigation size={14} color="#D97706" />
                  <Text
                    numberOfLines={1}
                    className="text-[13px] font-bold text-[#0F172A] flex-1"
                  >
                    {inspectedLocation.name}
                  </Text>
                  {isResolvingCoords ? (
                    <ActivityIndicator size="small" color="#0F5132" />
                  ) : null}
                </View>
                <Text
                  numberOfLines={2}
                  className="text-[11px] text-[#475569] mt-0.5"
                >
                  {inspectedLocation.displayName}
                </Text>
              </View>
              <Pressable onPress={() => setInspectedLocation(null)}>
                <X size={16} color="#64748B" />
              </Pressable>
            </View>

            <View className="flex-row items-center justify-between pt-1.5 border-t border-[#E6E4DD]">
              <Text className="text-[11px] font-mono font-semibold text-[#0F5132] tabular-nums">
                Lat {inspectedLocation.latitude.toFixed(5)} · Lng{" "}
                {inspectedLocation.longitude.toFixed(5)}
              </Text>
              {nearestToInspected ? (
                <Pressable
                  onPress={() =>
                    setSelectedMapPropertyId(nearestToInspected.listing.id)
                  }
                  className="h-7 px-2.5 rounded-lg bg-[#E6F4EC] items-center justify-center"
                >
                  <Text className="text-[11px] font-semibold text-[#0F5132]">
                    Nearest ({nearestToInspected.distanceKm} km)
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}

        {selectedMapProperty && (
          <View className="absolute left-3 right-3 bottom-3 bg-white border border-[#E6E4DD] rounded-2xl p-3 flex-row gap-3 shadow-lg">
            <View className="w-24 h-24 rounded-xl overflow-hidden bg-[#EAE7DF]">
              {selectedMapProperty.media?.[0] &&
              !failedImages[selectedMapProperty.media[0].url] ? (
                <Image
                  source={{ uri: selectedMapProperty.media[0].url }}
                  resizeMode="cover"
                  onError={() =>
                    markImageFailed(selectedMapProperty.media[0].url)
                  }
                  className="w-full h-full"
                />
              ) : (
                <View className="w-full h-full bg-[#0F5132] items-center justify-center">
                  <Home size={20} color="#FFFFFF" />
                </View>
              )}
            </View>

            <View className="flex-1 justify-between">
              <View>
                <View className="flex-row items-start justify-between gap-2">
                  <Text className="text-[14px] font-bold text-[#0F5132] tabular-nums">
                    {formatUgx(selectedMapProperty.priceUgx)}
                    <Text className="text-[11px] font-normal text-[#475569]">
                      /
                      {selectedMapProperty.billingCycle === "semester"
                        ? "sem"
                        : "mo"}
                    </Text>
                  </Text>
                  <Pressable
                    onPress={() => setSelectedMapPropertyId(null)}
                    hitSlop={8}
                  >
                    <X size={16} color="#64748B" />
                  </Pressable>
                </View>

                <Text
                  numberOfLines={1}
                  className="text-[13px] font-bold text-[#0F172A] mt-0.5"
                >
                  {selectedMapProperty.title}
                </Text>

                <Text numberOfLines={1} className="text-[11px] text-[#475569]">
                  {selectedMapProperty.location.parishZone} ·{" "}
                  {inferBedroomCount(selectedMapProperty)}{" "}
                  {inferBedroomCount(selectedMapProperty) === 1 ? "Bed" : "Beds"}
                </Text>
              </View>

              <View className="flex-row items-center justify-between gap-2 pt-1">
                <Text
                  numberOfLines={1}
                  className="flex-1 text-[10px] font-mono text-[#0F5132] tabular-nums"
                >
                  {selectedMapProperty.location.latitude.toFixed(4)},{" "}
                  {selectedMapProperty.location.longitude.toFixed(4)}
                </Text>
                <Pressable
                  onPress={() => openDetail(selectedMapProperty)}
                  className="h-8 px-3 rounded-lg bg-[#0F5132] items-center justify-center"
                >
                  <Text className="text-[11px] font-semibold text-white">
                    Details
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );

  // Full-Screen Map Modal on Mobile
  if (viewMode === "map") {
    return (
      <>
        <Modal
          visible={isFullScreenMap}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setIsFullScreenMap(false)}
        >
          {renderMapExperience()}
        </Modal>
        {!isFullScreenMap ? renderMapExperience() : <View className="flex-1 bg-[#EAE7DF]" />}
      </>
    );
  }

  // ==================== PAGINATED LIST VIEW (US-301) ====================
  return (
    <SafeAreaView className="flex-1 bg-[#F7F6F2]">
      {/* Header with List / Map Toggle */}
      <View className="flex-row items-center justify-between px-3.5 h-14 bg-white border-b border-[#E6E4DD]">
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to account"
          className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1EFEA]"
        >
          <ArrowLeft size={22} color="#0F172A" />
        </Pressable>

        <View className="flex-row bg-[#EAE7DF] rounded-xl p-1 gap-1">
          <Pressable
            onPress={() => switchViewMode("list")}
            className="h-8 px-3 rounded-lg flex-row items-center gap-1.5 bg-[#0F5132]"
          >
            <List size={14} color="#FFFFFF" />
            <Text className="text-[12px] font-semibold text-white">
              List View
            </Text>
          </Pressable>

          <Pressable
            onPress={() => switchViewMode("map")}
            className="h-8 px-3 rounded-lg flex-row items-center gap-1.5"
          >
            <MapIcon size={14} color="#475569" />
            <Text className="text-[12px] font-semibold text-[#475569]">
              Map View
            </Text>
          </Pressable>
        </View>

        {onRefresh ? (
          <Pressable
            onPress={() => void onRefresh()}
            disabled={isLoading}
            accessibilityLabel="Refresh active listings"
            className="w-11 h-11 rounded-xl items-center justify-center active:bg-[#F1EFEA]"
          >
            <RefreshCw size={18} color="#475569" />
          </Pressable>
        ) : (
          <View className="w-11" />
        )}
      </View>

      {/* Search & Filters */}
      <View className="bg-white border-b border-[#E6E4DD] px-4 pt-3 pb-3 gap-2.5">
        <View className="flex-row items-center gap-2">
          <View className="flex-1 flex-row items-center h-11 px-3 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2]">
            <Search size={16} color="#64748B" />
            <TextInput
              value={filters.searchQuery}
              onChangeText={(text) =>
                setFilters((prev) => ({ ...prev, searchQuery: text }))
              }
              placeholder="Search parish, neighborhood, or zone..."
              className="flex-1 ml-2 text-[13px] text-[#0F172A]"
            />
            {filters.searchQuery ? (
              <Pressable
                onPress={() =>
                  setFilters((prev) => ({ ...prev, searchQuery: "" }))
                }
                hitSlop={8}
              >
                <X size={16} color="#64748B" />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() => setShowFiltersPanel((prev) => !prev)}
            className={`h-11 px-3 rounded-xl border flex-row items-center gap-1.5 ${
              showFiltersPanel || activeFilterCount > 0
                ? "bg-[#0F5132] border-[#0F5132]"
                : "bg-[#F7F6F2] border-[#E6E4DD]"
            }`}
          >
            <SlidersHorizontal
              size={15}
              color={
                showFiltersPanel || activeFilterCount > 0
                  ? "#FFFFFF"
                  : "#0F172A"
              }
            />
            <Text
              className={`text-[12px] font-semibold ${
                showFiltersPanel || activeFilterCount > 0
                  ? "text-white"
                  : "text-[#0F172A]"
              }`}
            >
              Filters
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-1.5"
        >
          {CATEGORY_OPTIONS.map((cat) => (
            <Pressable
              key={cat.id}
              onPress={() =>
                setFilters((prev) => ({ ...prev, category: cat.id }))
              }
              className={`h-8 px-2.5 rounded-lg border items-center justify-center ${
                filters.category === cat.id
                  ? "bg-[#E6F4EC] border-[#0F5132]"
                  : "bg-white border-[#E6E4DD]"
              }`}
            >
              <Text
                className={`text-[11px] font-semibold ${
                  filters.category === cat.id
                    ? "text-[#0F5132]"
                    : "text-[#475569]"
                }`}
              >
                {cat.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {showFiltersPanel && (
          <View className="pt-2.5 border-t border-[#E6E4DD]">
            {renderFiltersModalOrSection()}
          </View>
        )}
      </View>

      {errorMessage ? (
        <View className="mx-4 mt-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 flex-row items-start gap-2">
          <AlertCircle size={16} color="#B91C1C" />
          <Text className="flex-1 text-[12px] text-[#7F1D1D]">
            {errorMessage}
          </Text>
        </View>
      ) : null}

      <FlatList
        data={paginated.items}
        keyExtractor={(item) => item.id}
        initialNumToRender={DISCOVERY_PAGE_SIZE}
        maxToRenderPerBatch={DISCOVERY_PAGE_SIZE}
        windowSize={5}
        removeClippedSubviews
        onEndReached={() => void handleLoadMore()}
        onEndReachedThreshold={0.4}
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
        ListHeaderComponent={
          <View className="flex-row items-center justify-between px-0.5 mb-1">
            <Text className="text-[12px] font-medium text-[#475569] tabular-nums">
              Showing {paginated.items.length} of {matchingListings.length} active{" "}
              {matchingListings.length === 1 ? "property" : "properties"}
            </Text>
            {(filters.searchQuery || activeFilterCount > 0) && (
              <Pressable onPress={handleResetFilters}>
                <Text className="text-[12px] font-semibold text-[#0F5132]">
                  Reset Filters
                </Text>
              </Pressable>
            )}
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View className="bg-white border border-[#E6E4DD] rounded-2xl p-8 items-center justify-center gap-2.5">
              <ActivityIndicator size="small" color="#0F5132" />
              <Text className="text-[13px] font-semibold text-[#0F172A]">
                Loading active properties...
              </Text>
            </View>
          ) : (
            <View className="bg-white border border-[#E6E4DD] rounded-2xl p-7 items-center gap-3">
              <View className="w-11 h-11 rounded-xl bg-[#EAE7DF] items-center justify-center">
                <Home size={20} color="#475569" />
              </View>
              <View className="items-center">
                <Text className="text-[14px] font-bold text-[#0F172A]">
                  No matching properties
                </Text>
                <Text className="text-[12px] leading-[18px] text-[#475569] mt-1 text-center">
                  Try another parish or reset your price, bedroom, and utility filters.
                </Text>
              </View>
              <Pressable
                onPress={handleResetFilters}
                className="h-10 px-4 rounded-xl bg-[#0F5132] items-center justify-center"
              >
                <Text className="text-[13px] font-semibold text-white">
                  Reset Filters
                </Text>
              </Pressable>
            </View>
          )
        }
        renderItem={({ item }) => {
          const cover = item.media?.[0];
          const beds = inferBedroomCount(item);
          const utilitiesSummary = item.utilities
            .slice(0, 2)
            .map((u) => UTILITY_LABELS[u])
            .join(" · ");

          return (
            <Pressable
              onPress={() => openDetail(item)}
              className="bg-white border border-[#E6E4DD] rounded-2xl overflow-hidden active:bg-[#F7F6F2]"
            >
              <View className="h-[185px] bg-[#EAE7DF]">
                {cover && !failedImages[cover.url] ? (
                  <Image
                    source={{ uri: cover.url }}
                    resizeMode="cover"
                    onError={() => markImageFailed(cover.url)}
                    className="w-full h-full"
                  />
                ) : (
                  <View className="w-full h-full bg-[#0F5132] items-center justify-center p-4">
                    <Home size={26} color="#FFFFFF" />
                    <Text className="text-[12px] font-semibold text-white mt-1.5 text-center">
                      {item.location.parishZone} · {item.location.district}
                    </Text>
                  </View>
                )}
              </View>

              <View className="p-4 gap-1.5">
                <View className="flex-row items-baseline justify-between gap-2">
                  <Text className="text-[17px] font-bold text-[#0F5132] tabular-nums">
                    {formatUgx(item.priceUgx)}
                    <Text className="text-[12px] font-medium text-[#475569]">
                      {" "}
                      / {item.billingCycle === "semester" ? "sem" : "mo"}
                    </Text>
                  </Text>
                  <View className="flex-row items-center gap-1">
                    <BedDouble size={14} color="#0F5132" />
                    <Text className="text-[12px] font-semibold text-[#475569] tabular-nums">
                      {beds} {beds === 1 ? "Bed" : "Beds"}
                    </Text>
                  </View>
                </View>

                <Text className="text-[15px] font-bold text-[#0F172A] leading-[20px]">
                  {item.title}
                </Text>

                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-row items-center gap-1.5 flex-1">
                    <MapPin size={14} color="#0F5132" />
                    <Text className="text-[12px] text-[#475569] flex-1">
                      {item.location.parishZone} · {item.location.district}
                    </Text>
                  </View>
                  <Text className="text-[10px] font-mono text-[#64748B] tabular-nums">
                    {item.location.latitude.toFixed(3)},{" "}
                    {item.location.longitude.toFixed(3)}
                  </Text>
                </View>

                <Text numberOfLines={1} className="text-[12px] text-[#475569]">
                  {CATEGORY_LABELS[item.category]}
                  {utilitiesSummary ? ` · ${utilitiesSummary}` : ""}
                </Text>
              </View>
            </Pressable>
          );
        }}
        ListFooterComponent={
          paginated.hasMore || hasMoreRemote ? (
            <Pressable
              onPress={() => void handleLoadMore()}
              disabled={isLoadingMore}
              className="h-11 rounded-xl border border-[#E6E4DD] bg-white items-center justify-center flex-row gap-2"
            >
              {isLoadingMore ? (
                <>
                  <ActivityIndicator size="small" color="#0F5132" />
                  <Text className="text-[13px] font-semibold text-[#0F5132]">
                    Loading next batch...
                  </Text>
                </>
              ) : (
                <Text className="text-[13px] font-semibold text-[#0F5132]">
                  Load More Properties
                </Text>
              )}
            </Pressable>
          ) : null
        }
      />
    </SafeAreaView>
  );
};
