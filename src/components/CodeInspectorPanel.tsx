import React, { useMemo, useState } from "react";
import { Check, Copy, Download, FileCode2 } from "lucide-react";

import expoAppCode from "../../expo/App.tsx?raw";
import phoneLoginCode from "../../expo/src/screens/PhoneLoginScreen.tsx?raw";
import whatsappOtpCode from "../../expo/src/screens/WhatsAppOtpScreen.tsx?raw";
import profileRoleCode from "../../expo/src/screens/ProfileRoleScreen.tsx?raw";
import landlordVerificationCode from "../../expo/src/screens/LandlordVerificationScreen.tsx?raw";
import adminVerificationCode from "../../expo/src/screens/AdminVerificationScreen.tsx?raw";
import myListingsCode from "../../expo/src/screens/MyListingsScreen.tsx?raw";
import listingWizardCode from "../../expo/src/screens/ListingWizardScreen.tsx?raw";
import tenantBrowseCode from "../../expo/src/screens/TenantBrowseScreen.tsx?raw";
import savedWishlistCode from "../../expo/src/screens/SavedWishlistScreen.tsx?raw";
import propertyDetailModalCode from "../../expo/src/components/PropertyDetailModal.tsx?raw";
import tenantDiscoveryMapWebViewCode from "../../expo/src/components/TenantDiscoveryMapWebView.tsx?raw";
import leafletMapWebViewCode from "../../expo/src/components/LeafletMapPickerWebView.tsx?raw";
import firebaseConfigCode from "../../expo/src/config/firebase.ts?raw";
import authServiceCode from "../../expo/src/services/authService.ts?raw";
import propertyServiceCode from "../../expo/src/services/propertyService.ts?raw";
import leadServiceCode from "../../expo/src/services/leadService.ts?raw";
import locationServiceCode from "../../expo/src/services/locationService.ts?raw";
import cloudinaryServiceCode from "../../expo/src/services/cloudinaryService.ts?raw";
import documentPickerCode from "../../expo/src/hooks/useDocumentPicker.ts?raw";
import imageCompressorCode from "../../expo/src/hooks/useImageCompressor.ts?raw";
import tenantDiscoveryUtilsCode from "../../expo/src/utils/tenantDiscovery.ts?raw";
import leadConnectionUtilsCode from "../../expo/src/utils/leadConnection.ts?raw";
import authTypesCode from "../../expo/src/types/auth.ts?raw";
import propertyTypesCode from "../../expo/src/types/property.ts?raw";
import sprint4TypesCode from "../../expo/src/types/sprint4.ts?raw";
import cloudFunctionsIndexCode from "../../functions/src/index.ts?raw";
import tailwindConfigCode from "../../expo/tailwind.config.js?raw";
import metroConfigCode from "../../expo/metro.config.js?raw";
import expoPackageJsonCode from "../../expo/package.json?raw";
import expoAppJsonCode from "../../expo/app.json?raw";
import firestoreRulesCode from "../../firestore.rules?raw";
import firestoreSprint1RulesCode from "../../firestore.sprint1.rules?raw";
import firestoreIndexesCode from "../../firestore.indexes.json?raw";
import firebaseBlueprintCode from "../../firebase-blueprint.json?raw";

export type ExpoFileId =
  | "App.tsx"
  | "PhoneLoginScreen.tsx"
  | "WhatsAppOtpScreen.tsx"
  | "ProfileRoleScreen.tsx"
  | "LandlordVerificationScreen.tsx"
  | "AdminVerificationScreen.tsx"
  | "TenantBrowseScreen.tsx"
  | "SavedWishlistScreen.tsx"
  | "MyListingsScreen.tsx"
  | "ListingWizardScreen.tsx"
  | "components/PropertyDetailModal.tsx"
  | "components/TenantDiscoveryMapWebView.tsx"
  | "components/LeafletMapPickerWebView.tsx"
  | "config/firebase.ts"
  | "services/authService.ts"
  | "services/propertyService.ts"
  | "services/leadService.ts"
  | "services/locationService.ts"
  | "services/cloudinaryService.ts"
  | "hooks/useDocumentPicker.ts"
  | "hooks/useImageCompressor.ts"
  | "utils/tenantDiscovery.ts"
  | "utils/leadConnection.ts"
  | "types/auth.ts"
  | "types/property.ts"
  | "types/sprint4.ts"
  | "functions/src/index.ts"
  | "firestore.rules"
  | "firestore.sprint1.rules"
  | "firestore.indexes.json"
  | "firebase-blueprint.json"
  | "package.json"
  | "app.json"
  | "tailwind.config.js"
  | "metro.config.js";

