import React, { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileCheck,
  FileText,
  Loader2,
  Lock,
  Trash2,
  UploadCloud,
} from "lucide-react";
import type {
  LandlordVerificationPayload,
  UploadedDocumentFile,
  VerificationDocumentType,
} from "../../types/sprint1";

export type DocumentUploadSlot = "idFront" | "idBack" | "ownershipProof";

interface LandlordVerificationPreviewProps {
  userId: string;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onSubmit: (payload: LandlordVerificationPayload) => Promise<void> | void;
  onBack: () => void;
}

const DOC_TYPES: Array<{
  id: VerificationDocumentType;
  label: string;
  numberLabel: string;
  placeholder: string;
}> = [
  {
    id: "national_id",
    label: "National ID (NIN)",
    numberLabel: "National ID Number (NIN)",
    placeholder: "CM90012104ABCD",
  },
  {
    id: "land_title",
    label: "Land Title",
    numberLabel: "Title / Plot Reference",
    placeholder: "KLA-BLK245-PLT18",
  },
  {
    id: "lc1_letter",
    label: "LC1 Intro Letter",
    numberLabel: "LC1 Zone / Serial Ref",
    placeholder: "LC1-NTINDA-2026-04",
  },
];

const SAMPLE_FILES: Record<DocumentUploadSlot, UploadedDocumentFile> = {
  idFront: {
    uri: "file:///cache/uganda_nin_front.jpg",
    fileName: "uganda_nin_front.jpg",
    mimeType: "image/jpeg",
    sizeBytes: 1240000,
  },
  idBack: {
    uri: "file:///cache/uganda_nin_back.jpg",
    fileName: "uganda_nin_back.jpg",
    mimeType: "image/jpeg",
    sizeBytes: 980000,
  },
  ownershipProof: {
    uri: "file:///cache/nwsc_landlord_bill.pdf",
    fileName: "nwsc_landlord_bill.pdf",
    mimeType: "application/pdf",
    sizeBytes: 640000,
  },
};

export const LandlordVerificationPreview: React.FC<
  LandlordVerificationPreviewProps
