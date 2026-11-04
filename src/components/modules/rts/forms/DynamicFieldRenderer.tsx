"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Camera, Check, ChevronDown, Eye, FileText, Loader2, MapPin, Search, Upload, X } from "lucide-react";
import DocumentFormPreview from "@/components/modules/rts/forms/DocumentFormPreview";
import RtsApplicationDocumentView from "@/components/modules/rts/dashboard/RtsApplicationDocumentView";
import {
  getCitizenRtsDocumentDownloadUrl,
  getCitizenRtsDocumentViewUrl,
} from "@/lib/api/rts/rtsdocument.client";
import {
  getFileLatLogDocumentGuid,
  getFileLatLogFile,
  isFileLatLogFieldValue,
  type FileLatLogCaptureMetadata,
  type FileLatLogFieldValue,
} from "@/lib/utils/rts/file-lat-log-value";
import {
  buildGoogleMapsLocationUrl,
  getMapLocationUrl,
  parseMapLocationValue,
} from "@/lib/utils/rts/map-location-value";
import type {
  CheckboxField,
  FieldConfig,
  LangLabel,
  MapLinkField,
  NormalizeRule,
  SelectField,
  TextField,
} from "@/types/rts/form.types";

// Re-import corrected path for VALIDATION_RULES if needed (it was @/lib/utils/validationRegistry)
import { VALIDATION_RULES as REGISTRY_RULES } from "@/lib/utils/validationRegistry";

const DEFAULT_INDIAN_MOBILE_PATTERN = "^[7-9][0-9]{9}$";
const DEFAULT_GMAIL_EMAIL_PATTERN = "^[A-Za-z0-9._%+-]+@gmail\\.com$";

function t(label: LangLabel | undefined, lang: "en" | "hi" | "mr") {
  if (!label) return "";
  return (label as any)?.[lang] ?? (label as any)?.en ?? "";
}

const normalizeRuleList = (rules?: NormalizeRule | NormalizeRule[]) => {
  if (!rules) return [];
  return Array.isArray(rules) ? rules : [rules];
};

const applyNormalize = (value: string, rules?: NormalizeRule | NormalizeRule[]) => {
  const normalized = normalizeRuleList(rules);
  return normalized.reduce((next, rule) => {
    if (rule === "trim") return next.trim();
    if (rule === "uppercase") return next.toUpperCase();
    if (rule === "removeSpaces") return next.replace(/\s+/g, "");
    if (rule === "removeCommas") return next.replace(/,/g, "");
    return next;
  }, value);
};

const mergeNormalizeRules = (baseRules?: NormalizeRule | NormalizeRule[], derivedRules?: NormalizeRule[]) => {
  const merged = [...normalizeRuleList(baseRules), ...(derivedRules ?? [])];
  return merged.length ? merged : undefined;
};