export const EXPO_FILES: Array<{
  id: ExpoFileId;
  path: string;
  label: string;
  code: string;
}> = [
  {
    id: "App.tsx",
    path: "App.tsx",
    label: "App.tsx",
    code: expoAppCode,
  },
  {
    id: "PhoneLoginScreen.tsx",
    path: "src/screens/PhoneLoginScreen.tsx",
    label: "PhoneLoginScreen.tsx",
    code: phoneLoginCode,
  },
  {
    id: "WhatsAppOtpScreen.tsx",
    path: "src/screens/WhatsAppOtpScreen.tsx",
    label: "WhatsAppOtpScreen.tsx",
    code: whatsappOtpCode,
  },
  {
    id: "ProfileRoleScreen.tsx",
    path: "src/screens/ProfileRoleScreen.tsx",
    label: "ProfileRoleScreen.tsx",
    code: profileRoleCode,
  },
  {
    id: "LandlordVerificationScreen.tsx",
    path: "src/screens/LandlordVerificationScreen.tsx",
    label: "LandlordVerificationScreen.tsx",
    code: landlordVerificationCode,
  },
  {
    id: "AdminVerificationScreen.tsx",
    path: "src/screens/AdminVerificationScreen.tsx",
    label: "AdminVerificationScreen.tsx",
    code: adminVerificationCode,
  },
  {
    id: "TenantBrowseScreen.tsx",
    path: "src/screens/TenantBrowseScreen.tsx",
    label: "TenantBrowseScreen.tsx",
    code: tenantBrowseCode,
  },
  {
    id: "SavedWishlistScreen.tsx",
    path: "src/screens/SavedWishlistScreen.tsx",
    label: "SavedWishlistScreen.tsx",
    code: savedWishlistCode,
  },
  {
    id: "MyListingsScreen.tsx",
    path: "src/screens/MyListingsScreen.tsx",
    label: "MyListingsScreen.tsx",
    code: myListingsCode,
  },
  {
    id: "ListingWizardScreen.tsx",
    path: "src/screens/ListingWizardScreen.tsx",
    label: "ListingWizardScreen.tsx",
    code: listingWizardCode,
  },
  {
    id: "components/PropertyDetailModal.tsx",
    path: "src/components/PropertyDetailModal.tsx",
    label: "PropertyDetailModal.tsx",
    code: propertyDetailModalCode,
  },
  {
    id: "components/TenantDiscoveryMapWebView.tsx",
    path: "src/components/TenantDiscoveryMapWebView.tsx",
    label: "TenantDiscoveryMapWebView.tsx",
    code: tenantDiscoveryMapWebViewCode,
  },
  {
    id: "components/LeafletMapPickerWebView.tsx",
    path: "src/components/LeafletMapPickerWebView.tsx",
    label: "LeafletMapPickerWebView.tsx",
    code: leafletMapWebViewCode,
  },
  {
    id: "config/firebase.ts",
    path: "src/config/firebase.ts",
    label: "config/firebase.ts",
    code: firebaseConfigCode,
  },
  {
    id: "services/authService.ts",
    path: "src/services/authService.ts",
    label: "services/authService.ts",
    code: authServiceCode,
  },
  {
    id: "services/propertyService.ts",
    path: "src/services/propertyService.ts",
    label: "services/propertyService.ts",
    code: propertyServiceCode,
  },
  {
    id: "services/leadService.ts",
    path: "src/services/leadService.ts",
    label: "services/leadService.ts",
    code: leadServiceCode,
  },
  {
    id: "services/locationService.ts",
    path: "src/services/locationService.ts",
    label: "services/locationService.ts",
    code: locationServiceCode,
  },
  {
    id: "services/cloudinaryService.ts",
    path: "src/services/cloudinaryService.ts",
    label: "services/cloudinaryService.ts",
    code: cloudinaryServiceCode,
  },
  {
    id: "hooks/useDocumentPicker.ts",
    path: "src/hooks/useDocumentPicker.ts",
    label: "hooks/useDocumentPicker.ts",
    code: documentPickerCode,
  },
  {
    id: "hooks/useImageCompressor.ts",
    path: "src/hooks/useImageCompressor.ts",
    label: "hooks/useImageCompressor.ts",
    code: imageCompressorCode,
  },
  {
    id: "utils/tenantDiscovery.ts",
    path: "src/utils/tenantDiscovery.ts",
    label: "utils/tenantDiscovery.ts",
    code: tenantDiscoveryUtilsCode,
  },
  {
    id: "utils/leadConnection.ts",
    path: "src/utils/leadConnection.ts",
    label: "utils/leadConnection.ts",
    code: leadConnectionUtilsCode,
  },
  {
    id: "types/auth.ts",
    path: "src/types/auth.ts",
    label: "types/auth.ts",
    code: authTypesCode,
  },
  {
    id: "types/property.ts",
    path: "src/types/property.ts",
    label: "types/property.ts",
    code: propertyTypesCode,
  },
  {
    id: "types/sprint4.ts",
    path: "src/types/sprint4.ts",
    label: "types/sprint4.ts",
    code: sprint4TypesCode,
  },
  {
    id: "functions/src/index.ts",
    path: "functions/src/index.ts",
    label: "functions/src/index.ts",
    code: cloudFunctionsIndexCode,
  },
  {
    id: "firestore.rules",
    path: "firestore.rules",
    label: "firestore.rules",
    code: firestoreRulesCode,
  },
  {
    id: "firestore.sprint1.rules",
    path: "firestore.sprint1.rules",
    label: "firestore.sprint1.rules",
    code: firestoreSprint1RulesCode,
  },
  {
    id: "firestore.indexes.json",
    path: "firestore.indexes.json",
    label: "firestore.indexes.json",
    code: firestoreIndexesCode,
  },
  {
    id: "firebase-blueprint.json",
    path: "firebase-blueprint.json",
    label: "firebase-blueprint.json",
    code: firebaseBlueprintCode,
  },
  {
    id: "package.json",
    path: "package.json",
    label: "package.json",
    code: expoPackageJsonCode,
  },
  {
    id: "app.json",
    path: "app.json",
    label: "app.json",
    code: expoAppJsonCode,
  },
  {
    id: "tailwind.config.js",
    path: "tailwind.config.js",
    label: "tailwind.config.js",
    code: tailwindConfigCode,
  },
  {
    id: "metro.config.js",
    path: "metro.config.js",
    label: "metro.config.js",
    code: metroConfigCode,
  },
];

