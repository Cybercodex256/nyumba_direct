import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  BedDouble,
  Bookmark,
  Home,
  MapPin,
  Search,
  Trash2,
  Unlock,
} from "lucide-react";
import type { PropertyCategory, PropertyListing } from "../../types/sprint2";
import type {
  ContactUnlockRecord,
  RollingQuotaSummary,
  SavedPropertyRecord,
} from "../../types/sprint4";
import { inferBedroomCount } from "../../utils/tenantDiscovery";
import { PropertyDetailSheet } from "./PropertyDetailSheet";

interface SavedWishlistPreviewProps {
  listings: PropertyListing[];
  savedRecords: SavedPropertyRecord[];
  isAuthenticated: boolean;
  contactUnlocks: ContactUnlockRecord[];
  quotaSummary: RollingQuotaSummary;
  nowMs?: number;
  togglingPropertyId?: string | null;
  unlockingPropertyId?: string | null;
  unlockError?: string | null;
  onToggleSave: (property: PropertyListing) => Promise<void> | void;
  onUnlockContact: (property: PropertyListing) => Promise<void> | void;
  onRequireSignIn: (reason: string) => void;
  onDismissUnlockError?: () => void;
  onExploreRentals: () => void;
  onBack: () => void;
}

const CATEGORY_LABELS: Record<PropertyCategory, string> = {
  apartment: "Apartment",
  standalone_house: "House",
  muzigo_single_room: "Muzigo",
  hostel: "Hostel",
};

function formatUgx(amount: number): string {
  return `UGX ${amount.toLocaleString("en-US")}`;
}

