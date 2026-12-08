import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Loader2,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import type { PropertyListing, PropertyStatus } from "../../types/sprint2";

interface MyListingsPreviewProps {
  listings: PropertyListing[];
  processingPropertyId?: string | null;
  actionError?: string | null;
  onDismissError?: () => void;
  onCreateNew: () => void;
  onEditListing: (listing: PropertyListing) => void;
  onToggleStatus: (
    listingId: string,
    nextStatus: Extract<PropertyStatus, "active" | "rented">
  ) => Promise<void> | void;
  onDeleteListing: (listingId: string) => Promise<void> | void;
  onBack: () => void;
}

type FilterTab = "all" | "active" | "rented" | "other";

export const MyListingsPreview: React.FC<MyListingsPreviewProps> = ({
  listings,
  processingPropertyId = null,
  actionError = null,
  onDismissError,
  onCreateNew,
  onEditListing,
  onToggleStatus,
  onDeleteListing,
  onBack,
}) => {
  const [filter, setFilter] = useState<FilterTab>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visibleListings = useMemo(() => {
    const activeSet = listings.filter((item) => !item.isDeleted);
    if (filter === "active") return activeSet.filter((i) => i.status === "active");
    if (filter === "rented") return activeSet.filter((i) => i.status === "rented");
    if (filter === "other") {
      return activeSet.filter(
        (i) => i.status === "pending_review" || i.status === "rejected"
      );
    }
    return activeSet;
  }, [listings, filter]);

  return (
    <div className="flex flex-col min-h-full bg-[#F7F6F2]">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-3.5 h-14 bg-white border-b border-[#E6E4DD] shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to profile"
          className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#F1EFEA] text-[#0F172A]"
        >
          <ArrowLeft className="w-[20px] h-[20px]" />
        </button>
        <span className="text-[15px] font-semibold text-[#0F172A]">
          My Listings
        </span>
        <button
          type="button"
          onClick={onCreateNew}
          aria-label="Add new property"
          className="w-10 h-10 rounded-xl bg-[#0F5132] hover:bg-[#093622] flex items-center justify-center text-white transition-colors"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="px-5 pt-4 pb-2 shrink-0">
        <div className="grid grid-cols-4 bg-[#EAE7DF] rounded-xl p-1 gap-1">
          {(
            [
              { id: "all", label: "All" },
              { id: "active", label: "Active" },
              { id: "rented", label: "Rented" },
              { id: "other", label: "Review" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`h-9 rounded-lg text-[12px] font-semibold transition-colors ${
                filter === tab.id
                  ? "bg-white text-[#0F172A]"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-5 pt-2 pb-8 flex flex-col gap-3">
        {actionError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 text-[12px] text-[#7F1D1D]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                className="text-[11px] font-semibold text-[#B91C1C] shrink-0"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        {visibleListings.length === 0 ? (
          <div className="bg-white border border-[#E6E4DD] rounded-2xl p-6 text-center">
            <h3 className="text-[15px] font-bold text-[#0F172A] mb-1">
              No properties here yet
            </h3>
            <p className="text-[13px] text-[#475569] mb-4">
              Publish your first verified rental directly to tenants with zero broker fees.
            </p>
            <button
              type="button"
              onClick={onCreateNew}
              className="h-11 px-5 rounded-xl bg-[#0F5132] hover:bg-[#093622] text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Property</span>
            </button>
          </div>
        ) : (
          visibleListings.map((item) => {
            const isBusy = processingPropertyId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;
            const nextStatus = item.status === "active" ? "rented" : "active";

            return (
              <div
                key={item.id}
                className="bg-white border border-[#E6E4DD] rounded-2xl p-3.5"
              >
                <div className="flex gap-3.5 mb-3">
                  <div className="w-[84px] h-[84px] rounded-xl overflow-hidden bg-[#EAE7DF] shrink-0 flex items-center justify-center">
                    {item.media[0]?.url ? (
                      <img
                        src={item.media[0].url}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <MapPin className="w-5 h-5 text-[#475569]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-[14px] font-bold text-[#0F172A] leading-snug line-clamp-2">
                        {item.title}
                      </h4>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          item.status === "active"
                            ? "text-[#0F5132]"
                            : item.status === "rented"
                              ? "text-[#D97706]"
                              : "text-[#B91C1C]"
                        }`}
                      >
                        {item.status === "active"
                          ? "Active"
                          : item.status === "rented"
                            ? "Rented"
                            : item.status === "pending_review"
                              ? "Pending"
                              : "Rejected"}
                      </span>
                    </div>

                    <div className="text-[13.5px] font-mono font-bold text-[#0F5132] tabular-nums mt-1.5">
                      UGX {item.priceUgx.toLocaleString("en-US")}{" "}
                      <span className="text-[11px] font-sans font-normal text-[#475569]">
                        / {item.billingCycle === "monthly" ? "mo" : "sem"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 mt-1 text-[11.5px] text-[#475569]">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {item.location.parishZone}, {item.location.district} ·{" "}
                        {item.media.length} photos
                      </span>
                    </div>
                  </div>
                </div>

                {isConfirmingDelete ? (
                  <div className="pt-3 border-t border-[#E6E4DD] flex flex-col gap-2">
                    <span className="text-[12px] font-semibold text-[#7F1D1D]">
                      Remove this listing from active rentals?
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-9 rounded-xl border border-[#E6E4DD] text-[12px] font-semibold text-[#475569]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteListing(item.id);
                          setConfirmDeleteId(null);
                        }}
                        disabled={isBusy}
                        className="h-9 rounded-xl bg-[#B91C1C] text-white text-[12px] font-semibold"
                      >
                        Confirm Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-[#E6E4DD] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEditListing(item)}
                      disabled={isBusy}
                      className="h-9 px-3 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] hover:bg-[#F1EFEA] text-[12px] font-semibold text-[#0F172A] flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleStatus(item.id, nextStatus)}
                      disabled={isBusy}
                      className="flex-1 h-9 px-3 rounded-xl bg-[#E6F4EC] hover:bg-[#D1EBDD] text-[#0F5132] text-[12px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {item.status === "active"
                              ? "Mark as Rented"
                              : "Reactivate"}
                          </span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      disabled={isBusy}
                      aria-label="Remove listing"
                      className="w-9 h-9 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] flex items-center justify-center text-[#B91C1C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
