import React, { useMemo, useState } from "react";
import { Check, Copy, Download, FileCode2 } from "lucide-react";

import expoAppCode from "../../expo/App.tsx?raw";
import phoneLoginCode from "../../expo/src/screens/PhoneLoginScreen.tsx?raw";
import whatsappOtpCode from "../../expo/src/screens/WhatsAppOtpScreen.tsx?raw";
import profileRoleCode from "../../expo/src/screens/ProfileRoleScreen.tsx?raw";
import landlordVerificationCode from "../../expo/src/screens/LandlordVerificationScreen.tsx?raw";
import adminVerificationCode from "../../expo/src/screens/AdminVerificationScreen.tsx?raw";
import firebaseConfigCode from "../../expo/src/config/firebase.ts?raw";
import authServiceCode from "../../expo/src/services/authService.ts?raw";
import cloudinaryServiceCode from "../../expo/src/services/cloudinaryService.ts?raw";
import documentPickerCode from "../../expo/src/hooks/useDocumentPicker.ts?raw";
import authTypesCode from "../../expo/src/types/auth.ts?raw";
import tailwindConfigCode from "../../expo/tailwind.config.js?raw";
import expoPackageJsonCode from "../../expo/package.json?raw";
import expoAppJsonCode from "../../expo/app.json?raw";

export type ExpoFileId =
  | "App.tsx"
  | "PhoneLoginScreen.tsx"
  | "WhatsAppOtpScreen.tsx"
  | "ProfileRoleScreen.tsx"
  | "LandlordVerificationScreen.tsx"
  | "AdminVerificationScreen.tsx"
  | "config/firebase.ts"
  | "services/authService.ts"
  | "services/cloudinaryService.ts"
  | "hooks/useDocumentPicker.ts"
  | "types/auth.ts"
  | "package.json"
  | "app.json"
  | "tailwind.config.js";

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
    id: "types/auth.ts",
    path: "src/types/auth.ts",
    label: "types/auth.ts",
    code: authTypesCode,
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
    <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden flex flex-col">
      {/* File Tabs */}
      <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 pt-2.5 flex items-center gap-1.5 overflow-x-auto thin-scroll">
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
      <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between gap-4 bg-white">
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
            className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-[12px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#475569]" />
            <span>Download</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="h-9 px-3 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-[12px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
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