const resolveAllowRule = (allow?: string) => {
  if (!allow) return null;
  const key = allow.toLowerCase();
  const flags = allow.includes("\\p{") ? "gu" : "g";
  if (key === "numeric" || key === "digits") {
    return { kind: "chars" as const, regex: /[0-9]/g };
  }
  if (key === "letters") {
    return { kind: "chars" as const, regex: /[\p{L}\p{M}\s]/gu };
  }
  if (key === "decimal") {
    return { kind: "decimal" as const };
  }
  if (key === "alpha") {
    return { kind: "chars" as const, regex: /[\p{L}\p{M}\s.'-]/gu };
  }
  if (key === "alphanumeric") {
    return { kind: "chars" as const, regex: /[A-Za-z0-9]/g };
  }
  try {
    if (allow.includes("^") || allow.includes("$")) {
      const charClass = allow.match(/\[[^\]]+\]/);
      if (charClass) return { kind: "chars" as const, regex: new RegExp(charClass[0], flags) };
      if (allow.includes("\\d")) return { kind: "chars" as const, regex: /[0-9]/g };
      if (allow.toLowerCase().includes("a-z")) {
        return { kind: "chars" as const, regex: /[A-Za-z]/g };
      }
      return null;
    }
    const regex = new RegExp(allow, flags);
    return { kind: "chars" as const, regex };
  } catch {
    return null;
  }
};

const getFieldRules = (field: FieldConfig) => {
  const validation = (field as any).validation || {};
  const key = (field as any).validationKey;
  const rule = key ? REGISTRY_RULES[key] : undefined;
  const isMobileField = field.type === "tel";
  const isEmailField = field.type === "email";
  const configuredPattern = validation.pattern ?? field.pattern ?? rule?.pattern;
  const hasConfiguredPattern = typeof configuredPattern === "string" && configuredPattern.trim().length > 0;
  const normalize = mergeNormalizeRules(
    validation.normalize ?? (field as any).normalize ?? rule?.normalize
  );
  const allow = validation.allow ?? (field as any).allow ?? rule?.allow ?? (isMobileField ? "numeric" : undefined);
  const inputMode =
    validation.inputMode ?? (field as any).inputMode ?? rule?.inputMode ?? (isMobileField ? "numeric" : undefined);
  const exactLength =
    validation.exactLength ??
    (field as any).exactLength ??
    rule?.exactLength ??
    (isMobileField ? 10 : undefined);
  const maxLength =
    exactLength ??
    validation.maxLength ??
    (field as any).exactLength ??
    (field as any).maxLength ??
    rule?.exactLength ??
    rule?.maxLength;
  const min =
    validation.min ??
    (field as any).min ??
    rule?.min;
  const max =
    validation.max ??
    (field as any).max ??
    rule?.max;
  const minDate = validation.minDate;
  const maxDate = validation.maxDate;
  const minTime = validation.minTime;
  const maxTime = validation.maxTime;
  const accept = validation.accept;

  return {
    inputMode,
    allow,
    normalize,
    pattern: hasConfiguredPattern
      ? configuredPattern
      : isMobileField
        ? DEFAULT_INDIAN_MOBILE_PATTERN
        : isEmailField
          ? DEFAULT_GMAIL_EMAIL_PATTERN
          : undefined,
    maxLength,
    min,
    max,
    minDate,
    maxDate,
    minTime,
    maxTime,
    accept,
  };
};

const sanitizeValue = (rawValue: string, field: FieldConfig) => {
  const { allow, normalize, maxLength } = getFieldRules(field);
  let next = rawValue;

  const allowRule = resolveAllowRule(allow);
  if (allowRule?.kind === "decimal") {
    next = next.replace(/[^0-9.]/g, "");
    const firstDot = next.indexOf(".");
    if (firstDot !== -1) {
      next = `${next.slice(0, firstDot + 1)}${next.slice(firstDot + 1).replace(/\./g, "")}`;
    }
  } else if (allowRule?.kind === "chars") {
    const matches = next.match(allowRule.regex);
    next = matches ? matches.join("") : "";
  }

  next = applyNormalize(next, normalize);

  if (typeof maxLength === "number" && maxLength >= 0 && next.length > maxLength) {
    next = next.slice(0, maxLength);
  }

  return next;
};

// Same mapping as in the big form (so behavior matches everywhere)
const toSpan4 = (raw: any): 1 | 2 | 3 | 4 => {
  const cs = Number(raw ?? 1);
  if (cs === 12) return 4;
  if (cs === 8) return 3;
  if (cs === 6) return 2;
  if (cs === 4) return 1;
  if (cs === 3 || cs === 2) return 4;
  return 1;
};

const SPAN_CLASS: Record<1 | 2 | 3 | 4, string> = {
  1: "col-span-1",
  2: "col-span-1 sm:col-span-2 lg:col-span-2",
  3: "col-span-1 sm:col-span-2 lg:col-span-3",
  4: "col-span-1 sm:col-span-2 lg:col-span-4",
};

/**
 * Dynamic forms normally use four desktop columns. Admin preview uses three,
 * while preserving the same field-size intent for maps, uploads and textareas.
 */
function getSpanClass(span: 1 | 2 | 3 | 4, gridColumns: 3 | 4) {
  if (gridColumns === 4) return SPAN_CLASS[span];

  const threeColumnSpan = span === 4 ? 3 : span;
  return {
    1: "col-span-1",
    2: "col-span-1 sm:col-span-2 lg:col-span-2",
    3: "col-span-1 sm:col-span-2 lg:col-span-3",
  }[threeColumnSpan];
}

function computeProofStatus(oc: boolean, cc: boolean, eb: boolean) {
  if (oc) return "Strong / Legal";
  if (cc && eb) return "Legal";
  if (cc) return "Partially Legal";
  return "Weak";
}

function getChoiceOptions(field: any): Array<{ value: string; label: LangLabel }> {
  const fType = field.type;
  if (fType !== "radio" && fType !== "checkbox") return [];
  const options = field.options;
  return Array.isArray(options) ? options : [];
}

function getCheckboxSpan(optionsCount: number): 1 | 2 | 3 | 4 {
  if (optionsCount === 0) return 4;
  if (optionsCount <= 2) return 1;
  if (optionsCount <= 6) return 2;
  if (optionsCount <= 10) return 3;
  return 4;
}

function getControlClass(hasError: boolean, extraClass = "") {
  return [
    "w-full rounded-[4px] border bg-white px-3 text-[14px] text-slate-900 outline-none transition-colors",
    "placeholder:text-slate-400",
    hasError
      ? "border-2 border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-200"
      : "border-slate-300 focus:border-[#22cfc3] focus:ring-1 focus:ring-[#bff5ef]",
    extraClass,
  ]
    .filter(Boolean)
    .join(" ");
}

const FIELD_ERROR_CLASS = "mt-1 text-[10px] font-medium text-red-500";
const getLabelColorClass = (hasError: boolean) => (hasError ? "text-red-500" : "text-slate-800");

function getFileValidationHint(field: any, lang: "en" | "hi" | "mr") {
  const validation = field?.validation ?? {};
  const formats = Array.isArray(validation.acceptedFormats)
    ? validation.acceptedFormats.filter((format: unknown): format is string => typeof format === "string" && Boolean(format.trim()))
    : typeof validation.accept === "string"
      ? validation.accept.split(",").map((format: string) => format.trim()).filter(Boolean)
      : [];
  const formatText = formats
    .map((format: string) => format.replace(/^\./, "").replace(/\/.+$/, "").toUpperCase())
    .join(", ");
  const maxSize = Number(validation.maxFileSizeMb);
  const sizeText = Number.isFinite(maxSize) && maxSize > 0 ? `${maxSize} MB` : "";

  if (!formatText && !sizeText) return "";

  const labels = lang === "mr"
    ? { formats: "प्रकार", size: "कमाल आकार" }
    : lang === "hi"
      ? { formats: "प्रकार", size: "अधिकतम आकार" }
      : { formats: "Types", size: "Max size" };
  return [formatText && `${labels.formats}: ${formatText}`, sizeText && `${labels.size}: ${sizeText}`]
    .filter(Boolean)
    .join(" • ");
}

function DynamicFileField({
  field,
  lang,
  value,
  error,
  showError,
  onChange,
  existingDocument,
}: {
  field: any;
  lang: "en" | "hi" | "mr";
  value: unknown;
  error?: string;
  showError?: boolean;
  onChange: (value: File | string | null) => void;
  existingDocument?: {
    documentGuid?: string | null;
    documentName?: string | null;
  };
}) {
  const [isPreviewOpen, setIsPreviewOpen] = React.useState(false);
  const [isExistingPreviewOpen, setIsExistingPreviewOpen] = React.useState(false);
  const hasError = Boolean(showError && error);
  const selectedFile = value instanceof File ? value : null;
  const valueDocumentGuid =
    typeof value === "string" && value.startsWith("guid:")
      ? value.slice("guid:".length).trim()
      : "";
  const existingDocumentGuid = existingDocument?.documentGuid?.trim() || valueDocumentGuid;
  const isUploaded = Boolean(
    selectedFile || existingDocumentGuid || (typeof value === "string" && value.trim())
  );
  const selectedFileName = selectedFile?.name ??
    existingDocument?.documentName?.trim() ??
    (valueDocumentGuid
      ? lang === "mr"
        ? "पूर्वी अपलोड केलेले कागदपत्र"
        : lang === "hi"
          ? "पहले अपलोड किया गया दस्तावेज़"
          : "Previously uploaded document"
      : typeof value === "string" ? value : "");
  const fileHint = selectedFileName || getFileValidationHint(field, lang);
  const requiredIndicator = field.required ? <span className="text-[13px] text-red-500">*</span> : null;
  const inputId = `file-input-${field.id}`;
  const fieldLabel = t(field.label, lang);
  const uploadText = lang === "hi" ? "अपलोड करें" : lang === "mr" ? "अपलोड करा" : "Upload";

  return (
    <div className="h-full">
      <div
        className={`flex h-full min-h-[72px] items-center gap-3 rounded-[8px] border bg-[#f9fafb] px-3 py-2 transition-colors ${
          hasError
            ? "border-red-400 bg-red-50/40"
            : isUploaded
              ? "border-[#27d3cf] bg-[#f8fffe]"
              : "border-[#d8e1ec] hover:border-[#27d3cf]"
        }`}
      >
        <label
          htmlFor={inputId}
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3"
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border transition-colors ${
              hasError
                ? "border-red-200 bg-white text-red-500"
                : isUploaded
                  ? "border-[#b9f0ec] bg-[#efffff] text-[#10b981]"
                  : "border-[#dfe6ef] bg-[#f8fbff] text-[#98a7ba] group-hover:border-[#b9f0ec] group-hover:bg-[#efffff] group-hover:text-[#11b8b2]"
            }`}
          >
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className={`flex items-start gap-1 text-[12px] font-semibold ${hasError ? "text-red-500" : "text-[#1d3557]"}`}>
              <span className="min-w-0 whitespace-normal break-words leading-4">{fieldLabel}</span>
              {requiredIndicator}
            </div>
            <p className="whitespace-normal break-words text-[11px] leading-4 text-[#93a4b8]">{fileHint}</p>
          </div>
        </label>

        <div className="flex shrink-0 items-center gap-2">
          {(selectedFile || existingDocumentGuid) && (
            <button
              type="button"
              onClick={() => {
                if (selectedFile) setIsPreviewOpen(true);
                else setIsExistingPreviewOpen(true);
              }}
              className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[6px] border border-blue-200 bg-blue-50 text-blue-600 transition-colors hover:bg-blue-100"
              aria-label={`View ${fieldLabel}`}
              title={`View ${fieldLabel}`}
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          )}
          <label
            htmlFor={inputId}
            className="inline-flex h-[30px] cursor-pointer items-center justify-center rounded-[6px] border border-[#8be9e2] bg-[#efffff] px-2 text-[#11b8b2] transition-colors hover:border-[#63e1d7] hover:bg-[#e6fffd]"
            aria-label={isUploaded ? `Replace ${fieldLabel}` : `Upload ${fieldLabel}`}
            title={isUploaded ? `Replace ${fieldLabel}` : `Upload ${fieldLabel}`}
          >
            <Upload className="h-3.5 w-3.5" />
            {!isUploaded && <span className="ml-1 text-[11px] font-semibold">{uploadText}</span>}
          </label>
          {selectedFile && (
            <button
              type="button"
              onClick={() =>
                onChange(existingDocumentGuid ? `guid:${existingDocumentGuid}` : null)
              }
              className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[6px] border border-[#fecaca] bg-[#fff1f2] text-[#ef4444] transition-colors hover:bg-[#ffe4e6]"
              aria-label={`Remove ${fieldLabel}`}
              title={`Remove ${fieldLabel}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <input
          id={inputId}
          type="file"
          accept={field?.validation?.accept}
          className="sr-only"
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        />
      </div>
      {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
      <DocumentFormPreview
        key={selectedFile ? `${selectedFile.name}:${selectedFile.lastModified}:${selectedFile.size}` : "empty"}
        file={selectedFile}
        open={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
      />
      {isExistingPreviewOpen && existingDocumentGuid && (
        <RtsApplicationDocumentView
          open
          onClose={() => setIsExistingPreviewOpen(false)}
          fileUrl={getCitizenRtsDocumentViewUrl(existingDocumentGuid)}
          downloadUrl={getCitizenRtsDocumentDownloadUrl(existingDocumentGuid)}
          fileName={existingDocument?.documentName || `${fieldLabel}.pdf`}
          label={fieldLabel}
        />
      )}
    </div>
  );
}

function getFileLatLogUploadAccept(field: any) {
  const validation = field?.validation ?? {};
  if (typeof validation.accept === "string" && validation.accept.trim()) return validation.accept;

  if (Array.isArray(validation.acceptedFormats) && validation.acceptedFormats.length) {
    return validation.acceptedFormats
      .filter((format: unknown): format is string => typeof format === "string" && Boolean(format.trim()))
      .map((format: string) => format.startsWith(".") ? format : `.${format}`)
      .join(",");
  }

  return "image/*,.pdf";
}

function DynamicFileLatLogField({
  field,
  lang,
  value,
  error,
  showError,
  onChange,
  existingDocument,
}: {
  field: any;
  lang: "en" | "hi" | "mr";
  value: unknown;
  error?: string;
  showError?: boolean;
  onChange: (value: FileLatLogFieldValue | null) => void;
  existingDocument?: {
    documentGuid?: string | null;
    documentName?: string | null;
  };
}) {
  const fileText = useTranslations("rts.serviceForm.fileLatLog");
  const [isPreviewOpen, setIsPreviewOpen] = React.useState(false);
  const [isExistingPreviewOpen, setIsExistingPreviewOpen] = React.useState(false);
  const [isGettingLocation, setIsGettingLocation] = React.useState(false);
  const [captureError, setCaptureError] = React.useState("");
  const previousValueRef = React.useRef<FileLatLogFieldValue | null>(null);
  const uploadInputRef = React.useRef<HTMLInputElement>(null);
  const captureInputRef = React.useRef<HTMLInputElement>(null);
  const hasError = Boolean(showError && error) || Boolean(captureError);
  const selectedFile = getFileLatLogFile(value);
  const savedValue = isFileLatLogFieldValue(value) ? value : null;
  const existingDocumentGuid = getFileLatLogDocumentGuid(value) || existingDocument?.documentGuid?.trim() || null;
  const metadata = savedValue?.metadata ?? null;
  const fieldLabel = t(field.label, lang);
  const uploadAccept = getFileLatLogUploadAccept(field);
  const isUploaded = Boolean(selectedFile || existingDocumentGuid);
  const fileName = selectedFile?.name || savedValue?.documentName || existingDocument?.documentName || "";
  const requiredIndicator = field.required ? <span className="text-[13px] text-red-500">*</span> : null;

  const setFileValue = (file: File, nextMetadata: FileLatLogCaptureMetadata | null) => {
    previousValueRef.current = savedValue;
    onChange({
      file,
      documentGuid: existingDocumentGuid,
      documentName: file.name,
      metadata: nextMetadata,
    });
  };

  const validateCaptureImage = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setCaptureError(fileText("imageOnly"));
      return false;
    }
    return true;
  };

  const handleCapture = (file: File | null) => {
    if (!file || !validateCaptureImage(file)) return;
    if (!navigator.geolocation) {
      setCaptureError(fileText("cameraRequired"));
      return;
    }

    setCaptureError("");
    setIsGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
          setCaptureError(fileText("locationUnavailable"));
          setIsGettingLocation(false);
          return;
        }

        const googleMapsUrl = buildGoogleMapsLocationUrl(latitude, longitude);
        if (!googleMapsUrl) {
          setCaptureError(fileText("locationUnavailable"));
          setIsGettingLocation(false);
          return;
        }

        setFileValue(file, {
          latitude,
          longitude,
          accuracy: Number.isFinite(accuracy) ? accuracy : null,
          capturedAt: new Date().toISOString(),
          source: "camera",
          googleMapsUrl,
        });
        setIsGettingLocation(false);
      },
      () => {
        setCaptureError(fileText("cameraRequired"));
        setIsGettingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }
    );
  };

  const formattedCaptureDate = metadata?.source === "camera"
    ? new Intl.DateTimeFormat(lang === "mr" ? "mr-IN" : lang === "hi" ? "hi-IN" : "en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(metadata.capturedAt))
    : null;

  return (
    <div className="h-full">
      <div className={`rounded-[8px] border bg-[#f9fafb] px-3 py-3 transition-colors ${hasError ? "border-red-400 bg-red-50/40" : isUploaded ? "border-[#27d3cf] bg-[#f8fffe]" : "border-[#d8e1ec] hover:border-[#27d3cf]"}`}>
        <div className="flex min-w-0 items-start gap-3">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border ${hasError ? "border-red-200 bg-white text-red-500" : isUploaded ? "border-[#b9f0ec] bg-[#efffff] text-[#10b981]" : "border-[#dfe6ef] bg-[#f8fbff] text-[#98a7ba]"}`}>
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className={`flex items-start gap-1 text-[12px] font-semibold ${hasError ? "text-red-500" : "text-[#1d3557]"}`}>
              <span className="min-w-0 break-words leading-4">{fieldLabel}</span>
              {requiredIndicator}
            </div>
            <p className="mt-0.5 break-words text-[11px] leading-4 text-[#93a4b8]">{fileName || getFileValidationHint(field, lang) || "IMAGE"}</p>
          </div>
        </div>

        {metadata?.source === "camera" && (
          <div className="mt-3 grid gap-1 rounded-md border border-emerald-100 bg-emerald-50/60 px-2.5 py-2 text-[11px] text-emerald-900 sm:grid-cols-2">
            <div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />{fileText("coordinates", { latitude: metadata.latitude.toFixed(6), longitude: metadata.longitude.toFixed(6) })}</div>
            <div>{fileText("accuracy", { accuracy: Math.round(metadata.accuracy ?? 0) })}</div>
            {formattedCaptureDate && <div className="sm:col-span-2">{fileText("capturedAt", { date: formattedCaptureDate })}</div>}
          </div>
        )}

        {metadata?.source === "upload" && (
          <div className="mt-3 space-y-1.5 rounded-md border border-blue-100 bg-blue-50/60 px-2.5 py-2 text-[11px] text-blue-950">
            <label className="block font-semibold text-blue-800" htmlFor={`file-lat-log-map-${field.id}`}>
              {fileText("mapLink")}<span className="text-[13px] text-red-500">*</span>
            </label>
            <input
              id={`file-lat-log-map-${field.id}`}
              type="url"
              inputMode="url"
              value={metadata.googleMapsUrl}
              onChange={(event) => {
                onChange({
                  file: selectedFile,
                  documentGuid: existingDocumentGuid,
                  documentName: fileName || null,
                  metadata: { source: "upload", googleMapsUrl: event.target.value },
                });
              }}
              placeholder={fileText("mapLinkPlaceholder")}
              className="h-8 w-full rounded-md border border-blue-200 bg-white px-2 text-[11px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <p className="text-[10px] text-blue-700">{fileText("manualLocationHint")}</p>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {isUploaded && (
            <button type="button" onClick={() => selectedFile ? setIsPreviewOpen(true) : setIsExistingPreviewOpen(true)} className="inline-flex h-[30px] items-center justify-center gap-1 rounded-[6px] border border-blue-200 bg-blue-50 px-2 text-[11px] font-semibold text-blue-600 transition-colors hover:bg-blue-100">
              <Eye className="h-3.5 w-3.5" />{fileText("view")}
            </button>
          )}
          <button type="button" onClick={() => uploadInputRef.current?.click()} className="inline-flex h-[30px] items-center justify-center gap-1 rounded-[6px] border border-cyan-200 bg-cyan-50 px-2 text-[11px] font-semibold text-cyan-700 transition-colors hover:bg-cyan-100">
            <Upload className="h-3.5 w-3.5" />{fileText("upload")}
          </button>
          <button type="button" onClick={() => captureInputRef.current?.click()} disabled={isGettingLocation} className="inline-flex h-[30px] items-center justify-center gap-1 rounded-[6px] border border-orange-200 bg-orange-50 px-2 text-[11px] font-semibold text-orange-700 transition-colors hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-60">
            {isGettingLocation ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}{isGettingLocation ? fileText("capturingLocation") : fileText("capture")}
          </button>
          {selectedFile && (
            <button type="button" onClick={() => onChange(previousValueRef.current)} className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[6px] border border-[#fecaca] bg-[#fff1f2] text-[#ef4444] transition-colors hover:bg-[#ffe4e6]" aria-label={fileText("remove")} title={fileText("remove")}>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <input ref={uploadInputRef} type="file" accept={uploadAccept} className="sr-only" onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          if (file) {
            setCaptureError("");
            setFileValue(file, { source: "upload", googleMapsUrl: metadata?.source === "upload" ? metadata.googleMapsUrl : "" });
          }
          event.currentTarget.value = "";
        }} />
        <input ref={captureInputRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => { handleCapture(event.target.files?.[0] ?? null); event.currentTarget.value = ""; }} />
      </div>
      {captureError ? <div className={FIELD_ERROR_CLASS}>{captureError}</div> : null}
      {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
      <DocumentFormPreview key={selectedFile ? `${selectedFile.name}:${selectedFile.lastModified}:${selectedFile.size}` : "empty"} file={selectedFile} open={isPreviewOpen} onClose={() => setIsPreviewOpen(false)} />
      {isExistingPreviewOpen && existingDocumentGuid && <RtsApplicationDocumentView open onClose={() => setIsExistingPreviewOpen(false)} fileUrl={getCitizenRtsDocumentViewUrl(existingDocumentGuid)} downloadUrl={getCitizenRtsDocumentDownloadUrl(existingDocumentGuid)} fileName={savedValue?.documentName || existingDocument?.documentName || `${fieldLabel}.jpg`} label={fieldLabel} />}
    </div>
  );
}

function DynamicSearchableSelectField({
  field,
  lang,
  value,
  error,
  showError,
  onChange,
}: {
  field: SelectField;
  lang: "en" | "hi" | "mr";
  value: unknown;
  error?: string;
  showError?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const hasError = Boolean(showError && error);
  const selectedValue = typeof value === "string" ? value : "";
  const selectedOption = field.options.find((option) => option.value === selectedValue);
  const placeholder = lang === "hi" ? "चयन करें" : lang === "mr" ? "निवडा" : "Select";
  const searchPlaceholder = lang === "hi" ? "विकल्प खोजें..." : lang === "mr" ? "पर्याय शोधा..." : "Search options...";
  const noOptions = lang === "hi" ? "कोई विकल्प नहीं मिला" : lang === "mr" ? "पर्याय सापडला नाही" : "No options found";
  const fieldLabel = t(field.label, lang);
  const disabled = Boolean(field.disabled || field.readOnly);
  const required = Boolean((field as SelectField & { required?: boolean }).required);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredOptions = field.options.filter((option) => {
    if (!normalizedQuery) return true;
    return `${option.value} ${t(option.label, lang)}`.toLocaleLowerCase().includes(normalizedQuery);
  });

  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectOption = (option: { value: string }) => {
    onChange(option.value);
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="relative" ref={rootRef}>
      <label className={`mb-1 block text-[12px] font-medium ${getLabelColorClass(hasError)}`}>
        <span className="inline-flex items-center gap-1">
          <span>{fieldLabel}</span>
          {required ? <span className="text-[13px] text-red-500">*</span> : null}
        </span>
      </label>

      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={fieldLabel}
        onClick={() => {
          if (!disabled) setOpen((current) => !current);
        }}
        className={getControlClass(
          hasError,
          `flex h-[40px] items-center justify-between gap-2 py-2 text-left ${disabled ? "cursor-not-allowed bg-slate-100 text-slate-400" : ""}`
        )}
      >
        <span className={selectedOption ? "truncate" : "truncate text-slate-400"}>
          {selectedOption ? t(selectedOption.label, lang) : placeholder}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div className="absolute z-[60] mt-1 w-full overflow-hidden rounded-[6px] border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 p-2">
            <div className="flex h-9 items-center gap-2 rounded-[4px] border border-slate-200 bg-slate-50 px-2">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-[13px] text-slate-800 outline-none placeholder:text-slate-400"
              />
            </div>
          </div>
          <div role="listbox" aria-label={fieldLabel} className="max-h-56 overflow-y-auto py-1">
            <button
              type="button"
              role="option"
              aria-selected={!selectedValue}
              onClick={() => {
                onChange("");
                setOpen(false);
                setQuery("");
              }}
              className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13px] text-slate-500 transition-colors hover:bg-cyan-50"
            >
              <span>{placeholder}</span>
              {!selectedValue ? <Check className="h-4 w-4 text-[#11b8b2]" /> : null}
            </button>
            {filteredOptions.length ? (
              filteredOptions.map((option) => {
                const isSelected = option.value === selectedValue;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectOption(option)}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13px] transition-colors ${
                      isSelected ? "bg-cyan-50 font-semibold text-slate-900" : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="min-w-0 break-words">{t(option.label, lang)}</span>
                    {isSelected ? <Check className="h-4 w-4 shrink-0 text-[#11b8b2]" /> : null}
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-4 text-center text-[13px] text-slate-500">{noOptions}</p>
            )}
          </div>
        </div>
      ) : null}

      {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
    </div>
  );
}

function DynamicMapLinkField({
  field,
  lang,
  value,
  error,
  showError,
  onChange,
}: {
  field: MapLinkField;
  lang: "en" | "hi" | "mr";
  value: unknown;
  error?: string;
  showError?: boolean;
  onChange: (value: string) => void;
}) {
  const mapText = useTranslations("rts.serviceForm.map");
  const [isGettingLocation, setIsGettingLocation] = React.useState(false);
  const [locationError, setLocationError] = React.useState("");
  const legacyLocation = parseMapLocationValue(value);
  const resolvedUrl = getMapLocationUrl(value);
  const inputValue = legacyLocation ? resolvedUrl ?? "" : typeof value === "string" ? value : "";
  const hasError = Boolean(showError && error) || Boolean(locationError);
  const { maxLength, pattern } = getFieldRules(field);

  const handleUseDeviceLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError(mapText("errors.geolocationUnavailable"));
      return;
    }

    setLocationError("");
    setIsGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const googleMapsUrl = buildGoogleMapsLocationUrl(latitude, longitude);

        if (!googleMapsUrl) {
          setLocationError(mapText("errors.invalidCoordinates"));
          setIsGettingLocation(false);
          return;
        }

        onChange(googleMapsUrl);
        setIsGettingLocation(false);
      },
      () => {
        setLocationError(mapText("errors.geolocationDenied"));
        setIsGettingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }
    );
  };

  return (
    <div>
      <label
        htmlFor={`field-${field.id}`}
        className={`mb-1 flex min-w-0 items-start gap-1 text-[12px] font-medium ${getLabelColorClass(hasError)}`}
      >
        <span className="min-w-0 whitespace-normal break-words">{t(field.label, lang)}</span>
        {field.required ? <span className="text-[13px] text-red-500">*</span> : null}
      </label>
      <div className="relative">
        <input
          id={`field-${field.id}`}
          type="url"
          value={inputValue}
          inputMode="url"
          maxLength={typeof maxLength === "number" ? maxLength : undefined}
          pattern={pattern}
          placeholder={mapText("placeholder")}
          className={getControlClass(hasError, "h-[40px] py-2 pr-11")}
          onChange={(event) => {
            setLocationError("");
            onChange(sanitizeValue(event.target.value, field));
          }}
        />
        <button
          type="button"
          aria-label={mapText("useDeviceLocation")}
          title={mapText("useDeviceLocation")}
          disabled={isGettingLocation}
          onClick={handleUseDeviceLocation}
          className="absolute inset-y-1 right-1 inline-flex w-8 items-center justify-center rounded-[3px] text-teal-700 transition hover:bg-teal-50 disabled:cursor-wait disabled:opacity-60"
        >
          {isGettingLocation ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
        </button>
      </div>
      <p className="mt-1 text-[10px] text-slate-500">{mapText("helper")}</p>
      {locationError ? <div className={FIELD_ERROR_CLASS}>{locationError}</div> : null}
      {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
    </div>
  );
}

export default function DynamicFieldRenderer(props: {
  field: any;
  lang: "en" | "hi" | "mr";
  values: Record<string, any>;
  setValue?: (id: string, value: any, field?: any) => void;
  onChange?: (id: string, value: any, field?: any) => void;
  error?: string;
  showError?: boolean;
  existingDocument?: {
    documentGuid?: string | null;
    documentName?: string | null;
  };
  /** Number of desktop grid columns supplied by the parent form. Defaults to 4. */
  gridColumns?: 3 | 4;
}) {
  const { field, lang, values, setValue, onChange, error, showError, existingDocument, gridColumns = 4 } = props;
  const updateValue: (id: string, value: any, field?: any) => void =
    setValue ??
    onChange ??
    ((_: string, __: any) => {
      throw new Error("DynamicFieldRenderer requires setValue or onChange");
    });

  const choiceOptions = getChoiceOptions(field);
  const hasError = Boolean(showError && error);
  const rawFieldType = String((field as any)?.type ?? "").toLowerCase();
  const rawInputMode = String((field as any)?.inputMode ?? "").toLowerCase();
  const shouldUseCompactSingleSpan =
    field.type === "text" ||
    field.type === "email" ||
    field.type === "number" ||
    field.type === "tel" ||
    field.type === "select" ||
    field.type === "textarea" ||
    field.type === "file" ||
    field.type === "fileLatLog" ||
    field.type === "map" ||
    field.type === "date" ||
    rawFieldType === "time" ||
    rawFieldType === "datetime-local" ||
    rawFieldType === "month" ||
    rawFieldType === "url" ||
    rawInputMode === "url";
  const span =
    field.type === "checkbox"
      ? getCheckboxSpan(choiceOptions.length)
      : field.type === "radio" && choiceOptions.length > 0
        ? choiceOptions.length > 4
          ? 2
          : 1
        : shouldUseCompactSingleSpan
          ? 1
          : toSpan4((field as any).colSpan);
  const wrapClass = getSpanClass(span, gridColumns);
  const placeholderValue = (field as any)?.placeholder;
  const placeholderText =
    typeof placeholderValue === "string" ? placeholderValue : t(placeholderValue as any, lang);
  const requiredIndicator = (field as any)?.required ? (
    <span className="text-red-500 text-[13px]">*</span>
  ) : null;

  // ---------------------------
  // Map link with device-location support
  // ---------------------------
  if (field.type === "map" || field.type === "locationPicker") {
    return (
      <div className={wrapClass}>
        <DynamicMapLinkField
          field={field as MapLinkField}
          lang={lang}
          value={values[field.id]}
          error={error}
          showError={showError}
          onChange={(url) => updateValue(field.id, url, field)}
        />
      </div>
    );
  }

  // ---------------------------
  // ✅ SELECT
  // ---------------------------
  if (field.type === "select") {
    const f = field as SelectField;

    // ✅ SPECIAL: occupancyCertDateType => dropdown with checkboxes INSIDE list
    if (f.id === "occupancyCertDateType") {
      const [open, setOpen] = React.useState(false);
      const rootRef = React.useRef<HTMLDivElement | null>(null);

      React.useEffect(() => {
        const onDown = (e: MouseEvent) => {
          if (!rootRef.current) return;
          if (!rootRef.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        return () => document.removeEventListener("mousedown", onDown);
      }, []);

      const oc = values["certOC"] === true;
      const cc = values["certCC"] === true;
      const eb = values["certElectricityBill"] === true;
      const other = values["certOther"] === true;

      const placeholder = lang === "hi" ? "चयन करें" : lang === "mr" ? "निवडा" : "Select";

      // Show current selection text in the button
      const currentText =
        oc ? "OC Date" : eb ? "Electricity Bill Date" : cc ? "CC Date" : other ? "Other" : placeholder;

      const setAll = (nextOC: boolean, nextCC: boolean, nextEB: boolean, nextOther: boolean) => {
        updateValue("certOC", nextOC, f);
        updateValue("certCC", nextCC, f);
        updateValue("certElectricityBill", nextEB, f);
        updateValue("certOther", nextOther, f);

        // keep dropdown field value in sync (optional, but good for backend)
        const typeVal = nextOC
          ? "OC Date"
          : nextEB
          ? "Electricity Bill Date"
          : nextCC
          ? "CC Date"
          : nextOther
          ? "Other"
          : "";

        updateValue("occupancyCertDateType", typeVal, f);

        // update status
        updateValue("propertyProofStatus", computeProofStatus(nextOC, nextCC, nextEB), f);
      };

      const onToggle = (type: "OC Date" | "CC Date" | "Electricity Bill Date" | "Other") => {
        if (type === "OC Date") {
          const next = !oc;
          if (next) {
            // OC checked => uncheck all others
            setAll(true, false, false, false);
          } else {
            setAll(false, cc, eb, other);
          }
          return;
        }

        // if OC already checked => block others (as per rule)
        if (oc) return;

        if (type === "CC Date") {
          const next = !cc;
          setAll(false, next, eb, other);
          return;
        }

        if (type === "Electricity Bill Date") {
          const next = !eb;

          // If Electricity checked (and OC not checked) => auto-check CC (rule)
          if (next) {
            setAll(false, true, true, other);
          } else {
            setAll(false, cc, false, other);
          }
          return;
        }

        if (type === "Other") {
          const next = !other;
          setAll(false, cc, eb, next);
          return;
        }
      };

      const disabledOtherOptions = oc; // OC locks all others

      const item = (
        label: string,
        checked: boolean,
        disabled: boolean,
        onClick: () => void
      ) => (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-sm text-left ${
            disabled ? "opacity-60 cursor-not-allowed" : "hover:bg-gray-50"
          }`}
        >
          <input
            type="checkbox"
            checked={checked}
            readOnly
            className="h-4 w-4"
          />
          <span className="truncate">{label}</span>
        </button>
      );

      return (
        <div className={wrapClass} ref={rootRef}>
          <label className={`mb-1 block text-[12px] font-medium ${getLabelColorClass(hasError)}`}>
            <span className="inline-flex items-center gap-1">
              <span>{t(f.label, lang)}</span>
              {requiredIndicator}
            </span>
          </label>

          <button
            type="button"
            className={getControlClass(hasError, "flex h-[40px] items-center justify-between py-2")}
            onClick={() => setOpen((p) => !p)}
          >
            <span className="truncate">{currentText}</span>
            <span>▾</span>
          </button>

          {open && (
            <div className="relative">
              <div className="absolute z-50 mt-2 w-full rounded-xl border bg-white shadow-lg p-2">
                {item("OC Date", oc, false, () => onToggle("OC Date"))}
                {item("CC Date", cc, disabledOtherOptions, () => onToggle("CC Date"))}
                {item(
                  "Electricity Bill Date",
                  eb,
                  disabledOtherOptions,
                  () => onToggle("Electricity Bill Date")
                )}
                {item("Other", other, disabledOtherOptions, () => onToggle("Other"))}
              </div>
            </div>
          )}
          {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
        </div>
      );
    }

    // Normal select fields use a filterable option list while keeping the same field layout.
    return (
      <div className={wrapClass}>
        <DynamicSearchableSelectField
          field={f}
          lang={lang}
          value={values[f.id]}
          error={error}
          showError={showError}
          onChange={(value) => updateValue(f.id, sanitizeValue(value, f), f)}
        />
      </div>
    );
  }

  if (field.type === "radio") {
    const f = field as any;

    return (
      <div className={wrapClass}>
        <label className={`mb-1 block text-[12px] font-medium ${getLabelColorClass(hasError)}`}>
          <span className="inline-flex items-center gap-1">
            <span>{t(f.label, lang)}</span>
            {requiredIndicator}
          </span>
        </label>
        <div className={getControlClass(hasError, "flex min-h-[40px] flex-wrap gap-x-5 gap-y-2 py-2")}>
          {f.options.map((option: any) => {
            const checked = values[f.id] === option.value;
            return (
              <label key={option.value} className="inline-flex items-center gap-2 text-[14px] text-slate-700">
                <input
                  type="radio"
                  name={f.id}
                  value={option.value}
                  checked={checked}
                  onChange={() => updateValue(f.id, option.value, f)}
                  className="h-4 w-4"
                />
                <span>{t(option.label, lang)}</span>
              </label>
            );
          })}
        </div>
        {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
      </div>
    );
  }

  if (field.type === "checkbox") {
    const f = field as CheckboxField;
    const options = choiceOptions;

    if (options.length === 0) {
      const checked =
        values[f.id] === true ||
        values[f.id] === "true" ||
        values[f.id] === "Yes" ||
        values[f.id] === "Agree";

      return (
        <div className={wrapClass}>
          <label
            className={getControlClass(
              hasError,
              "inline-flex min-h-[40px] items-start gap-3 rounded-[12px] py-3 text-[14px] text-slate-700"
            )}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => updateValue(f.id, e.target.checked, f)}
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <span className="min-w-0 whitespace-normal break-words">
              {t(f.label, lang)}
              {requiredIndicator ? <span className="ml-1 inline text-red-500">*</span> : null}
            </span>
          </label>
          {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
        </div>
      );
    }

    if (options.length > 1) {
      const selected = Array.isArray(values[f.id]) ? values[f.id].map(String) : [];

      const toggleOption = (optionValue: string) => {
        const next = selected.includes(optionValue)
          ? selected.filter((value: string) => value !== optionValue)
          : [...selected, optionValue];
        updateValue(f.id, next, f);
      };

      return (
        <div className={wrapClass}>
          <label className={`mb-1 block text-[12px] font-medium ${getLabelColorClass(hasError)}`}>
            <span className="inline-flex items-center gap-1">
              <span>{t(f.label, lang)}</span>
              {requiredIndicator}
            </span>
          </label>
          <div className={getControlClass(hasError, "flex min-h-[40px] flex-wrap gap-x-5 gap-y-2 py-2")}>
            {options.map((option) => (
              <label key={option.value} className="inline-flex items-center gap-2 text-[14px] text-slate-700">
                <input
                  type="checkbox"
                  checked={selected.includes(option.value)}
                  onChange={() => toggleOption(option.value)}
                  className="h-4 w-4"
                />
                <span>{t(option.label, lang)}</span>
              </label>
            ))}
          </div>
          {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
        </div>
      );
    }

    const singleOption = options[0];
    const checked =
      values[f.id] === true ||
      values[f.id] === "true" ||
      values[f.id] === "Yes" ||
      values[f.id] === "Agree" ||
      (singleOption ? values[f.id] === singleOption.value : false);

    return (
      <div className={wrapClass}>
        <label className={`mb-1 block text-[12px] font-medium ${getLabelColorClass(hasError)}`}>
          <span className="inline-flex items-center gap-1">
            <span>{t(f.label, lang)}</span>
            {requiredIndicator}
          </span>
        </label>
        <label className={getControlClass(hasError, "inline-flex min-h-[40px] items-center gap-2 py-2 text-[14px] text-slate-700")}>
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => updateValue(f.id, e.target.checked, f)}
            className="h-4 w-4"
          />
          <span>{singleOption ? t(singleOption.label, lang) : t(f.label, lang)}</span>
        </label>
        {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
      </div>
    );
  }

  if (field.type === "file") {
    const f = field as any;
    return (
      <div className={`${wrapClass} h-full`}>
        <DynamicFileField
          field={f}
          lang={lang}
          value={values[f.id]}
          error={error}
          showError={showError}
          onChange={(value) => updateValue(f.id, value, f)}
          existingDocument={existingDocument}
        />
      </div>
    );
  }

  if (field.type === "fileLatLog") {
    const f = field as any;
    return (
      <div className={`${wrapClass} h-full`}>
        <DynamicFileLatLogField
          field={f}
          lang={lang}
          value={values[f.id]}
          error={error}
          showError={showError}
          onChange={(value) => updateValue(f.id, value, f)}
          existingDocument={existingDocument}
        />
      </div>
    );
  }

  // ---------------------------
  // ✅ TEXT / TEXTAREA
  // ---------------------------
  const f = field as TextField;
  const isTextarea = f.type === "textarea";
  const { inputMode, maxLength, min, max, minDate, maxDate, minTime, maxTime, pattern } = getFieldRules(f);
  const htmlType = f.type === "text" ? "text" : (f.type as any);
  const minProp =
    htmlType === "date" || htmlType === "datetime-local" || htmlType === "month"
      ? minDate
      : htmlType === "time"
        ? minTime
        : typeof min === "number"
          ? min
          : typeof (f as any)?.min === "string"
            ? (f as any).min
            : undefined;
  const maxProp =
    htmlType === "date" || htmlType === "datetime-local" || htmlType === "month"
      ? maxDate
      : htmlType === "time"
        ? maxTime
        : typeof max === "number"
          ? max
          : typeof (f as any)?.max === "string"
            ? (f as any).max
            : undefined;

  return (
    <div className={wrapClass}>
      <label className={`mb-1 flex min-w-0 items-start gap-1 text-[12px] font-medium ${getLabelColorClass(hasError)}`}>
        <span className="min-w-0 whitespace-normal break-words">{t((f as any).label, lang)}</span>
        {requiredIndicator}
      </label>
      {isTextarea ? (
        <textarea
          className={getControlClass(hasError, "min-h-[58px] py-2.5")}
          value={values[f.id] ?? ""}
          maxLength={typeof maxLength === "number" ? maxLength : undefined}
          onChange={(e) => updateValue(f.id, sanitizeValue(e.target.value, f), f)}
        />
      ) : (
        <input
          type={htmlType}
          value={values[f.id] ?? ""}
          inputMode={inputMode}
          maxLength={typeof maxLength === "number" ? maxLength : undefined}
          min={minProp}
          max={maxProp}
          pattern={pattern}
          placeholder={placeholderText}
          className={getControlClass(hasError, "h-[40px] py-2")}
          onChange={(e: any) => updateValue(f.id, sanitizeValue(e.target.value, f), f)}
        />
      )}
      {showError && error ? <div className={FIELD_ERROR_CLASS}>{error}</div> : null}
    </div>
  );
}
