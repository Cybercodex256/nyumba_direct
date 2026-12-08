import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  Shield,
  XCircle,
} from "lucide-react";
import type { LandlordVerificationRecord } from "../../types/sprint1";

interface AdminVerificationPreviewProps {
  verifications: LandlordVerificationRecord[];
  processingId?: string | null;
  errorMessage?: string | null;
  onDismissError?: () => void;
  onApprove: (verificationId: string, userId: string) => Promise<void> | void;
  onReject: (
    verificationId: string,
    userId: string,
    reason: string
  ) => Promise<void> | void;
  onBack: () => void;
}

const PRESET_REASONS = [
  "Blurry or unreadable ID photo",
  "NIN does not match applicant name",
  "Missing valid ownership proof",
];

export const AdminVerificationPreview: React.FC<
  AdminVerificationPreviewProps
> = ({
  verifications,
  processingId = null,
  errorMessage = null,
  onDismissError,
  onApprove,
  onReject,
  onBack,
}) => {
  const [filter, setFilter] = useState<"pending" | "reviewed">("pending");
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const filteredList = useMemo(() => {
    if (filter === "pending") {
      return verifications.filter((v) => v.status === "pending");
    }
    return verifications.filter((v) => v.status !== "pending");
  }, [verifications, filter]);

  const pendingCount = verifications.filter((v) => v.status === "pending").length;

  const handleConfirmReject = async (record: LandlordVerificationRecord) => {
    const trimmed = rejectReason.trim();
    if (!trimmed) return;
    await onReject(record.id, record.userId, trimmed);
    setRejectingId(null);
    setRejectReason("");
  };

  return (
    <div className="flex flex-col min-h-full bg-[#F7F6F2]">
      {/* Header */}
      <div className="flex items-center justify-between px-3 h-14 bg-white border-b border-[#E6E4DD] shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to profile"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F1EFEA]"
        >
          <ArrowLeft className="w-[22px] h-[22px]" />
        </button>
        <span className="text-[15px] font-semibold text-[#0F172A]">
          Admin Review Queue
        </span>
        <div className="w-11 flex items-center justify-end pr-2">
          <Shield className="w-[18px] h-[18px] text-[#D97706]" />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="px-5 pt-4 pb-2">
        <div className="grid grid-cols-2 bg-[#EAE7DF] rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`h-10 rounded-lg text-[13px] font-semibold transition-all ${
              filter === "pending"
                ? "bg-white text-[#0F172A]"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            Pending ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("reviewed")}
            className={`h-10 rounded-lg text-[13px] font-semibold transition-all ${
              filter === "reviewed"
                ? "bg-white text-[#0F172A]"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            Reviewed ({verifications.length - pendingCount})
          </button>
        </div>
      </div>

      <div className="px-5 pt-2 pb-8 flex flex-col gap-3.5">
        {errorMessage && (
          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
              <p className="text-[12px] leading-[17px] text-[#7F1D1D]">
                {errorMessage}
              </p>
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

        {filteredList.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 text-center">
            <p className="text-[15px] font-semibold text-[#0F172A]">
              No {filter} submissions
            </p>
            <p className="text-[13px] text-[#475569] mt-1">
              New landlord KYC submissions will appear here for review.
            </p>
          </div>
        ) : (
          filteredList.map((item) => {
            const isBusy = processingId === item.id;
            const isRejectOpen = rejectingId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="min-w-0 pr-2">
                    <div className="text-[15px] font-bold text-[#0F172A] truncate">
                      {item.applicantName}
                    </div>
                    <div className="text-[12px] text-[#475569] font-mono tabular-nums mt-0.5">
                      {item.applicantPhone} · {item.documentNumber}
                    </div>
                  </div>
                  <span
                    className={`text-[12px] font-semibold shrink-0 ${
                      item.status === "approved"
                        ? "text-[#0F5132]"
                        : item.status === "rejected"
                          ? "text-[#B91C1C]"
                          : "text-[#D97706]"
                    }`}
                  >
                    {item.status === "approved"
                      ? "Approved"
                      : item.status === "rejected"
                        ? "Rejected"
                        : "Pending"}
                  </span>
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 mb-3 flex flex-col gap-1.5">
                  {item.documentUrls.map((url) => (
                    <div key={url} className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                      <span className="text-[11px] font-mono text-[#475569] truncate">
                        {url}
                      </span>
                    </div>
                  ))}
                </div>

                {item.status === "rejected" && item.rejectionReason && (
                  <p className="text-[12px] text-[#7F1D1D] bg-[#FEF2F2] rounded-lg p-2.5">
                    Rejection reason: {item.rejectionReason}
                  </p>
                )}

                {item.status === "pending" && !isRejectOpen && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => onApprove(item.id, item.userId)}
                      disabled={isBusy}
                      className="h-11 rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Approve</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(item.id);
                        setRejectReason("");
                      }}
                      disabled={isBusy}
                      className="h-11 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}

                {item.status === "pending" && isRejectOpen && (
                  <div className="mt-2 pt-3 border-t border-[#E2E8F0]">
                    <p className="text-[12px] font-semibold text-[#0F172A] mb-2">
                      Select or enter rejection reason
                    </p>
                    <div className="flex flex-col gap-1.5 mb-2.5">
                      {PRESET_REASONS.map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => setRejectReason(reason)}
                          className={`px-3 py-2 rounded-lg border text-left text-[12px] text-[#0F172A] transition-colors ${
                            rejectReason === reason
                              ? "border-[#B91C1C] bg-[#FEF2F2]"
                              : "border-[#E2E8F0] bg-[#F8FAFC]"
                          }`}
                        >
                          {reason}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Custom rejection reason..."
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] mb-2.5 focus:outline-none focus:border-[#B91C1C]"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRejectingId(null)}
                        className="h-10 rounded-xl border border-[#E2E8F0] text-[13px] font-semibold text-[#475569]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmReject(item)}
                        disabled={!rejectReason.trim() || isBusy}
                        className={`h-10 rounded-xl text-[13px] font-semibold text-white ${
                          !rejectReason.trim() || isBusy
                            ? "bg-[#B91C1C]/40 cursor-not-allowed"
                            : "bg-[#B91C1C] hover:bg-[#991B1B]"
                        }`}
                      >
                        Confirm Reject
                      </button>
                    </div>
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
