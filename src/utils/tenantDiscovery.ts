import type {
  PropertyCategory,
  PropertyListing,
  PropertyUtility,
} from "../types/sprint2";

export type BedroomFilter = "any" | 1 | 2 | 3;

export interface TenantDiscoveryFilters {
  searchQuery: string;
  minPriceUgx: number | null;
  maxPriceUgx: number | null;
  category: "all" | PropertyCategory;
  bedrooms: BedroomFilter;
  utilities: PropertyUtility[];
}

export const DEFAULT_DISCOVERY_FILTERS: TenantDiscoveryFilters = {
  searchQuery: "",
  minPriceUgx: null,
  maxPriceUgx: null,
  category: "all",
  bedrooms: "any",
  utilities: [],
};

export const DISCOVERY_PAGE_SIZE = 4;

/**
 * Sprint 3 status isolation guard:
 * Only active, non-deleted properties are ever shown to tenants.
 * pending_review, rented, rejected, and soft-deleted listings are excluded.
 */
export function isActivePublicListing(listing: PropertyListing): boolean {
  return listing.status === "active" && listing.isDeleted === false;
}

/**
 * Derives bedroom count without requiring a Firestore schema migration on
 * Sprint 2 property documents (preserving strict Sprint 2 firestore.rules keys).
 */
export function inferBedroomCount(listing: PropertyListing): number {
  if (typeof listing.bedrooms === "number" && listing.bedrooms >= 1) {
    return listing.bedrooms;
  }
  const combined = `${listing.title} ${listing.description}`.toLowerCase();
  const match = combined.match(/(\d+)\s*[- ]?\s*(?:bed(?:room)?s?|br\b)/i);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed >= 1) return parsed;
  }
  if (
    listing.category === "muzigo_single_room" ||
    listing.category === "hostel"
  ) {
    return 1;
  }
  if (listing.category === "standalone_house") {
    return 3;
  }
  return 2;
}

export function matchesDiscoveryFilters(
  listing: PropertyListing,
  filters: TenantDiscoveryFilters
): boolean {
  if (!isActivePublicListing(listing)) {
    return false;
  }

  const query = (filters.searchQuery ?? "").trim().toLowerCase();
  if (query.length > 0) {
    const haystack = [
      listing.location?.parishZone ?? "",
      listing.location?.district ?? "",
      listing.title ?? "",
      listing.description ?? "",
    ]
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(query)) {
      return false;
    }
  }

  if (
    filters.minPriceUgx !== null &&
    Number.isFinite(filters.minPriceUgx) &&
    listing.priceUgx < filters.minPriceUgx
  ) {
    return false;
  }

  if (
    filters.maxPriceUgx !== null &&
    Number.isFinite(filters.maxPriceUgx) &&
    listing.priceUgx > filters.maxPriceUgx
  ) {
    return false;
  }

  if (filters.category !== "all" && listing.category !== filters.category) {
    return false;
  }

  if (filters.bedrooms !== "any") {
    const beds = inferBedroomCount(listing);
    if (filters.bedrooms === 3) {
      if (beds < 3) return false;
    } else if (beds !== filters.bedrooms) {
      return false;
    }
  }

  if (filters.utilities.length > 0) {
    const listingUtils = listing.utilities ?? [];
    const hasAllRequired = filters.utilities.every((u) =>
      listingUtils.includes(u)
    );
    if (!hasAllRequired) {
      return false;
    }
  }

  return true;
}

export function filterDiscoveryListings(
  listings: PropertyListing[],
  filters: TenantDiscoveryFilters
): PropertyListing[] {
  return listings
    .filter((item) => matchesDiscoveryFilters(item, filters))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function paginateListings<T>(
  items: T[],
  pageSize: number,
  currentCount: number
): { items: T[]; hasMore: boolean; nextCount: number } {
  const safeSize = Math.max(1, pageSize);
  const targetCount = Math.min(items.length, Math.max(safeSize, currentCount));
  return {
    items: items.slice(0, targetCount),
    hasMore: targetCount < items.length,
    nextCount: Math.min(items.length, targetCount + safeSize),
  };
}

export function countActiveDiscoveryFilters(
  filters: TenantDiscoveryFilters
): number {
  let count = 0;
  if (filters.minPriceUgx !== null || filters.maxPriceUgx !== null) count += 1;
  if (filters.category !== "all") count += 1;
  if (filters.bedrooms !== "any") count += 1;
  if (filters.utilities.length > 0) count += filters.utilities.length;
  return count;
}