> = ({
  userId,
  isSubmitting = false,
  errorMessage = null,
  onSubmit,
  onBack,
}) => {
  const [documentType, setDocumentType] =
    useState<VerificationDocumentType>("national_id");
  const [documentNumber, setDocumentNumber] = useState("");
  const [idFront, setIdFront] = useState<UploadedDocumentFile | null>(null);
  const [idBack, setIdBack] = useState<UploadedDocumentFile | null>(null);
  const [ownershipProof, setOwnershipProof] =
    useState<UploadedDocumentFile | null>(null);
  const [pickingSlot, setPickingSlot] = useState<DocumentUploadSlot | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeSlotRef = useRef<DocumentUploadSlot>("idFront");

  const activeDocMeta =
    DOC_TYPES.find((item) => item.id === documentType) ?? DOC_TYPES[0];
  const requiresIdBack = documentType === "national_id";
  const isFormReady =
    documentNumber.trim().length >= 5 &&
    Boolean(idFront) &&
    (!requiresIdBack || Boolean(idBack)) &&
    Boolean(ownershipProof);

  const assignSlotFile = (slot: DocumentUploadSlot, file: UploadedDocumentFile) => {
    if (slot === "idFront") setIdFront(file);
    if (slot === "idBack") setIdBack(file);
    if (slot === "ownershipProof") setOwnershipProof(file);
  };

  const handleSimulatedPick = (slot: DocumentUploadSlot) => {
    if (isSubmitting || pickingSlot) return;
    setValidationError(null);
    setPickingSlot(slot);
    window.setTimeout(() => {
      assignSlotFile(slot, SAMPLE_FILES[slot]);
      setPickingSlot(null);
    }, 350);
  };

  const handleRealFileClick = (slot: DocumentUploadSlot) => {
    activeSlotRef.current = slot;
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    assignSlotFile(activeSlotRef.current, {
      uri: URL.createObjectURL(file),
      fileName: file.name,
      mimeType: file.type || "image/jpeg",
      sizeBytes: file.size,
      rawFile: file,
    });
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isFormReady || !idFront || !ownershipProof) {
      setValidationError(
        "Complete your document number and attach all required verification files."
      );
      return;
    }
    setValidationError(null);
    await onSubmit({
      userId,
      documentType,
      documentNumber: documentNumber.trim().toUpperCase(),
      idFront,
      idBack,
      ownershipProof,
    });
  };

  const renderUploadSlot = (
    slot: DocumentUploadSlot,
    title: string,
    hint: string,
    file: UploadedDocumentFile | null,
    onRemove: () => void
  ) => {
    const isPicking = pickingSlot === slot;
    return (
      <div className="mb-3.5">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[13px] font-semibold text-[#0F172A]">{title}</span>
          {!file && (
            <button
              type="button"
              onClick={() => handleRealFileClick(slot)}
              className="text-[11px] font-semibold text-[#0F5132] hover:underline"
            >
              Browse local file
            </button>
          )}
        </div>

        {file ? (
          <div className="bg-[#E6F4EC]/50 border border-[#0F5132]/40 rounded-2xl p-3.5 flex items-center justify-between">
            <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
              <div className="w-10 h-10 rounded-xl bg-[#0F5132] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-[18px] h-[18px] text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                  {file.fileName}
                </p>
                <p className="text-[11px] text-[#0F5132] mt-0.5">
                  Attached · Ready for private upload
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRemove}
              disabled={isSubmitting}
              aria-label={`Remove ${title}`}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors shrink-0"
            >
              <Trash2 className="w-[17px] h-[17px]" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleSimulatedPick(slot)}
            disabled={isSubmitting || Boolean(pickingSlot)}
            className="w-full text-left border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] rounded-2xl p-4 flex items-center gap-3 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0">
              {isPicking ? (
                <Loader2 className="w-[19px] h-[19px] text-[#0F5132] animate-spin" />
              ) : (
                <UploadCloud className="w-[19px] h-[19px] text-[#0F5132]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#0F172A]">
                {isPicking ? "Selecting file..." : "Tap to attach sample photo or PDF"}
              </p>
              <p className="text-[12px] text-[#475569] mt-0.5">{hint}</p>
            </div>
          </button>
        )}
      </div>
    );
  };

  const activeError = errorMessage || validationError;

  return (
    <div className="flex flex-col min-h-full bg-[#F8FAFC]">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={handleFileInputChange}
      />

      {/* Top Bar */}
      <div className="flex items-center justify-between px-3 h-14 bg-white border-b border-[#E2E8F0] shrink-0">
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          aria-label="Back to profile"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F1F5F9]"
        >
          <ArrowLeft className="w-[22px] h-[22px]" />
        </button>
        <span className="text-[16px] font-semibold text-[#0F172A]">
          Landlord Verification
        </span>
        <div className="w-11 flex items-center justify-end pr-2">
          <Lock className="w-[17px] h-[17px] text-[#0F5132]" />
        </div>
      </div>

      <div className="px-5 pt-5 pb-8">
        {/* Cloudinary Upload Security Notice */}
        <div className="bg-[#E6F4EC] border border-[#BBF7D0] rounded-2xl p-3.5 flex items-start gap-2.5 mb-5">
          <Lock className="w-4 h-4 text-[#0F5132] shrink-0 mt-0.5" />
          <p className="text-[12px] leading-[18px] text-[#0F5132]">
            Documents upload over HTTPS to Cloudinary (
            <span className="font-mono">nyumba-direct/verifications/{userId}</span>) and link in Firestore for admin review.
          </p>
        </div>

        {/* Document Type Chips */}
        <p className="text-[14px] font-semibold text-[#0F172A] mb-2.5">
          Select verification document type
        </p>
        <div className="flex items-center gap-2 overflow-x-auto pb-4 thin-scroll">
          {DOC_TYPES.map((item) => {
            const selected = item.id === documentType;
            const IconComp =
              item.id === "national_id"
                ? CreditCard
                : item.id === "land_title"
                  ? FileText
                  : FileCheck;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setDocumentType(item.id)}
                disabled={isSubmitting}
                className={`h-10 px-3.5 rounded-full border flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selected
                    ? "bg-[#0F5132] border-[#0F5132] text-white"
                    : "bg-white border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC]"
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm"
        >
          <label
            htmlFor="doc-number-input"
            className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
          >
            {activeDocMeta.numberLabel}
          </label>
          <input
            id="doc-number-input"
            type="text"
            value={documentNumber}
            onChange={(e) => {
              setValidationError(null);
              setDocumentNumber(e.target.value.toUpperCase());
            }}
            placeholder={activeDocMeta.placeholder}
            disabled={isSubmitting}
            className="w-full h-12 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[15px] font-semibold font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0F5132] focus:bg-white mb-5"
          />

          {renderUploadSlot(
            "idFront",
            "1. National ID — Front Side",
            "Clear photo showing your face and NIN",
            idFront,
            () => setIdFront(null)
          )}

          {requiresIdBack &&
            renderUploadSlot(
              "idBack",
              "2. National ID — Back Side",
              "Clear photo of the card barcode side",
              idBack,
              () => setIdBack(null)
            )}

          {renderUploadSlot(
            "ownershipProof",
            requiresIdBack
              ? "3. Property Ownership Proof"
              : "2. Property Ownership Proof",
            "Land title, UMEME/NWSC bill, or stamped LC1 letter",
            ownershipProof,
            () => setOwnershipProof(null)
          )}

          {activeError && (
            <div
              role="alert"
              className="mt-2 mb-3 flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5"
            >
              <AlertCircle className="w-[18px] h-[18px] text-[#B91C1C] shrink-0 mt-0.5" />
              <p className="text-[13px] leading-[18px] text-[#7F1D1D]">{activeError}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={!isFormReady || isSubmitting}
            className={`mt-2 w-full h-[52px] rounded-xl flex items-center justify-center gap-2 px-5 text-[15px] font-semibold text-white transition-all whitespace-nowrap ${
              !isFormReady || isSubmitting
                ? "bg-[#0F5132]/40 cursor-not-allowed"
                : "bg-[#0F5132] hover:bg-[#0B3D26] active:scale-[0.98]"
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
                <span>Uploading Documents...</span>
              </>
            ) : (
              <span>Submit for Verification</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
