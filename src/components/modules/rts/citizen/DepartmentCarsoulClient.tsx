"use client";

import { useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import DepartmentCarousel from "@/components/common/DepartmentCarousel";
import ServiceGrid from "@/components/common/ServiceGrid";
import { useLanguage } from "@/components/Providers/LanguageProvider";
import type { Language } from "@/types/language.type";
import {
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  Search,
  Eye,
  LayoutDashboard,
  CreditCard,
  Printer,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import TableHeader from "@/components/common/TableHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Card } from "@/components/common/Card";
import RtsCitizenViewDetailsDrawer from "@/components/modules/rts/citizen/RtsCitizenViewDetailsDrawer";
import { PaymentCheckoutModal } from "@/components/modules/rts/citizen/PaymentCheckoutModal";
import { PaymentReceiptModal } from "@/components/modules/rts/citizen/PaymentReceiptModal";
import { getPaymentReceiptAction } from "@/app/[locale]/service/payment/actions";
import {
  isPaymentActionAvailable,
  isPaymentClearancePending,
} from "@/lib/utils/rts/payment-demand-status";
import type {
  CitizenDashboardPagination,
  CitizenDashboardRouteState,
} from "@/app/[locale]/service/dashboard/actions";
import type { RtsMisDashboardUserApplicationItem } from "@/types/rts/rtscitizendashboard.types";

type LangText = { en?: string; hi?: string; mr?: string } & Record<string, string | undefined>;
type Service = {
  id: string;
  icon?: string;
  name?: LangText | string;
  title?: LangText | string;
  serviceName?: string;
  [key: string]: unknown;
};

type Department = {
  id: string;
  name: LangText;
  services: Service[];
  image: string;
  icon?: string;
  displayOrder: number;
};

export type SearchService = Service & {
  __deptId: string;
  __deptName: string;
};

type DepartmentCarsoulClientProps = {
  departments: Department[];
  userApplications: RtsMisDashboardUserApplicationItem[];
  upicId?: string;
  pagination: CitizenDashboardPagination;
  routeState: CitizenDashboardRouteState;
  applicationsLoadState?: 'loading' | 'error' | 'ready';
  applicationsLoadError?: string;
  onRetryApplications?: () => void;
};

function normalize(s: string) {
  return s.toLowerCase().trim();
}

function allLabels(deptName: LangText) {
  return [deptName.en, deptName.hi, deptName.mr].filter(Boolean) as string[];
}

function pickLangText(v: LangText | string | undefined, lang: Language): string | undefined {
  if (!v) return undefined;
  if (typeof v === "string") return v;
  return v[lang] || v.en || v.hi || v.mr;
}

type CitizenApplication = RtsMisDashboardUserApplicationItem & {
  normalizedStatus: "pending" | "approved" | "rejected" | "reverted";
};

function normalizeApplicationStatus(status?: string | null): "pending" | "approved" | "rejected" | "reverted" {
  const normalized = (status ?? "").toLowerCase().trim();
  if (normalized.includes("approv") || normalized.includes("स्वीकृत") || normalized.includes("मान्य")) {
    return "approved";
  }
  if (normalized.includes("reject") || normalized.includes("नाकार") || normalized.includes("अमान्य")) {
    return "rejected";
  }
  if (normalized.includes("revert") || normalized.includes("वापस") || normalized.includes("परत")) {
    return "reverted";
  }
  return "pending";
}

function safeLang(lang: Language): Language {
  return lang === "mr" || lang === "hi" || lang === "en" ? lang : "en";
}

function formatSubmittedDate(dateString?: string, language?: Language): string {
  if (!dateString) return "—";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;

  const locale = language === "mr" ? "mr-IN" : language === "hi" ? "hi-IN" : "en-IN";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export default function DepartmentCarsoulClient({
  departments,
  userApplications,
  upicId,
  pagination,
  routeState,
  applicationsLoadState = 'ready',
  applicationsLoadError,
  onRetryApplications,
}: DepartmentCarsoulClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const deptFromUrl = (searchParams.get("deptId") ?? "").trim();

  const { language } = useLanguage();
  const lang = safeLang(language);
  const t = useTranslations('rts.citizenDashboard');
  const tCommon = useTranslations('common');
  const localePrefix = `/${lang}`;

  const [searchQuery, setSearchQuery] = useState("");
  const [isReceiptLoading, setIsReceiptLoading] = useState(false);
  const [paidAppMap, setPaidAppMap] = useState<Record<string, boolean>>({});

  const updateDashboardRoute = (
    update: (params: URLSearchParams) => void,
    mode: 'push' | 'replace' = 'push'
  ) => {
    const params = new URLSearchParams(searchParams.toString());
    update(params);
    const queryString = params.toString();
    const href = `${localePrefix}/service/dashboard${queryString ? `?${queryString}` : ''}`;
    router[mode](href, { scroll: false });
  };

  const changeApplicationPage = (pageNumber: number) => {
    if (pageNumber < 1 || pageNumber === pagination.pageNumber) return;

    updateDashboardRoute((params) => {
      params.set('pageNumber', String(pageNumber));
    });
  };

  const openDetails = (applicationNo: string) => {
    updateDashboardRoute((params) => {
      params.set('details', applicationNo);
      params.delete('payment');
      params.delete('receipt');
    });
  };

  const openPayment = (applicationNo: string, retainDetails = false) => {
    updateDashboardRoute((params) => {
      if (retainDetails) params.set('details', applicationNo);
      else params.delete('details');
      params.set('payment', applicationNo);
      params.delete('receipt');
    });
  };

  const openReceipt = (receiptNo: string, applicationNo?: string, mode: 'push' | 'replace' = 'push') => {
    updateDashboardRoute((params) => {
      if (applicationNo) params.set('details', applicationNo);
      params.delete('payment');
      params.set('receipt', receiptNo);
    }, mode);
  };

  const closeDetails = () => {
    updateDashboardRoute((params) => {
      params.delete('details');
      params.delete('payment');
      params.delete('receipt');
    }, 'replace');
  };

  const closePayment = () => {
    updateDashboardRoute((params) => {
      params.delete('payment');
      params.delete('receipt');
    }, 'replace');
  };

  const closeReceipt = () => {
    updateDashboardRoute((params) => {
      params.delete('receipt');
      params.delete('payment');
    }, 'replace');
  };

  const handleViewReceipt = async (applicationNo: string) => {
    const appId = parseInt(applicationNo.replace(/\D/g, ""), 10);
    if (!appId) {
      toast.error(lang === "mr" ? "अवैध अर्ज क्रमांक." : "Invalid application number.");
      return;
    }
    setIsReceiptLoading(true);
    try {
      const res = await getPaymentReceiptAction(appId);
      if (res.success && res.data) {
        openReceipt(res.data.receiptNo);
      } else {
        toast.error(lang === "mr" ? "या अर्जाची पावती उपलब्ध नाही किंवा शुल्क अद्याप प्रलंबित आहे." : "Receipt not found for this application.");
      }
    } catch {
      toast.error(lang === "mr" ? "पावती मिळवताना त्रुटी आली." : "Error retrieving receipt.");
    } finally {
      setIsReceiptLoading(false);
    }
  };

  const applications = useMemo<CitizenApplication[]>(
    () => userApplications.map((application) => ({
      ...application,
      normalizedStatus: normalizeApplicationStatus(application.status),
    })),
    [userApplications]
  );

  const totalSubmissionsCount = applications.length;
  const approvedCount = applications.filter((application) => application.normalizedStatus === "approved").length;
  const pendingCount = applications.filter((application) => application.normalizedStatus === "pending").length;
  const rejectedCount = applications.filter((application) => application.normalizedStatus === "rejected").length;
  const revertedCount = applications.filter((application) => application.normalizedStatus === "reverted").length;

  const isApplicationsLoading = applicationsLoadState === 'loading';
  const applicationsLoadFailed = applicationsLoadState === 'error';
  const applicationCount = (count: number) => isApplicationsLoading ? (
    <span className="inline-block h-6 w-10 animate-pulse rounded bg-slate-200 align-middle" aria-label={t('loadingApplications')} />
  ) : count;

  const filteredSubmissions = applications.filter((app) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    const serviceName = app.serviceName.toLowerCase();
    const appId = app.applicationNo.toLowerCase();
    return serviceName.includes(query) || appId.includes(query);
  });

  // Keep desktop rows and mobile cards driven by the same application and
  // payment decisions. The two layouts can differ without drifting in what
  // they allow a citizen to do.
  const getApplicationPresentation = (app: CitizenApplication) => {
    const isAppApproved = app.normalizedStatus === "approved";
    const isAppRejected = app.normalizedStatus === "rejected";
    const isAppReverted = app.normalizedStatus === "reverted";
    const serviceName = lang === "mr" && app.serviceNameLocal ? app.serviceNameLocal : app.serviceName;
    const propertyNo = app.propertyNo?.trim() || "—";
    const applicationUpicId = app.upicId?.trim() || "—";

    const matchedService = departments
      .flatMap((department) => department.services)
      .find((service) => {
        const serviceNameEn = typeof service.name === "string" ? service.name : (service.name as any)?.en;
        const serviceNameMr = typeof service.name === "object" ? (service.name as any)?.mr : undefined;
        const targetName = app.serviceName?.toLowerCase().trim();
        return (
          (serviceNameEn && serviceNameEn.toLowerCase().trim() === targetName) ||
          (serviceNameMr && serviceNameMr.toLowerCase().trim() === targetName) ||
          (service.serviceName && service.serviceName.toLowerCase().trim() === targetName)
        );
      });

    const isExternalPortalApp = Boolean((matchedService as any)?.serviceUrl) || !matchedService;
    const paymentDataUnavailable = app.paymentStatus === undefined;
    const payableFee = Number(app.payableFee ?? 0);
    const paymentStatus = app.paymentStatus?.trim().toUpperCase();
    const isPaymentPendingClearance = isPaymentClearancePending(app.paymentStatus);
    const isPaidExplicitly = !isPaymentPendingClearance && (
      paidAppMap[app.applicationNo] === true ||
      paymentStatus === "SUCCESS" ||
      (paymentDataUnavailable && (
        app.status?.toLowerCase().includes("payment received") ||
        app.status?.toLowerCase().includes("payment success") ||
        app.status?.toLowerCase().includes("payment completed") ||
        app.status?.toLowerCase().includes("paid") ||
        app.status?.toLowerCase().includes("शुल्क प्राप्त")
      ))
    );

    return {
      isAppApproved,
      isAppRejected,
      isAppReverted,
      serviceName,
      propertyNo,
      applicationUpicId,
      isExternalPortalApp,
      paymentDataUnavailable,
      payableFee,
      isPaymentPendingClearance,
      isPaidExplicitly,
      // A zero-fee service has no payment demand, even if its workflow stage
      // otherwise permits payment.
      canPayNow: payableFee > 0 &&
        !isExternalPortalApp &&
        !paymentDataUnavailable &&
        isPaymentActionAvailable({
          isPaymentAfterApproval: app.isPaymentAfterApproval,
          isApplicationApproved: isAppApproved,
        }) &&
        !isPaymentPendingClearance,
    };
  };

  const paginationControls = (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-3 pt-3">
      <p className="text-xs font-semibold text-slate-500">
        {t('page', { page: pagination.pageNumber })}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => changeApplicationPage(pagination.pageNumber - 1)}
          disabled={!pagination.hasPreviousPage}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          {t('previous')}
        </button>
        <button
          type="button"
          onClick={() => changeApplicationPage(pagination.pageNumber + 1)}
          disabled={!pagination.hasNextPage}
          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {t('next')}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  const renderDashboardOverview = () => {
    return (
      <div className="space-y-5">
        <TableHeader
          title={t('dashboardTitle')}
          subtitle={t('dashboardSubtitle')}
          icon={LayoutDashboard}
        />

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          <Card padding="none" className="relative flex min-h-[86px] items-center gap-3 overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-[#2563EB] bg-white px-3.5 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md group">
            <div className="flex-1 min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-500" title={t('totalApplications')}>{t('totalApplications')}</p>
              <p className="mt-2.5 text-xl font-extrabold leading-none text-slate-900">{applicationCount(totalSubmissionsCount)}</p>
            </div>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center border border-blue-100 bg-blue-50 text-[#2563EB] group-hover:scale-105 transition-transform shrink-0">
              <FileText className="w-5 h-5" />
            </div>
          </Card>

          <Card padding="none" className="relative flex min-h-[86px] items-center gap-3 overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-[#F59E0B] bg-white px-3.5 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md group">
            <div className="flex-1 min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-500" title={t('pendingApplications')}>{t('pendingApplications')}</p>
              <p className="mt-2.5 text-xl font-extrabold leading-none text-[#F59E0B]">{applicationCount(pendingCount)}</p>
            </div>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center border border-amber-100 bg-amber-50 text-[#F59E0B] group-hover:scale-105 transition-transform shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </Card>

          <Card padding="none" className="relative flex min-h-[86px] items-center gap-3 overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-[#10B981] bg-white px-3.5 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md group">
            <div className="flex-1 min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-500" title={t('approvedApplications')}>{t('approvedApplications')}</p>
              <p className="mt-2.5 text-xl font-extrabold leading-none text-[#10B981]">{applicationCount(approvedCount)}</p>
            </div>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center border border-emerald-100 bg-emerald-50 text-[#10B981] group-hover:scale-105 transition-transform shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </Card>

          <Card padding="none" className="relative flex min-h-[86px] items-center gap-3 overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-[#EF4444] bg-white px-3.5 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md group">
            <div className="flex-1 min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-500" title={t('rejectedApplications')}>{t('rejectedApplications')}</p>
              <p className="mt-2.5 text-xl font-extrabold leading-none text-[#EF4444]">{applicationCount(rejectedCount)}</p>
            </div>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center border border-rose-100 bg-rose-50 text-[#EF4444] group-hover:scale-105 transition-transform shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </Card>

          <Card padding="none" className="relative flex min-h-[86px] items-center gap-3 overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-violet-500 bg-white px-3.5 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md group">
            <div className="flex-1 min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-500" title={t('revertedApplications')}>{t('revertedApplications')}</p>
              <p className="mt-2.5 text-xl font-extrabold leading-none text-violet-600">{applicationCount(revertedCount)}</p>
            </div>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center border border-violet-100 bg-violet-50 text-violet-600 group-hover:scale-105 transition-transform shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
          </Card>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-sm space-y-3.5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="space-y-0.5">
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>{t('applicationsTimeline')}</span>
              </h3>
              <p className="text-[10px] text-slate-500 font-semibold">
                {t('timelineDescription')}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search size={13} />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                disabled={isApplicationsLoading || applicationsLoadFailed}
                placeholder={t('searchPlaceholder')}
                className="w-full pl-8 pr-3 py-1.5 text-slate-600 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:bg-white transition-all font-medium"
              />
            </div>
          </div>

          {isApplicationsLoading ? (
            <div className="space-y-3 py-2" aria-live="polite" aria-busy="true">
              <p className="text-center text-xs font-semibold text-slate-500">{t('loadingApplications')}</p>
              {[0, 1, 2].map((row) => (
                <div key={row} className="h-12 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : applicationsLoadFailed ? (
            <div className="py-8 text-center">
              <AlertCircle className="mx-auto mb-2 h-8 w-8 text-rose-400" />
              <p className="text-xs font-bold text-slate-700">{applicationsLoadError || t('applicationsLoadFailed')}</p>
              <button
                type="button"
                onClick={onRetryApplications}
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('retryApplications')}
              </button>
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="text-center py-8">
              <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">{t('noApplications')}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">{t('noApplicationsDesc')}</p>
            </div>
          ) : (
            <>
              <div className="space-y-3 md:hidden">
                {filteredSubmissions.map((app) => {
                  const {
                    isAppApproved,
                    isAppRejected,
                    isAppReverted,
                    serviceName,
                    propertyNo,
                    applicationUpicId,
                    isExternalPortalApp,
                    paymentDataUnavailable,
                    payableFee,
                    isPaymentPendingClearance,
                    isPaidExplicitly,
                    canPayNow,
                  } = getApplicationPresentation(app);

                  const showFee = !isExternalPortalApp && !paymentDataUnavailable;
                  const paymentLabel = payableFee <= 0
                    ? (lang === "mr" ? "विनामूल्य" : lang === "hi" ? "निःशुल्क" : "Free")
                    : isPaidExplicitly
                      ? (lang === "mr" ? "प्राप्त" : lang === "hi" ? "प्राप्त" : "Paid")
                      : isPaymentPendingClearance
                        ? t('paymentClearancePending')
                        : (lang === "mr" ? "बाकी" : lang === "hi" ? "लंबित" : "Pending");

                  return (
                    <article key={app.applicationNo} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openDetails(app.applicationNo)}
                            className="group inline-flex items-center gap-1.5 rounded-md border border-blue-200/80 bg-blue-50/90 px-2.5 py-1 font-mono text-xs font-extrabold text-[#173B73] shadow-2xs transition-all hover:bg-blue-100 hover:shadow-xs"
                            title={t('viewDetails')}
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0 text-blue-600 transition-transform group-hover:scale-110" />
                            {app.applicationNo}
                          </button>
                          <h4 className="mt-2 text-sm font-bold leading-snug text-slate-900">{serviceName}</h4>
                        </div>
                      </div>

                      {(propertyNo !== "—" || applicationUpicId !== "—") && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {propertyNo !== "—" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 bg-slate-100 px-2 py-0.5 text-[11px] font-medium leading-none text-slate-600">
                              <span className="font-normal text-slate-400">{t('propertyNumber').replace(/[:.]\s*$/, '')}:</span>
                              <span className="font-mono font-semibold text-slate-700">{propertyNo}</span>
                            </span>
                          )}
                          {applicationUpicId !== "—" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 bg-slate-100 px-2 py-0.5 text-[11px] font-medium leading-none text-slate-600">
                              <span className="font-normal text-slate-400">{t('upicNumber').replace(/[:.]\s*$/, '')}:</span>
                              <span className="font-mono font-semibold text-slate-700">{applicationUpicId}</span>
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-slate-100 py-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('submittedOn')}</p>
                          <p className="mt-0.5 text-xs font-semibold text-slate-700">{formatSubmittedDate(app.submittedDate, lang)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('slaTimeline')}</p>
                          <span className="mt-1 inline-flex rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">{app.sla} {t('days')}</span>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('statusAndStage')}</p>
                          <div className="mt-1">
                            {isAppApproved ? <StatusBadge value={true} activeLabel={t('approved')} />
                              : isAppRejected ? <StatusBadge value={false} inactiveLabel={t('rejected')} />
                                : isAppReverted ? <StatusBadge variant="warning" label={t('reverted')} />
                                  : <StatusBadge variant="pending" label={t('pending')} />}
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{lang === "mr" ? "शासकीय शुल्क" : lang === "hi" ? "शासकीय शुल्क" : "Fee Payment"}</p>
                          {showFee ? (
                            <span className={`mt-1 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${isPaidExplicitly ? "border-emerald-200 bg-emerald-50 text-emerald-800" : payableFee <= 0 ? "border-slate-200 bg-slate-100 text-slate-600" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                              {isPaidExplicitly ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                              {paymentLabel}
                            </span>
                          ) : <span className="mt-1 inline-block text-xs font-semibold text-slate-400">—</span>}
                        </div>
                      </div>

                      <div className="mt-3 flex items-stretch gap-2">
                        {isPaidExplicitly && (
                          <button type="button" disabled={isReceiptLoading} onClick={() => handleViewReceipt(app.applicationNo)} className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60">
                            <Printer className="h-3.5 w-3.5" />
                            {lang === "mr" ? "पावती" : lang === "hi" ? "रसीद" : "Receipt"}
                          </button>
                        )}
                        {!isPaidExplicitly && canPayNow && (
                          <button type="button" onClick={() => openPayment(app.applicationNo)} className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700">
                            <CreditCard className="h-3.5 w-3.5" />
                            {lang === "mr" ? `शुल्क भरा (₹${payableFee})` : lang === "hi" ? `शुल्क भरें (₹${payableFee})` : `Pay Fee Now (₹${payableFee})`}
                          </button>
                        )}
                        <button type="button" onClick={() => openDetails(app.applicationNo)} className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100">
                          <Eye className="h-3.5 w-3.5" />
                          {t('viewDetails')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="hidden overflow-x-auto md:block mb-6">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10px] font-black text-slate-400 uppercase tracking-wider border-b border-slate-100 bg-slate-50/50">
                      <th className="py-2 px-3 rounded-l-lg">{t('application')}</th>
                      <th className="py-2 px-3">{t('submittedOn')}</th>
                      <th className="py-2 px-3">{t('slaTimeline')}</th>
                      <th className="py-2 px-3">{t('statusAndStage')}</th>
                      <th className="py-2 px-3">{lang === "mr" ? "शासकीय शुल्क" : lang === "hi" ? "शासकीय शुल्क" : "Fee Payment"}</th>
                      <th className="py-2 px-3 text-right rounded-r-lg">{t('actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSubmissions.map((app, index) => {
                      const {
                        isAppApproved,
                        isAppRejected,
                        isAppReverted,
                        serviceName,
                        propertyNo,
                        applicationUpicId,
                        isExternalPortalApp,
                        paymentDataUnavailable,
                        payableFee,
                        isPaymentPendingClearance,
                        isPaidExplicitly,
                        canPayNow,
                      } = getApplicationPresentation(app);

                      const propLabel = t('propertyNumber').replace(/[:\.]\s*$/, '');
                      const upicLabel = t('upicNumber').replace(/[:\.]\s*$/, '');

                      return (
                        <tr key={index} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-3 px-3">
                            <div className="min-w-[240px] flex flex-col gap-1.5">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openDetails(app.applicationNo)}
                                  className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50/90 hover:bg-blue-100 text-[#173B73] font-mono text-xs font-extrabold border border-blue-200/80 shadow-2xs hover:shadow-xs transition-all cursor-pointer text-left"
                                  title={t('viewDetails')}
                                >
                                  <FileText className="w-3.5 h-3.5 text-blue-600 group-hover:scale-110 transition-transform shrink-0" />
                                  <span>{app.applicationNo}</span>
                                </button>
                              </div>

                              <span className="font-bold text-sm text-slate-900 leading-snug">
                                {serviceName}
                              </span>

                              {(propertyNo !== "—" || applicationUpicId !== "—") && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  {propertyNo !== "—" && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/90 text-[11px] font-medium leading-none">
                                      <span className="text-slate-400 font-normal">{propLabel}:</span>
                                      <span className="font-semibold text-slate-700 font-mono">{propertyNo}</span>
                                    </span>
                                  )}
                                  {applicationUpicId !== "—" && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/90 text-[11px] font-medium leading-none">
                                      <span className="text-slate-400 font-normal">{upicLabel}:</span>
                                      <span className="font-semibold text-slate-700 font-mono">{applicationUpicId}</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[14px] font-medium text-slate-600 whitespace-nowrap">{formatSubmittedDate(app.submittedDate, lang)}</td>
                          <td className="px-3 py-3">
                            <span className="inline-flex rounded-md border border-blue-100 bg-blue-50/70 px-2.5 py-1 text-xs font-bold text-blue-700 whitespace-nowrap">
                              {app.sla} {t('days')}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              {isAppApproved ? (
                                <StatusBadge value={true} activeLabel={t('approved')} />
                              ) : isAppRejected ? (
                                <StatusBadge value={false} inactiveLabel={t('rejected')} />
                              ) : isAppReverted ? (
                                <StatusBadge variant="warning" label={t('reverted')} />
                              ) : (
                                <StatusBadge variant="pending" label={t('pending')} />
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            {isExternalPortalApp ? (
                              <span className="text-slate-400 font-bold text-sm tracking-widest pl-2">—</span>
                            ) : paymentDataUnavailable ? (
                              <span className="text-slate-400 font-bold text-sm tracking-widest pl-2">—</span>
                            ) : payableFee <= 0 ? (
                              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                                {lang === "mr" ? "विनामूल्य" : lang === "hi" ? "निःशुल्क" : "Free"}
                              </span>
                            ) : isPaidExplicitly ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                  {lang === "mr" ? "प्राप्त" : lang === "hi" ? "प्राप्त" : "Paid"}
                                </span>
                                <button
                                  type="button"
                                  disabled={isReceiptLoading}
                                  onClick={() => handleViewReceipt(app.applicationNo)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 transition-all hover:bg-slate-200"
                                  title="पावती पहा"
                                >
                                  <Printer className="h-3.5 w-3.5 text-slate-600" />
                                  {lang === "mr" ? "पावती" : lang === "hi" ? "रसीद" : "Receipt"}
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                                  {isPaymentPendingClearance
                                    ? t('paymentClearancePending')
                                    : lang === "mr" ? "बाकी" : lang === "hi" ? "लंबित" : "Pending"}
                                </span>
                                {isPaymentPendingClearance ? (
                                  <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700">
                                    {lang === "mr" ? `शुल्क: ₹${payableFee}` : lang === "hi" ? `शुल्क: ₹${payableFee}` : `Fee: ₹${payableFee}`}
                                  </span>
                                ) : canPayNow ? (
                                  <button
                                    type="button"
                                    onClick={() => openPayment(app.applicationNo)}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow-xs transition-all hover:bg-emerald-700"
                                  >
                                    <CreditCard className="h-3.5 w-3.5" />
                                    {lang === "mr" ? `शुल्क भरा (₹${payableFee})` : lang === "hi" ? `शुल्क भरें (₹${payableFee})` : `Pay Fee (₹${payableFee})`}
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700">
                                    {lang === "mr" ? `शुल्क: ₹${payableFee}` : lang === "hi" ? `शुल्क: ₹${payableFee}` : `Fee: ₹${payableFee}`}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button
                              onClick={() => openDetails(app.applicationNo)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-50 px-3.5 py-1.5 text-xs font-bold text-blue-600 transition-all hover:bg-blue-100 hover:text-blue-700"
                              title={t('viewDetails')}
                            >
                              <Eye size={14} />
                              <span>{t('viewDetails')}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {!isApplicationsLoading && !applicationsLoadFailed && paginationControls}
        </div>

        {routeState.detailApplication && (
          <RtsCitizenViewDetailsDrawer
            application={routeState.detailApplication}
            language={lang}
            detailData={routeState.detail}
            departments={departments}
            paymentStatusData={routeState.paymentStatus}
            onClose={closeDetails}
            onOpenPayment={(applicationNo) => openPayment(applicationNo, true)}
            onOpenReceipt={(receiptNo, applicationNo) => openReceipt(receiptNo, applicationNo)}
          />
        )}

        {routeState.paymentApplication && (
          <PaymentCheckoutModal
            applicationId={parseInt(routeState.paymentApplication.applicationNo.replace(/\D/g, ''), 10) || 1}
            applicationNo={routeState.paymentApplication.applicationNo}
            serviceName={routeState.paymentApplication.serviceName}
            fees={routeState.paymentStatus?.applicationNo === routeState.paymentApplication.applicationNo
              ? Number(routeState.paymentStatus.requiredFee)
              : 0}
            onClose={closePayment}
            onSuccess={(receipt) => {
              setPaidAppMap((prev) => ({ ...prev, [routeState.paymentApplication!.applicationNo]: true }));
              openReceipt(
                receipt.receiptNo,
                routeState.detailApplication?.applicationNo,
                'replace'
              );
            }}
            onPaymentTerminal={closePayment}
          />
        )}

        {routeState.receipt && (
          <PaymentReceiptModal
            receipt={routeState.receipt}
            onClose={closeReceipt}
          />
        )}
      </div>
    );
  };
  const qRaw = (searchParams.get("q") ?? "").trim();
  const qNorm = normalize(qRaw);

  const matchedDepts = useMemo(() => {
    if (!qNorm) return [] as Department[];
    return departments.filter((department) =>
      allLabels(department.name).some((label) => normalize(label).includes(qNorm) || qNorm.includes(normalize(label))),
    );
  }, [departments, qNorm]);

  const exactDeptMatches = useMemo(() => {
    if (!qNorm) return [] as Department[];
    return matchedDepts.filter((department) => allLabels(department.name).some((label) => normalize(label) === qNorm));
  }, [matchedDepts, qNorm]);

  const results = (() => {
    if (!qNorm) return [] as SearchService[];

    const addMeta = (department: Department, service: Service): SearchService => ({
      ...service,
      __deptId: department.id,
      __deptName: pickLangText(department.name, lang) ?? department.id,
    });

    if (exactDeptMatches.length > 0) {
      return exactDeptMatches.flatMap((department) => department.services.map((service) => addMeta(department, service)));
    }

    const deptServices = matchedDepts.flatMap((department) => department.services.map((service) => addMeta(department, service)));
    const serviceMatches = departments.flatMap((department) =>
      department.services
        .filter((service) => {
          const labels = [
            ...allLabels(service.name as LangText),
            ...allLabels(service.title as LangText),
            typeof service.serviceName === "string" ? service.serviceName : "",
          ].filter(Boolean);
          return labels.some((label) => normalize(String(label)).includes(qNorm));
        })
        .map((service) => addMeta(department, service)),
    );

    return Array.from(new Map([...deptServices, ...serviceMatches].map((service) => [service.id, service])).values());
  })();

  const selectedDeptId = deptFromUrl;

  const carouselDeptId = useMemo(() => {
    if (!qNorm) return selectedDeptId;
    if (exactDeptMatches.length === 1) return exactDeptMatches[0].id;
    if (matchedDepts.length === 1) return matchedDepts[0].id;
    return selectedDeptId;
  }, [exactDeptMatches, matchedDepts, qNorm, selectedDeptId]);

  const activeDeptObj = departments.find((department) => department.id === carouselDeptId);
  const activeDeptLabel = activeDeptObj ? pickLangText(activeDeptObj.name, lang) : "";

  const handleDeptChange = (deptId: string) => {
    const params = new URLSearchParams();
    if (deptId) {
      params.set("deptId", deptId);
    }
    const q = (searchParams.get("q") ?? "").trim();
    if (q) params.set("q", q);

    const queryString = params.toString();
    router.replace(`${localePrefix}/service/dashboard${queryString ? `?${queryString}` : ""}`, { scroll: false });
  };

  return (
    <div className="mt-3 flex flex-col gap-3 md:mt-4">
      <div className="w-full lg:hidden">
        <div
          className="flex gap-2 overflow-x-auto px-3 pb-2 pt-1 sm:-mx-4 sm:px-4"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          <button
            type="button"
            onClick={() => !qNorm && handleDeptChange("")}
            disabled={!!qNorm}
            className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${(!carouselDeptId && !qNorm)
                ? 'border-teal-600 bg-teal-600 text-white shadow-md'
                : 'border-gray-200 bg-white text-gray-700 hover:border-teal-300 hover:bg-teal-50'
              } ${qNorm ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
          >
            <span className="whitespace-nowrap">{t('dashboard')}</span>
          </button>

          {departments.map((department) => {
            const isActive = department.id === carouselDeptId && !qNorm;
            const label = pickLangText(department.name, lang) ?? department.id;
            return (
              <button
                key={department.id}
                type="button"
                onClick={() => !qNorm && handleDeptChange(department.id)}
                disabled={!!qNorm}
                className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${isActive
                    ? 'border-teal-600 bg-teal-600 text-white shadow-md'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-teal-300 hover:bg-teal-50'
                  } ${qNorm ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
              >
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:gap-6 xl:gap-8 lg:max-h-[calc(100vh-230px)]">
        <div className="hidden flex-shrink-0 justify-center lg:flex lg:w-[300px] xl:w-[340px] lg:max-h-[calc(100vh-230px)] lg:overflow-y-auto lg:pr-1" style={{ scrollbarWidth: "thin" }}>
          <DepartmentCarousel
            departments={departments}
            activeDept={carouselDeptId}
            onChange={handleDeptChange}
            disabled={!!qNorm}
          />
        </div>

        <div className="min-w-0 flex-1 w-full lg:max-h-[calc(100vh-230px)] lg:overflow-y-auto lg:pr-2" style={{ scrollbarWidth: "thin" }}>
          {!carouselDeptId && !qNorm ? (
            renderDashboardOverview()
          ) : (
            <>
              <div className="mb-3 flex w-full flex-col gap-2 rounded-xl border border-[#f0e8ff] bg-gradient-to-r from-[#fff5f7] via-[#f8f9fe] to-[#fff6ef] px-3 py-2 shadow-sm sm:mb-4 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                <div className="flex flex-1 justify-center text-center">
                  {qNorm ? (
                    <h2 className="truncate px-2 text-sm font-semibold text-gray-700 sm:text-base md:text-lg">
                      {exactDeptMatches.length === 1
                        ? `---- ${pickLangText(exactDeptMatches[0].name, lang)} ----`
                        : `${t('searchResults')} - \"${qRaw}\"`}
                    </h2>
                  ) : (
                    <h2 className="truncate px-2 text-sm font-semibold text-gray-700 sm:text-base md:text-lg">
                      ---- {activeDeptLabel} ----
                    </h2>
                  )}
                </div>

                <div className="flex shrink-0 items-center justify-center gap-2 rounded-full border border-gray-100 bg-white px-3 py-1 text-xs text-gray-700 shadow">
                  <div className="h-2 w-2 rounded-full bg-green-500" />
                  <span>
                    {qNorm
                      ? `${results.length} ${t('servicesFound')}`
                      : `${activeDeptObj?.services.length ?? 0} ${t('availableServices')}`}
                  </span>
                </div>

                {qNorm ? (
                  <button
                    onClick={() => router.replace(`${localePrefix}/service/dashboard`, { scroll: false })}
                    className="shrink-0 self-center rounded-lg border bg-white px-3 py-1.5 text-xs hover:bg-gray-50 sm:self-auto"
                  >
                    {tCommon('buttons.clear')}
                  </button>
                ) : null}
              </div>

              {qNorm ? (
                <ServiceGrid departments={departments} services={results} upicId={upicId} />
              ) : (
                <ServiceGrid departments={departments} deptId={selectedDeptId} upicId={upicId} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
