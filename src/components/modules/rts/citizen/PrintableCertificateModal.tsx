"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  ShieldCheck,
  User,
  Calendar,
  Layers,
  RotateCcw,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button, Modal, OfficialCertificateSheet } from "@/components/common";
import { getIssuedCertificateAction } from "@/app/[locale]/rts/dashboard/rts-applications/actions";
import type { RTSIssuedCertificate } from "@/types/rts/certificate.types";
import { useFormatter, useTranslations } from "next-intl";

interface PrintableCertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  applicationNo?: string;
  applicationId?: number;
  certificateNo?: string;
  isManualCertificate?: boolean;
  certificateType?: number;
  onUploadCertificate?: () => void;
}

interface PreviewControlsProps {
  zoom: number;
  labels: {
    zoomOut: string;
    zoomIn: string;
    resetView: string;
  };
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
}

function PreviewControls({ zoom, labels, onZoomIn, onZoomOut, onReset }: PreviewControlsProps) {
  const minimumZoom = 0.65;

  return (
    <div className="absolute right-4 top-4 z-10 flex items-center gap-1 rounded-lg border border-white/20 bg-slate-900/85 p-1 text-white shadow-lg">
      <button
        type="button"
        onClick={onZoomOut}
        disabled={zoom <= minimumZoom}
        className="rounded p-2 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
        title={labels.zoomOut}
      >
        <ZoomOut className="h-4 w-4" />
      </button>
      <span className="min-w-11 text-center text-xs font-bold">{Math.round(zoom * 100)}%</span>
      <button
        type="button"
        onClick={onZoomIn}
        disabled={zoom >= 2.5}
        className="rounded p-2 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
        title={labels.zoomIn}
      >
        <ZoomIn className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onReset}
        className="rounded p-2 transition hover:bg-white/15"
        title={labels.resetView}
      >
        <RotateCcw className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function PrintableCertificateModal({
  isOpen,
  onClose,
  applicationNo,
  applicationId,
  certificateNo,
  isManualCertificate,
  certificateType,
  onUploadCertificate,
}: PrintableCertificateModalProps) {
  const t = useTranslations("rts.applicationDashboard.processDrawer.certificateViewer");
  const format = useFormatter();

  const [loading, setLoading] = useState(false);
  const [certificate, setCertificate] = useState<RTSIssuedCertificate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isImage, setIsImage] = useState<boolean>(true);
  const [previewZoom, setPreviewZoom] = useState(0.65);
  const [previewPosition, setPreviewPosition] = useState({ x: 0, y: 0 });
  const [isDraggingPreview, setIsDraggingPreview] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });

  const isManual = certificate?.certificateType === 2 || certificateType === 2 || isManualCertificate === true;
  const lookupKey = applicationNo || (applicationId ? String(applicationId) : "") || certificateNo || "";

  const docViewUrl = certificate?.documentGuid
    ? `/api/rts/documents/${certificate.documentGuid}/view`
    : certificate?.documentDownloadUrl || "";

  const docDownloadUrl = certificate?.documentDownloadUrl ||
    (certificate?.documentGuid ? `/api/rts/documents/${certificate.documentGuid}/download` : "#");

  useEffect(() => {
    if (!isOpen || !lookupKey) return;

    const fetchCertificate = async () => {
      setLoading(true);
      setError(null);
      setIsImage(true);
      setPreviewZoom(0.65);
      setPreviewPosition({ x: 0, y: 0 });
      setIsDraggingPreview(false);
      try {
        const res = await getIssuedCertificateAction(lookupKey);

        if (res && res.success && res.data) {
          setCertificate(res.data);
        } else {
          setError(res?.error || t("notFound"));
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t("loadFailed"));
      } finally {
        setLoading(false);
      }
    };

    fetchCertificate();
  }, [isOpen, lookupKey, t]);

  const resetPreview = () => {
    setPreviewZoom(0.65);
    setPreviewPosition({ x: 0, y: 0 });
    setIsDraggingPreview(false);
  };

  const updatePreviewZoom = (direction: 1 | -1) => {
    setPreviewZoom((current) => {
      const next = Math.min(2.5, Math.max(0.65, Number((current + direction * 0.15).toFixed(2))));
      if (next === 0.65) setPreviewPosition({ x: 0, y: 0 });
      return next;
    });
  };

  const beginPreviewDrag = (clientX: number, clientY: number) => {
    if (previewZoom <= 0.65) return;
    setIsDraggingPreview(true);
    dragStart.current = { x: clientX - previewPosition.x, y: clientY - previewPosition.y };
  };

  const movePreviewDrag = (clientX: number, clientY: number) => {
    if (!isDraggingPreview) return;
    setPreviewPosition({ x: clientX - dragStart.current.x, y: clientY - dragStart.current.y });
  };

  const handlePrint = () => {
    if (isManual && docViewUrl) {
      const printWindow = window.open("", "_blank");
      if (!printWindow) return;
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>${certificate?.certificateNo || t("certificateFallback")}</title>
            <meta charset="utf-8" />
            <style>
              @page { size: A4 portrait; margin: 8mm; }
              body { margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: 'Segoe UI', Arial, sans-serif; background: #fff; text-align: center; }
              .header { font-size: 13px; font-weight: bold; margin-bottom: 6px; color: #1e293b; }
              img { max-width: 100%; max-height: 92vh; object-fit: contain; }
            </style>
          </head>
          <body>
            <div class="header">${certificate?.serviceName || t("officialCertificateFallback")} | ${certificate?.certificateNo || ""}</div>
            <img src="${docViewUrl}" alt="${t("certificateFallback")}" onload="setTimeout(() => window.print(), 500)" />
          </body>
        </html>
      `);
      printWindow.document.close();
      return;
    }

    if (!certificate?.mergedHtmlContent) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${certificate.certificateNo}</title>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
          <script src="https://cdn.tailwindcss.com"></script>
          <style>
            * {
              font-family: 'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif;
              box-sizing: border-box;
            }
            @page {
              size: A4 portrait;
              margin: 10mm;
            }
            @media print {
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: #fff !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .no-print { display: none !important; }
            }
            .official-certificate-sheet {
              border: 5px double #0f172a !important;
              box-shadow: none !important;
            }
          </style>
        </head>
        <body class="bg-white text-slate-900 p-2 md:p-4">
          ${certificate.mergedHtmlContent}
          <script>
            setTimeout(() => {
              window.print();
            }, 600);
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={isManual ? t("manualTitle") : t("issuedTitle")}
      maxWidth="xl"
      contentClassName="max-w-6xl h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] sm:h-[min(85vh,900px)] sm:max-h-[85vh]"
      headerClassName="px-4 py-3 sm:px-6 sm:py-4"
      bodyClassName="!overflow-hidden !p-0 !bg-slate-100"
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {/* Actions Bar */}
        <div className="shrink-0 border-b border-slate-200 bg-white px-3 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full border ${
              isManual
                ? "bg-amber-50 text-amber-900 border-amber-300"
                : "bg-emerald-50 text-emerald-800 border-emerald-300"
            }`}>
              <ShieldCheck className={`w-3.5 h-3.5 ${isManual ? "text-amber-600" : "text-emerald-600"}`} />
              {isManual ? t("manualBadge") : t("issuedBadge")}
            </span>
            {certificate && (
              <span className="max-w-full truncate rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-700 sm:text-xs">
                {t("certificateNumber")}: {certificate.certificateNo}
              </span>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)] gap-2 sm:mt-0 sm:flex sm:items-center">
            {isManual && certificate && docViewUrl && (
              <a
                href={docViewUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={t("openInNewTab")}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2 text-xs font-bold text-slate-800 shadow-sm transition-all hover:bg-slate-200 sm:px-3"
              >
                <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                <span className="sr-only sm:not-sr-only">{t("openInNewTab")}</span>
              </a>
            )}

            {isManual && certificate && docDownloadUrl && (
              <a
                href={docDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-emerald-700 sm:px-3.5"
              >
                <Download className="w-3.5 h-3.5" />
                {t("download")}
              </a>
            )}

            {(certificate?.mergedHtmlContent || (isManual && docViewUrl)) && (
              <Button
                onClick={handlePrint}
                disabled={loading || !certificate}
                icon={Printer}
                className="h-9 min-w-0 justify-center whitespace-nowrap rounded-lg bg-[#4b70a6] px-2 text-xs font-bold text-white shadow-sm hover:bg-[#3d5a8a] sm:px-3.5"
              >
                {t("print")}
              </Button>
            )}
          </div>
        </div>

        {/* Compact Statutory Notice Bar for Manual Certificate */}
        {isManual && (
          <div className="flex shrink-0 items-start gap-2 border-b border-amber-300 bg-amber-50/90 px-3 py-2 sm:px-6">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-[11px] font-bold leading-4 text-amber-900 sm:text-xs sm:leading-tight">
              {certificate?.departmentCollectionNotice || t("collectionNotice")}
            </p>
          </div>
        )}

        {/* One preview canvas owns navigation; zoomed certificates are panned rather than nested-scrollable. */}
        <div className="relative flex-1 min-h-0 overflow-hidden bg-slate-100">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-500 m-auto">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-2" />
              <span className="text-xs font-semibold">{t("loading")}</span>
            </div>
          ) : error ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-white rounded-lg border border-slate-200 max-w-md m-auto">
              <ShieldCheck className="w-10 h-10 text-amber-500 mb-2" />
              <h4 className="text-sm font-bold text-slate-800 mb-1">
                {isManual ? 'विभागीय मॅन्युअल प्रमाणपत्र उपलब्ध नाही' : t("unavailableTitle")}
              </h4>
              <p className="text-xs text-slate-500">
                {isManual
                  ? 'सदर अर्जाचे विभागीय मॅन्युअल प्रमाणपत्र अद्याप अधिकृतरीत्या अपलोड केलेले नाही.'
                  : error}
              </p>
              {isManual && onUploadCertificate && (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  icon={Upload}
                  onClick={() => {
                    onClose();
                    onUploadCertificate();
                  }}
                  className="mt-3 rounded-lg px-4 text-xs font-bold"
                >
                  {t("uploadCertificate")}
                </Button>
              )}
            </div>
          ) : isManual && certificate ? (
            <div className="flex h-full min-h-0 flex-col gap-1 bg-gradient-to-b from-slate-100 to-slate-200/70 p-1">
              {/* Responsive Document Viewer: Image or PDF */}
              {docViewUrl ? (
                <div className="flex min-h-[15rem] min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-[0_8px_20px_rgba(15,23,42,0.12)] sm:min-h-[18rem]">
                  <div className="flex min-w-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 text-xs sm:px-4 sm:py-2.5">
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-bold text-slate-700">
                      <FileText className="w-4 h-4 text-emerald-600" />
                      <span className="truncate">{t("uploadedCertificate")}</span>
                    </span>
                    <a
                      href={docViewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t("viewFullSize")}
                      className="flex shrink-0 items-center gap-1 font-bold text-[#4b70a6] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="sr-only sm:not-sr-only">{t("viewFullSize")}</span>
                    </a>
                  </div>

                  <div className="relative min-h-0 flex-1 overflow-hidden bg-slate-950">
                    {isImage ? (
                      <div
                        className={`flex h-full w-full touch-none items-center justify-center overflow-hidden ${previewZoom > 0.65 ? (isDraggingPreview ? "cursor-grabbing" : "cursor-grab") : ""}`}
                        onWheel={(event) => {
                          event.preventDefault();
                          updatePreviewZoom(event.deltaY < 0 ? 1 : -1);
                        }}
                        onMouseDown={(event) => beginPreviewDrag(event.clientX, event.clientY)}
                        onMouseMove={(event) => movePreviewDrag(event.clientX, event.clientY)}
                        onMouseUp={() => setIsDraggingPreview(false)}
                        onMouseLeave={() => setIsDraggingPreview(false)}
                        onTouchStart={(event) => {
                          if (event.touches.length === 1) beginPreviewDrag(event.touches[0].clientX, event.touches[0].clientY);
                        }}
                        onTouchMove={(event) => {
                          if (event.touches.length === 1) movePreviewDrag(event.touches[0].clientX, event.touches[0].clientY);
                        }}
                        onTouchEnd={() => setIsDraggingPreview(false)}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={docViewUrl}
                          alt={certificate.certificateNo || t("certificateFallback")}
                          draggable={false}
                          className="max-h-full max-w-full select-none object-contain"
                          style={{ transform: `translate(${previewPosition.x}px, ${previewPosition.y}px) scale(${previewZoom})` }}
                          onError={() => setIsImage(false)}
                        />
                        <PreviewControls
                          zoom={previewZoom}
                          labels={{ zoomOut: t("zoomOut"), zoomIn: t("zoomIn"), resetView: t("resetView") }}
                          onZoomIn={() => updatePreviewZoom(1)}
                          onZoomOut={() => updatePreviewZoom(-1)}
                          onReset={resetPreview}
                        />
                      </div>
                    ) : (
                      <iframe
                        src={docViewUrl}
                        className="h-full w-full border-0 bg-white"
                        title={t("manualDocumentTitle")}
                      />
                    )}
                  </div>
                </div>
              ) : null}

              {/* Compact Verification Metadata Strip */}
              <div className="grid shrink-0 grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-sm sm:grid-cols-4 sm:gap-2.5 sm:px-4 sm:py-3">
                <div>
                  <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                    <Layers className="w-3 h-3 text-indigo-600" /> {t("service")}
                  </span>
                  <p className="font-bold text-slate-800 truncate" title={certificate.serviceName}>
                    {certificate.serviceName || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                    <User className="w-3 h-3 text-emerald-600" /> {t("applicant")}
                  </span>
                  <p className="font-bold text-slate-800 truncate" title={certificate.applicantName}>
                    {certificate.applicantName || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-purple-600" /> {t("issuedDate")}
                  </span>
                  <p className="font-bold text-slate-800">
                    {certificate.issuedAt ? format.dateTime(new Date(certificate.issuedAt), { dateStyle: "medium" }) : "—"}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-amber-600" /> {t("status")}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[11px]">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    {t("officiallyIssued")}
                  </span>
                </div>
              </div>
            </div>
          ) : certificate?.mergedHtmlContent ? (
            <div
              className={`relative flex h-full w-full touch-none items-center justify-center overflow-hidden bg-slate-950/90 p-4 ${previewZoom > 0.65 ? (isDraggingPreview ? "cursor-grabbing" : "cursor-grab") : ""}`}
              onWheel={(event) => {
                event.preventDefault();
                updatePreviewZoom(event.deltaY < 0 ? 1 : -1);
              }}
              onMouseDown={(event) => beginPreviewDrag(event.clientX, event.clientY)}
              onMouseMove={(event) => movePreviewDrag(event.clientX, event.clientY)}
              onMouseUp={() => setIsDraggingPreview(false)}
              onMouseLeave={() => setIsDraggingPreview(false)}
              onTouchStart={(event) => {
                if (event.touches.length === 1) beginPreviewDrag(event.touches[0].clientX, event.touches[0].clientY);
              }}
              onTouchMove={(event) => {
                if (event.touches.length === 1) movePreviewDrag(event.touches[0].clientX, event.touches[0].clientY);
              }}
              onTouchEnd={() => setIsDraggingPreview(false)}
            >
              <div
                className="w-[794px] shrink-0 origin-center select-none"
                style={{ transform: `translate(${previewPosition.x}px, ${previewPosition.y}px) scale(${previewZoom})` }}
              >
                <OfficialCertificateSheet htmlContent={certificate.mergedHtmlContent} />
              </div>
              <PreviewControls
                zoom={previewZoom}
                labels={{ zoomOut: t("zoomOut"), zoomIn: t("zoomIn"), resetView: t("resetView") }}
                onZoomIn={() => updatePreviewZoom(1)}
                onZoomOut={() => updatePreviewZoom(-1)}
                onReset={resetPreview}
              />
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
