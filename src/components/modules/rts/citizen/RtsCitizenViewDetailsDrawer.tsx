"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Award, Download, FileText, GitCommit, Paperclip, CreditCard, Printer, CheckCircle2, Clock, AlertTriangle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";

import {
  getApplicationDetailAction,
  getCitizenIssuedCertificateAvailabilityAction,
  getRtsServicePaymentTimingAction,
  type RtsApplicationDetailData,
} from "@/app/[locale]/rts/dashboard/rts-applications/actions";
import { resolveCitizenResubmitNavigationAction } from "@/app/[locale]/service/dashboard/actions";
import { ApprovalStagesTimeline } from "@/components/modules/rts";
import RtsApplicationDocumentView from "@/components/modules/rts/dashboard/RtsApplicationDocumentView";
import PrintableCertificateModal from "@/components/modules/rts/citizen/PrintableCertificateModal";
import { Button, Card, Drawer, ViewButton } from "@/components/common";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  downloadRtsDocument,
  getCitizenRtsDocumentDownloadUrl,
  getCitizenRtsDocumentViewUrl,
} from "@/lib/api/rts/rtsdocument.client";
import { PaymentCheckoutModal } from "@/components/modules/rts/citizen/PaymentCheckoutModal";
import { PaymentReceiptModal } from "@/components/modules/rts/citizen/PaymentReceiptModal";
import {
  getPaymentReceiptAction,
  getPaymentStatusAction,
} from "@/app/[locale]/service/payment/actions";
import type { PaymentReceiptResult, PaymentStatusResult } from "@/lib/api/rts/rtspayment.service";
import type { Language } from "@/types/language.type";
import type { RTSIssuedCertificateAvailability } from "@/types/rts/certificate.types";
import type { RtsMisDashboardUserApplicationItem } from "@/types/rts/rtscitizendashboard.types";
import { isPaymentClearancePending } from "@/lib/utils/rts/payment-demand-status";

type RtsCitizenViewDetailsDrawerProps = {
  application: RtsMisDashboardUserApplicationItem | null;
  language: Language;
  onClose: () => void;
  departments?: any[];
  /** SSR-loaded for the dashboard route; the local fetch remains a fallback for other consumers. */
  detailData?: RtsApplicationDetailData | null;
  /** SSR-loaded payment state; fetched via action only for non-dashboard consumers. */
  paymentStatusData?: PaymentStatusResult | null;
  onOpenPayment?: (applicationNo: string) => void;
  onOpenReceipt?: (receiptNo: string, applicationNo: string) => void;
};

type NormalizedStatus = "approved" | "rejected" | "pending" | "reverted";

function normalizeStatus(status: string): NormalizedStatus {
  const normalized = status.toLowerCase();
  if (normalized.includes("approved")) return "approved";
  if (normalized.includes("rejected") || normalized.includes("failed") || normalized.includes("discarded")) {
    return "rejected";
  }
  if (normalized.includes("reverted")) return "reverted";
  return "pending";
}