export const SavedWishlistPreview: React.FC<SavedWishlistPreviewProps> = ({
  listings,
  savedRecords,
  isAuthenticated,
  contactUnlocks,
  quotaSummary,
  nowMs = Date.now(),
  togglingPropertyId = null,
  unlockingPropertyId = null,
  unlockError = null,
  onToggleSave,
  onUnlockContact,
  onRequireSignIn,
  onDismissUnlockError,
  onExploreRentals,
  onBack,
}) => {
  const [detailPropertyId, setDetailPropertyId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const savedItems = useMemo(() => {
    const byId = new Map(listings.map((item) => [item.id, item]));
    return savedRecords
      .map((record) => ({
        record,
        listing: byId.get(record.propertyId) ?? null,
      }))
      .filter(
        (entry): entry is { record: SavedPropertyRecord; listing: PropertyListing } =>
          entry.listing !== null && !entry.listing.isDeleted
      );
  }, [listings, savedRecords]);

  const detailProperty = useMemo(
    () => savedItems.find((s) => s.listing.id === detailPropertyId)?.listing ?? null,
    [savedItems, detailPropertyId]
  );

  const activeUnlockMap = useMemo(() => {
    const map = new Map<string, ContactUnlockRecord>();
    for (const unlock of quotaSummary.activeUnlocks) {
      map.set(unlock.propertyId, unlock);
    }
    for (const unlock of contactUnlocks) {
      if (unlock.expiresAtMs > nowMs && !map.has(unlock.propertyId)) {
        map.set(unlock.propertyId, unlock);
      }
    }
    return map;
  }, [quotaSummary.activeUnlocks, contactUnlocks, nowMs]);

  if (detailProperty) {
    return (
      <PropertyDetailSheet
        property={detailProperty}
        isAuthenticated={isAuthenticated}
        isSaved={true}
        isTogglingSave={togglingPropertyId === detailProperty.id}
        activeUnlock={activeUnlockMap.get(detailProperty.id) ?? null}
        quotaSummary={quotaSummary}
        nowMs={nowMs}
        isUnlocking={unlockingPropertyId === detailProperty.id}
        unlockError={unlockError}
        onToggleSave={onToggleSave}
        onUnlockContact={onUnlockContact}
        onRequireSignIn={onRequireSignIn}
        onDismissUnlockError={onDismissUnlockError}
        onBack={() => setDetailPropertyId(null)}
      />
    );
  }

  return (
    <div className="flex flex-col min-h-full bg-[#F7F6F2]">
      {/* Header */}
      <div className="sticky top-0 z-20 flex items-center justify-between px-3.5 h-14 bg-white/95 backdrop-blur-md border-b border-[#E6E4DD] shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A]"
        >
          <ArrowLeft className="w-[20px] h-[20px]" />
        </button>

        <div className="text-center">
          <h1 className="text-[15px] font-bold text-[#0F172A]">
            Saved Wishlist
          </h1>
          <p className="text-[11px] font-mono text-[#0F5132] tabular-nums">
            {savedItems.length} {savedItems.length === 1 ? "home" : "homes"} ·{" "}
            {quotaSummary.remainingQuota}/{quotaSummary.dailyLimit} unlocks left
          </p>
        </div>

        <button
          type="button"
          onClick={onExploreRentals}
          aria-label="Browse rentals"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F5132]"
        >
          <Search className="w-[18px] h-[18px]" />
        </button>
      </div>

      <div className="p-4 pb-8 flex flex-col gap-3 flex-1">
        {!isAuthenticated ? (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-6 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] flex items-center justify-center">
              <Bookmark className="w-6 h-6 text-[#D97706]" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Sign in to sync your Wishlist
              </h2>
              <p className="text-[12px] leading-[18px] text-[#475569] mt-1">
                Verify your WhatsApp phone number to save favorite rentals and unlock verified landlord contacts.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onRequireSignIn(
                  "Sign in via WhatsApp OTP to access your Saved Wishlist."
                )
              }
              className="w-full h-12 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold transition-colors"
            >
              Sign in via WhatsApp OTP
            </button>
          </div>
        ) : savedItems.length === 0 ? (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-7 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EAE7DF] flex items-center justify-center">
              <Bookmark className="w-6 h-6 text-[#475569]" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                No saved homes yet
              </h2>
              <p className="text-[12px] leading-[18px] text-[#475569] mt-1">
                Tap Save on any rental home to keep your shortlist handy across sessions.
              </p>
            </div>
            <button
              type="button"
              onClick={onExploreRentals}
              className="h-12 px-5 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold transition-colors"
            >
              Explore Rentals
            </button>
          </div>
        ) : (
          savedItems.map(({ record, listing }) => {
            const cover = listing.media?.[0];
            const beds = inferBedroomCount(listing);
            const isUnlocked = activeUnlockMap.has(listing.id);
            const isInactive = listing.status !== "active";

            return (
              <article
                key={record.id}
                className="bg-white border border-[#E6E4DD] rounded-2xl overflow-hidden"
              >
                <div className="flex gap-3 p-3">
                  <button
                    type="button"
                    onClick={() => setDetailPropertyId(listing.id)}
                    className="w-24 h-24 rounded-xl overflow-hidden bg-[#EAE7DF] shrink-0"
                  >
                    {cover && !failedImages[cover.url] ? (
                      <img
                        src={cover.url}
                        alt={listing.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [cover.url]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#0F5132] flex items-center justify-center text-white">
                        <Home className="w-5 h-5" />
                      </div>
                    )}
                  </button>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailPropertyId(listing.id)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-[15px] font-bold text-[#0F5132] tabular-nums">
                          {formatUgx(listing.priceUgx)}
                          <span className="text-[11px] font-normal text-[#475569]">
                            /{listing.billingCycle === "semester" ? "sem" : "mo"}
                          </span>
                        </div>
                        <h3 className="text-[13px] font-bold text-[#0F172A] truncate mt-0.5">
                          {listing.title}
                        </h3>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onToggleSave(listing)}
                        disabled={togglingPropertyId === listing.id}
                        aria-label="Remove from wishlist"
                        className="min-w-[44px] min-h-[44px] -mr-1.5 -mt-1.5 rounded-xl flex items-center justify-center text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#475569]">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-[#0F5132] shrink-0" />
                        <span className="truncate">
                          {listing.location.parishZone} ·{" "}
                          {CATEGORY_LABELS[listing.category]}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 font-semibold shrink-0">
                        <BedDouble className="w-3 h-3 text-[#0F5132]" />
                        <span>{beds}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5">
                      {isInactive ? (
                        <span className="text-[11px] font-semibold text-[#B91C1C]">
                          No longer active ({listing.status})
                        </span>
                      ) : isUnlocked ? (
                        <span className="text-[11px] font-semibold text-[#0F5132] flex items-center gap-1">
                          <Unlock className="w-3 h-3" />
                          <span>Contact Unlocked (24h)</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#64748B]">
                          Saved {record.savedAt.slice(0, 10)}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => setDetailPropertyId(listing.id)}
                        className="h-8 px-3 rounded-lg bg-[#0F5132] hover:bg-[#093622] text-white text-[11px] font-semibold shrink-0"
                      >
                        View
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