interface CodeInspectorPanelProps {
  selectedFileId: ExpoFileId;
  onSelectFile: (id: ExpoFileId) => void;
}

export const CodeInspectorPanel: React.FC<CodeInspectorPanelProps> = ({
  selectedFileId,
  onSelectFile,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeFile = useMemo(
    () => EXPO_FILES.find((f) => f.id === selectedFileId) ?? EXPO_FILES[0],
    [selectedFileId]
  );

  const lines = useMemo(() => activeFile.code.split("\n"), [activeFile.code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopiedId(activeFile.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeFile.code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = activeFile.id.split("/").pop() || "component.tsx";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-[#E6E4DD] rounded-2xl overflow-hidden flex flex-col">
      {/* File Tabs */}
      <div className="border-b border-[#E6E4DD] bg-[#F7F6F2] px-3 pt-2.5 flex items-center gap-1.5 overflow-x-auto thin-scroll">
        {EXPO_FILES.map((file) => {
          const isActive = file.id === activeFile.id;
          return (
            <button
              key={file.id}
              type="button"
              onClick={() => onSelectFile(file.id)}
              className={`px-3 py-2 text-[12px] font-mono font-medium rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? "bg-white text-[#0F5132] border-[#0F5132]"
                  : "text-[#475569] border-transparent hover:text-[#0F172A] hover:bg-white/60"
              }`}
            >
              {file.label}
            </button>
          );
        })}
      </div>

      {/* File Meta Bar */}
      <div className="px-4 py-2.5 border-b border-[#E6E4DD] flex items-center justify-between gap-4 bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-4 h-4 text-[#0F5132] shrink-0" />
          <span className="text-[12px] font-mono text-[#0F172A] truncate">
            {activeFile.path}
          </span>
          <span className="text-[12px] text-[#94A3B8] shrink-0">·</span>
          <span className="text-[12px] text-[#475569] font-mono tabular-nums shrink-0">
            {lines.length} lines
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            className="h-9 px-3 rounded-lg border border-[#E6E4DD] bg-white hover:bg-[#F7F6F2] text-[#0F172A] text-[12px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#475569]" />
            <span>Download</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="h-9 px-3 rounded-lg bg-[#0F5132] hover:bg-[#093622] text-white text-[12px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {copiedId === activeFile.id ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Code Viewport */}
      <div className="bg-[#0F172A] text-[#E2E8F0] overflow-auto max-h-[640px] thin-scroll p-4">
        <table className="w-full border-collapse font-mono text-[12px] leading-[20px]">
          <tbody>
            {lines.map((line, idx) => (
              <tr key={idx} className="hover:bg-white/5">
                <td className="select-none pr-4 text-right text-[#64748B] w-10 align-top tabular-nums">
                  {idx + 1}
                </td>
                <td className="whitespace-pre text-[#F8FAFC]">{line || " "}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