function formatSubmittedDate(value: string, locale: Language): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(locale === "mr" ? "mr-IN" : locale === "hi" ? "hi-IN" : "en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function RtsCitizenViewDetailsDrawer({
  application,
  language,
  onClose,
  departments,
  detailData,
  paymentStatusData,
  onOpenPayment,
  onOpenReceipt,
}: RtsCitizenViewDetailsDrawerProps) {
  const t = useTranslations("rts.citizenDashboard");
  const locale = useLocale();
  const router = useRouter();
  const numberFormatter = new Intl.NumberFormat(
    locale === "mr" ? "mr-IN" : locale === "hi" ? "hi-IN" : "en-IN",
  );
  const tCommon = useTranslations("common");
  const [detail, setDetail] = useState<RtsApplicationDetailData | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusResult | null>(null);
  const [isPaymentAfterApproval, setIsPaymentAfterApproval] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isOpeningResubmit, setIsOpeningResubmit] = useState(false);
  const [receiptModalData, setReceiptModalData] = useState<PaymentReceiptResult | null>(null);
  const [isReceiptLoading, setIsReceiptLoading] = useState(false);
  const [isPrintCertModalOpen, setIsPrintCertModalOpen] = useState(false);
  const [certificateAvailability, setCertificateAvailability] =
    useState<RTSIssuedCertificateAvailability | null>(null);
  const [certificateAvailabilityApplicationNo, setCertificateAvailabilityApplicationNo] =
    useState<string | null>(null);
  const [certificateAvailabilityRetry, setCertificateAvailabilityRetry] = useState(0);
  const [viewingDoc, setViewingDoc] = useState<{
    fileUrl: string;
    downloadUrl: string;
    fileName: string;
    label: string;
  } | null>(null);
  const applicationNumber = application?.applicationNo;
  const resolvedDetail = detailData ?? detail;
  const normalizedStatus = application ? normalizeStatus(application.status) : "pending";
  const appServiceName = (application?.serviceName || "").trim().toLowerCase();
  const appServiceNameLocal = (application?.serviceNameLocal || "").trim().toLowerCase();
  const matchedService = departments
    ?.flatMap((d: any) => d.services || [])
    .find((s: any) => {
      if (resolvedDetail?.serviceId && String(s.id) === String(resolvedDetail.serviceId)) return true;
      const sEn = (typeof s.name === "object" ? s.name?.en : typeof s.name === "string" ? s.name : "").trim().toLowerCase();
      const sMr = (typeof s.name === "object" ? s.name?.mr : "").trim().toLowerCase();
      const sLocal = (typeof (s as any).serviceNameLocal === "string" ? (s as any).serviceNameLocal : "").trim().toLowerCase();
      if (sEn && (sEn === appServiceName || appServiceName.includes(sEn) || sEn.includes(appServiceName))) return true;
      if (sMr && (sMr === appServiceName || sMr === appServiceNameLocal || appServiceNameLocal.includes(sMr) || sMr.includes(appServiceNameLocal))) return true;
      if (sLocal && (sLocal === appServiceName || sLocal === appServiceNameLocal)) return true;
      return false;
    });
  const isCertRequired = matchedService
    ? (matchedService.isCertificateRequired === true && matchedService.certificateType !== 0)
    : (resolvedDetail?.isCertificateRequired === true && resolvedDetail?.certificateType !== 0);
  const certType = isCertRequired
    ? (matchedService?.certificateType ?? resolvedDetail?.certificateType ?? 1)
    : 0;
  const shouldCheckCertificateAvailability = Boolean(
    applicationNumber && normalizedStatus === "approved" && isCertRequired && certType !== 0
  );
  const certificateAvailabilityForApplication =
    certificateAvailabilityApplicationNo?.trim().toLowerCase() === applicationNumber?.trim().toLowerCase()
      ? certificateAvailability
      : null;

  const handleDocumentDownload = async (document: { guid: string; label: string }) => {
    try {
      await downloadRtsDocument({
        url: getCitizenRtsDocumentDownloadUrl(document.guid),
        fallbackFileName: `${document.label.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`,
        errorMessage: t("downloadFailed"),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("downloadFailed"));
    }
  };

  const handleViewReceipt = async () => {
    if (!applicationNumber) return;
    const appId = parseInt(applicationNumber.replace(/\D/g, ""), 10);
    if (!appId) {
      toast.error(t("invalidApplicationNumber"));
      return;
    }
    setIsReceiptLoading(true);
    try {
      const res = await getPaymentReceiptAction(appId);
      if (res.success && res.data) {
        if (onOpenReceipt) {
          onOpenReceipt(res.data.receiptNo, applicationNumber);
        } else {
          setReceiptModalData(res.data);
        }
      } else {
        toast.error(t("receiptNotFound"));
      }
    } catch {
      toast.error(t("receiptRetrievalError"));
    } finally {
      setIsReceiptLoading(false);
    }
  };

  useEffect(() => {
    if (!applicationNumber) return;

    if (detailData) return;

    let cancelled = false;

    const loadDetails = async () => {
      setLoading(true);
      setDetail(null);
      try {
        const data = await getApplicationDetailAction(applicationNumber);
        if (!cancelled) setDetail(data ?? null);
      } catch (error) {
        console.error("Failed to fetch citizen application detail:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [applicationNumber, detailData]);

  useEffect(() => {
    if (!applicationNumber) return;

    const applicationId = Number.parseInt(applicationNumber.replace(/\D/g, ""), 10);
    if (!Number.isFinite(applicationId) || applicationId <= 0) return;

    let cancelled = false;

    const loadPaymentStatus = async () => {
      try {
        let status = paymentStatusData;
        if (status === undefined) {
          const response = await getPaymentStatusAction(applicationId);
          status = response.success ? response.data ?? null : null;
        }

        if (!cancelled) setPaymentStatus(status ?? null);
      } catch (error) {
        console.error("Failed to load citizen payment status:", error);
      }
    };

    void loadPaymentStatus();

    return () => {
      cancelled = true;
    };
  }, [applicationNumber, paymentStatusData]);

  useEffect(() => {
    const detailMatchesApplication =
      detail?.applicationNo?.trim().toLowerCase() === applicationNumber?.trim().toLowerCase();
    const serviceId = Number(
      detailData?.serviceId ?? (detailMatchesApplication ? detail?.serviceId : undefined)
    );
    if (!Number.isInteger(serviceId) || serviceId <= 0) {
      setIsPaymentAfterApproval(null);
      return;
    }

    let cancelled = false;
    setIsPaymentAfterApproval(null);

    const loadPaymentTiming = async () => {
      const response = await getRtsServicePaymentTimingAction(serviceId);
      if (!cancelled) {
        // A failed configuration lookup must not expose an early payment action.
        setIsPaymentAfterApproval(response.success ? response.isPaymentAfterApproval === true : null);
      }
    };

    void loadPaymentTiming();
    return () => {
      cancelled = true;
    };
  }, [applicationNumber, detail?.applicationNo, detail?.serviceId, detailData?.serviceId]);

  useEffect(() => {
    if (!applicationNumber || !shouldCheckCertificateAvailability) {
      setCertificateAvailability(null);
      setCertificateAvailabilityApplicationNo(null);
      return;
    }

    let cancelled = false;
    setCertificateAvailability(null);
    setCertificateAvailabilityApplicationNo(null);

    const loadCertificateAvailability = async () => {
      const result = await getCitizenIssuedCertificateAvailabilityAction(applicationNumber);
      if (!cancelled) {
        setCertificateAvailability(result);
        setCertificateAvailabilityApplicationNo(applicationNumber);
      }
    };

    void loadCertificateAvailability();
    return () => {
      cancelled = true;
    };
  }, [applicationNumber, certificateAvailabilityRetry, shouldCheckCertificateAvailability]);

  if (!application) return null;

  const resolvedPaymentStatus = paymentStatus?.applicationNo.trim().toLowerCase() === applicationNumber?.trim().toLowerCase()
    ? paymentStatus
    : paymentStatusData ?? null;
  const isLoadingDetails = detailData ? false : loading;
  const canOpenPayment =
    isPaymentAfterApproval === false ||
    (isPaymentAfterApproval === true && normalizedStatus === "approved");

  const isRevertedToCitizen = resolvedDetail?.isRevertedToCitizen === true;
  const currentApprovalStage = resolvedDetail?.approvalStages?.find(
    (stage) => stage.isCurrentStage
  );
  const revertedRemark =
    currentApprovalStage?.remark?.trim() ||
    resolvedDetail?.remark?.trim() ||
    application.remark?.trim();
  const handleOpenResubmit = async () => {
    if (isOpeningResubmit) return;

    setIsOpeningResubmit(true);
    try {
      const result = await resolveCitizenResubmitNavigationAction(application.applicationNo);
      if (!result.success) {
        console.error("Unable to resolve citizen correction form:", result.error);
        toast.error(t("resubmitUnavailable"));
        return;
      }

      router.push(
        `/${locale}/service/${result.serviceId}?deptId=${result.departmentId}&applicationNo=${encodeURIComponent(result.applicationNo)}&applicationId=${result.applicationId}&mode=resubmit`
      );
    } catch (error) {
      console.error("Failed to open citizen correction form:", error);
      toast.error(t("resubmitUnavailable"));
    } finally {
      setIsOpeningResubmit(false);
    }
  };
  const documents = [
    ...(resolvedDetail?.documents ?? []).map((document, index) => ({
      id: document.documentId || index + 1,
      label:
        (locale === "mr" || locale === "hi") && document.documentNameLocal?.trim()
          ? document.documentNameLocal.trim()
          : document.documentName || document.local || t("documentAttachment"),
      fileName: `${(document.documentName || "Document").replace(/[^a-zA-Z0-9]/g, "_")}.pdf`,
      guid: document.documentGuid || "",
      size: document.fileSizeBytes ? `${(document.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB` : t("attachment"),
    })),
    ...(resolvedDetail?.answerGroups ?? [])
      .flatMap((group) => group.answers)
      .filter((answer) => answer.documentGuid)
      .map((answer, index) => ({
        id: answer.fieldDefinitionId || index + 1,
        label: answer.label || t("documentAttachment"),
        fileName: `${(answer.label || "Document").replace(/[^a-zA-Z0-9]/g, "_")}.pdf`,
        guid: answer.documentGuid || "",
        size: t("attachment"),
      })),
  ];

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        width="md"
        hideHeader
        bodyClassName="relative overflow-hidden"
        footer={
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {tCommon("buttons.close")}
          </Button>
        }
      >
        <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-blue-200 bg-[#143D7D] px-4 py-3 text-white shadow-sm sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="inline-flex max-w-full truncate rounded bg-white/10 px-2 py-0.5 font-mono text-[9px] font-bold text-blue-100">
                  {application.applicationNo}
                </span>
                <h2 id="drawer-title" className="mt-0.5 truncate text-sm font-extrabold leading-snug sm:text-base">
                  {(language === "mr" || language === "hi") && application.serviceNameLocal
                    ? application.serviceNameLocal
                    : application.serviceName}
                </h2>
              </div>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {isLoadingDetails ? (
              <div className="p-8 text-center text-xs font-medium text-slate-400">{t("loadingApplicationDetails")}</div>
            ) : (
              <div className="space-y-2 p-3">
                <Card padding='sm' variant="elevated"
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-800">{t("applicationSummary")}</h4>
                  <div className="grid grid-cols-2 gap-3.5 text-xs font-bold text-slate-700">
                    <div>
                      <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-500">{t("applicationNumber")}</span>
                      <span className="font-extrabold text-slate-900">{application.applicationNo}</span>
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-500">{t("submittedDate")}</span>
                      <span className="font-extrabold text-slate-900">{formatSubmittedDate(application.submittedDate, language)}</span>
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-500">{t("slaTimeline")}</span>
                      <span className="font-extrabold text-blue-700">{application.sla} {t("days")}</span>
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[9px] font-bold uppercase text-slate-500">{t("status")}</span>
                      {normalizedStatus === "approved" ? (
                        <StatusBadge value activeLabel={t("approved")} />
                      ) : normalizedStatus === "rejected" ? (
                        <StatusBadge value={false} inactiveLabel={t("rejected")} />
                      ) : normalizedStatus === "reverted" ? (
                        <StatusBadge variant="warning" label={t("reverted")} />
                      ) : (
                        <StatusBadge variant="pending" label={t("pending")} />
                      )}
                    </div>
                  </div>
                </Card>

                {/* Reverted / Action Required Alert Card */}
                {isRevertedToCitizen && (
                  <Card padding='sm' variant="elevated"
                    className="space-y-3 rounded-xl border border-orange-200 bg-gradient-to-r from-orange-50 via-white to-orange-50/50"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-black text-orange-950">
                          {t("applicationRevertedTitle")}
                        </p>
                        <p className="text-[11px] font-medium text-orange-800">
                          {t("applicationRevertedDescription")}
                        </p>
                      </div>
                    </div>
                    {revertedRemark && (
                      <div className="rounded-lg border border-orange-200/90 bg-white/95 px-3 py-2.5 shadow-xs">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wide text-orange-700">
                            {t("officerRemark")}
                          </span>
                          {currentApprovalStage?.stageName && (
                            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[9px] font-bold text-orange-800">
                              {currentApprovalStage.stageName}
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap break-words text-xs font-medium leading-5 text-slate-700">
                          {revertedRemark}
                        </p>
                      </div>
                    )}
                    <div className="pt-1 flex justify-end">
                      <Button
                        type="button"
                        size="xs"
                        variant="primary"
                        icon={RotateCcw}
                        disabled={isOpeningResubmit}
                        onClick={handleOpenResubmit}
                        className="rounded-lg text-xs font-bold bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white shadow-md shadow-orange-600/20 px-4 py-2"
                      >
                        {t("editAndResubmit")}
                      </Button>
                    </div>
                  </Card>
                )}

                {/* Payment state is owned by /RTSPayment/status, not approval-officer metadata. */}
                {resolvedPaymentStatus && (() => {
                  const requiredFee = Number(resolvedPaymentStatus.requiredFee);
                  const isFeeRequired = resolvedPaymentStatus.isFeeRequired !== false && requiredFee > 0;
                  const isPaid = resolvedPaymentStatus.paymentStatus.trim().toUpperCase() === "SUCCESS";
                  const isPaymentPendingClearance = isPaymentClearancePending(resolvedPaymentStatus.paymentStatus);
                  const receiptNo = resolvedPaymentStatus.receiptNo || receiptModalData?.receiptNo;

                  if (!isFeeRequired) {
                    return (
                      <Card padding='sm' variant="elevated"
                        className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-emerald-50/50"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
                            <CheckCircle2 className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-xs font-extrabold text-emerald-900">{t("freeService")}</p>
                            <p className="text-[11px] font-medium text-emerald-700">{t("noGovernmentFeeRequired")}</p>
                          </div>
                        </div>
                      </Card>
                    );
                  }

                  return !isPaid ? (
                    <Card padding='sm' variant="elevated"
                      className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-amber-50/50"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                            <Clock className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-amber-900">
                              {t("governmentFeePending", { amount: requiredFee.toFixed(2) })}
                            </p>
                            <p className="text-[11px] font-medium text-amber-700 mt-0.5">
                              {isPaymentPendingClearance
                                ? t("paymentPendingClearance")
                                : t("paymentRequiredToProceed")}
                            </p>
                          </div>
                        </div>
                        {canOpenPayment && !isPaymentPendingClearance && (
                          <Button
                            type="button"
                            size="xs"
                            variant="primary"
                            icon={CreditCard}
                            onClick={() => {
                              if (onOpenPayment) {
                                onOpenPayment(applicationNumber!);
                              } else {
                                setIsCheckoutOpen(true);
                              }
                            }}
                            className="w-full justify-center rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 sm:w-auto sm:shrink-0"
                          >
                            {t("payFeeNow")}
                          </Button>
                        )}
                      </div>
                    </Card>
                  ) : (
                    <Card padding='sm' variant="elevated"
                      className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-emerald-50/50"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                            <CheckCircle2 className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-emerald-900">
                              {t("governmentFeePaid", { amount: requiredFee.toFixed(2) })}
                            </p>
                            <p className="break-all text-[11px] font-medium text-emerald-700">
                              {receiptNo ? t("receiptNumber", { receiptNo }) : t("officialReceiptAvailable")}
                            </p>
                          </div>
                        </div>
                        {receiptNo && (
                          <Button
                            type="button"
                            size="xs"
                            variant="secondary"
                            icon={Printer}
                            disabled={isReceiptLoading}
                            onClick={handleViewReceipt}
                            className="w-full justify-center rounded-lg border-emerald-300 bg-white text-xs font-bold text-emerald-800 hover:bg-emerald-50 sm:w-auto sm:shrink-0"
                          >
                            {t("viewReceipt")}
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })()}

                {normalizedStatus === "approved" && (!isCertRequired || certType === 0) && (
                  <Card padding='sm' variant="elevated"
                    className="rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-teal-50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-emerald-900">
                          {t("applicationApprovedSuccessfully")}
                        </p>
                        <p className="text-[11px] font-medium text-emerald-700">
                          {t("noSeparateCertificateRequired")}
                        </p>
                      </div>
                    </div>
                  </Card>
                )}

                {shouldCheckCertificateAvailability && certificateAvailabilityForApplication?.status === "not-issued" && (
                  <Card padding='sm' variant="elevated"
                    className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-amber-50/50"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                        <Clock className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-amber-950">
                          {t("certificateNotIssued")}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                          {t("certificateNotIssuedDescription")}
                        </p>
                      </div>
                    </div>
                  </Card>
                )}

                {shouldCheckCertificateAvailability && certificateAvailabilityForApplication?.status === "unavailable" && (
                  <Card padding='sm' variant="elevated"
                    className="rounded-xl border border-rose-200 bg-gradient-to-r from-rose-50 via-white to-rose-50/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-xs">
                          <AlertTriangle className="h-4 w-4" />
                        </div>
                        <p className="pt-1 text-xs font-medium text-rose-900">
                          {t("certificateStatusUnavailable")}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="xs"
                        variant="secondary"
                        icon={RotateCcw}
                        onClick={() => setCertificateAvailabilityRetry((value) => value + 1)}
                        className="shrink-0 rounded-lg text-xs font-bold"
                      >
                        {t("retryCertificateStatus")}
                      </Button>
                    </div>
                  </Card>
                )}

                {normalizedStatus === "approved" && isCertRequired && certType === 1 && certificateAvailabilityForApplication?.status === "issued" && (
                  <Card padding='sm' variant="elevated"
                    className="rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-teal-50 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <Award className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-extrabold text-emerald-900">
                            {t("officialCertificateIssued")}
                          </p>
                          <p className="text-[11px] font-medium text-emerald-700">
                            {t("viewAndDownloadCertificateDescription")}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="xs"
                        variant="primary"
                        icon={Printer}
                        onClick={() => setIsPrintCertModalOpen(true)}
                        className="rounded-xl text-xs font-bold bg-[#4b70a6] hover:bg-[#3d5a8a] text-white shrink-0 px-4 py-2 shadow-sm"
                      >
                        {t("viewAndPrintCertificate")}
                      </Button>
                    </div>
                  </Card>
                )}

                {normalizedStatus === "approved" && isCertRequired && certType === 2 && certificateAvailabilityForApplication?.status === "issued" && (
                  <Card padding='sm' variant="elevated"
                    className="rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-teal-50 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <Award className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-extrabold text-emerald-900">
                            {t("applicationApprovedMessage")}
                          </p>
                          <p className="text-[11px] font-medium text-emerald-700">
                            {t("physicalCertificateApplicable")}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="xs"
                        variant="primary"
                        icon={Printer}
                        onClick={() => setIsPrintCertModalOpen(true)}
                        className="rounded-xl text-xs font-bold bg-[#4b70a6] hover:bg-[#3d5a8a] text-white shrink-0 px-3.5 py-1.5 shadow-sm"
                      >
                        {t("viewCertificateCopy")}
                      </Button>
                    </div>

                    <div className="pt-2 border-t border-emerald-200/70 flex items-start gap-1.5 text-[11px] font-bold text-amber-900 bg-amber-50/90 rounded-lg p-2">
                      <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        {t("collectPhysicalCertificateNotice")}
                      </span>
                    </div>
                  </Card>
                )}

                {Boolean(resolvedDetail && resolvedDetail.approvalStages && resolvedDetail.approvalStages.length > 0) && (
                  <Card padding='sm' variant="elevated"
                    className="space-y-3 rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h4 className="flex items-center gap-2 text-xs font-bold uppercase text-slate-800">
                        <GitCommit className="h-4 w-4 text-blue-600" />
                        {t("approvalWorkflow")}
                      </h4>
                      <span className="rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-600">
                        {t("stages", { count: numberFormatter.format(resolvedDetail?.approvalStages?.length ?? 0) })}
                      </span>
                    </div>
                    <ApprovalStagesTimeline
                      stages={(resolvedDetail!.approvalStages ?? []).map((stage) => ({
                        id: stage.approvalFlowStageId,
                        stageName: stage.stageName,
                        stageOrder: stage.stageOrder,
                        status: stage.status,
                        isCurrentStage: stage.isCurrentStage,
                        remark: stage.remark || undefined,
                        userName: stage.userName || undefined,
                        firstName: stage.firstName || undefined,
                        lastName: stage.lastName || undefined,
                        createdDate: stage.createdDate || undefined,
                        assignedRole: stage.assignedToRole || undefined,
                        assignedToName: stage.assignedToName || undefined,
                      }))}
                    />
                  </Card>
                )}

                {documents.length > 0 && (
                  <Card padding='sm' variant="elevated" className="space-y-3 rounded-xl border border-slate-200 bg-white">
                    <h4 className="flex items-center gap-2 border-b border-slate-100 pb-2 text-xs font-bold uppercase text-slate-800">
                      <Paperclip className="h-4 w-4 text-blue-600" />
                      {t("uploadedDocuments", { count: documents.length })}
                    </h4>
                    <div className="space-y-2.5">
                      {documents.map((document) => (
                        <div key={document.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="break-words font-bold leading-5 text-slate-800 sm:truncate" title={document.label}>{document.label}</div>
                              <div className="text-[10px] font-medium text-slate-400">{document.size}</div>
                            </div>
                          </div>
                          {document.guid && (
                            <div className="flex shrink-0 items-center justify-end gap-2 self-end sm:self-auto">
                              <ViewButton
                                size="xs"
                                onClick={() => setViewingDoc({
                                  fileUrl: getCitizenRtsDocumentViewUrl(document.guid),
                                  downloadUrl: getCitizenRtsDocumentDownloadUrl(document.guid),
                                  fileName: document.fileName,
                                  label: document.label,
                                })}
                              >
                                {t("view")}
                              </ViewButton>
                              <Button type="button" variant="secondary" size="xs" icon={Download} onClick={() => handleDocumentDownload(document)}>
                                {t("download")}
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </Card>
                )}


              </div>
            )}
          </div>
        </div>
      </Drawer>

      {viewingDoc && (
        <RtsApplicationDocumentView
          open
          onClose={() => setViewingDoc(null)}
          fileUrl={viewingDoc.fileUrl}
          downloadUrl={viewingDoc.downloadUrl}
          fileName={viewingDoc.fileName}
          label={viewingDoc.label}
        />
      )}

      {isCheckoutOpen && canOpenPayment && applicationNumber && (
        <PaymentCheckoutModal
          applicationId={parseInt(applicationNumber.replace(/\D/g, ""), 10) || 1}
          applicationNo={applicationNumber}
          serviceName={(language === "mr" || language === "hi") && application.serviceNameLocal ? application.serviceNameLocal : application.serviceName}
          fees={resolvedPaymentStatus?.requiredFee ?? 0}
          onClose={() => setIsCheckoutOpen(false)}
          onSuccess={(receipt) => {
            setIsCheckoutOpen(false);
            setReceiptModalData(receipt);
          }}
        />
      )}

      {receiptModalData && (
        <PaymentReceiptModal
          receipt={receiptModalData}
          onClose={() => setReceiptModalData(null)}
        />
      )}

      {isPrintCertModalOpen && applicationNumber && (
        <PrintableCertificateModal
          isOpen={isPrintCertModalOpen}
          onClose={() => setIsPrintCertModalOpen(false)}
          applicationNo={applicationNumber}
          certificateType={certType}
          isManualCertificate={certType === 2}
        />
      )}

    </>
  );
}
