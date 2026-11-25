"use server";

/**
 * dashboard/actions.ts
 * Fetches department + service data for the citizen dashboard.
 * Delegates to lib/api/dashboard.ts → lib/api/rts-citizen.api.ts
 *
 * Switch to real API: set NEXT_PUBLIC_USE_REAL_API=true in .env.local
 */

import { cookies } from "next/headers";
import { apiClient } from "@/services/api.service";
import { getDashboardDepartments } from "@/lib/api/dashboard";
import { getRtsCitizenDashboardData } from "@/lib/api/rts/rtscitizendashboard.service";
import { getApprovalApplicationsPaged } from "@/lib/api/rts/rts-application-approval.service";
import { updateRtsApplication } from "@/lib/api/rts/rtsapplication.service";
import {
  resolveExternalServiceNavigation,
  type ExternalServiceNavigationResult,
} from "@/lib/utils/rts/external-service-application";
import type { RtsMisDashboardUserApplicationItem } from "@/types/rts/rtscitizendashboard.types";
import type { DepartmentDTO } from "@/types/rts-citizen.types";
import {
  getApplicationDetailAction,
  type RtsApplicationDetailData,
} from "@/app/[locale]/rts/dashboard/rts-applications/actions";
import {
  getPaymentReceiptByNo,
  getPaymentStatus,
  getPaymentStatuses,
  type PaymentReceiptResult,
  type PaymentStatusResult,
} from "@/lib/api/rts/rtspayment.service";

export type DashboardData = {
  departments: DepartmentDTO[];
};

export type CitizenDashboardData = DashboardData & {
  userApplications: RtsMisDashboardUserApplicationItem[];
  upicId?: string;
  pagination: CitizenDashboardPagination;
};

/** The slow, citizen-specific part of the dashboard. Kept separate so the page shell can render first. */
export type CitizenDashboardApplicationsData = Omit<CitizenDashboardData, 'departments'> & {
  error?: string;
};

export type CitizenDashboardPagination = {
  pageNumber: number;
  pageSize: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

const CITIZEN_DASHBOARD_PAGE_SIZE = 50;

function normalizeCitizenDashboardPageNumber(pageNumber: number | undefined): number {
  return Number.isInteger(pageNumber) && pageNumber! > 0 ? pageNumber! : 1;
}

function createCitizenDashboardPagination(
  pageNumber: number,
  resultCount: number
): CitizenDashboardPagination {
  return {
    pageNumber,
    pageSize: CITIZEN_DASHBOARD_PAGE_SIZE,
    hasPreviousPage: pageNumber > 1,
    // The endpoint has no total-count field, so a full page is the only next-page signal.
    hasNextPage: resultCount === CITIZEN_DASHBOARD_PAGE_SIZE,
  };
}

/** Adds locally-stored payment snapshots without issuing one request per table row. */
async function attachPaymentSnapshots(
  applications: RtsMisDashboardUserApplicationItem[]
): Promise<RtsMisDashboardUserApplicationItem[]> {
  if (applications.length === 0) return applications;

  try {
    const statuses = await getPaymentStatuses(applications.map((application) => application.applicationNo));
    const statusesByApplicationNo = new Map(
      statuses.map((status) => [status.applicationNo.trim().toLowerCase(), status])
    );

    return applications.map((application) => {
      const status = statusesByApplicationNo.get(application.applicationNo.trim().toLowerCase());
      if (!status) return application;

      return {
        ...application,
        paymentTransactionId: status.transactionId ?? null,
        payableFee: status.requiredFee,
        isPaymentAfterApproval: status.isPaymentAfterApproval === true,
        hasPaymentTransaction: status.hasPaymentTransaction === true,
        paymentStatus: status.paymentStatus,
        receiptNo: status.receiptNo ?? null,
      };
    });
  } catch (error) {
    // External/legacy applications can legitimately have no local payment record.
    console.warn('Failed to load dashboard payment snapshots:', error);
    return applications;
  }
}

export async function getDashboardData(): Promise<DashboardData> {
  const departments = await getDashboardDepartments();
  return { departments };
}

type CitizenProfileCookie = {
  upicId?: string;
  name?: string;
  ownerId?: number;
};

export type CitizenDashboardRouteState = {
  detailApplication: RtsMisDashboardUserApplicationItem | null;
  detail: RtsApplicationDetailData | null;
  paymentStatus: PaymentStatusResult | null;
  paymentApplication: RtsMisDashboardUserApplicationItem | null;
  receipt: PaymentReceiptResult | null;
};

export type CitizenDashboardRouteInput = {
  details?: string;
  payment?: string;
  receipt?: string;
};

const emptyCitizenDashboardRouteState: CitizenDashboardRouteState = {
  detailApplication: null,
  detail: null,
  paymentStatus: null,
  paymentApplication: null,
  receipt: null,
};

function findCitizenApplication(
  applications: RtsMisDashboardUserApplicationItem[],
  applicationNo: string | undefined
): RtsMisDashboardUserApplicationItem | null {
  const normalizedApplicationNo = applicationNo?.trim().toLowerCase();
  if (!normalizedApplicationNo) return null;

  return applications.find((application) =>
    application.applicationNo.trim().toLowerCase() === normalizedApplicationNo
  ) ?? null;
}

/** Resolves reloadable dashboard overlays only for applications owned by this citizen. */
export async function getCitizenDashboardRouteState(
  applications: RtsMisDashboardUserApplicationItem[],
  input: CitizenDashboardRouteInput
): Promise<CitizenDashboardRouteState> {
  const detailApplication = findCitizenApplication(applications, input.details);
  const requestedPaymentApplication = findCitizenApplication(applications, input.payment);

  // Payment can only be nested under matching details when a Details route exists.
  let paymentApplication = detailApplication && input.payment
    ? requestedPaymentApplication?.applicationNo === detailApplication.applicationNo
      ? requestedPaymentApplication
      : null
    : requestedPaymentApplication;

  let receipt: PaymentReceiptResult | null = null;
  if (input.receipt?.trim()) {
    try {
      const candidate = await getPaymentReceiptByNo(input.receipt);
      const receiptApplication = candidate
        ? findCitizenApplication(applications, candidate.applicationNo)
        : null;

      // A receipt overlay must belong to the current citizen and to Details when nested.
      if (
        candidate &&
        receiptApplication &&
        (!detailApplication || receiptApplication.applicationNo === detailApplication.applicationNo)
      ) {
        receipt = candidate;
      }
    } catch (error) {
      console.error('Failed to resolve citizen dashboard receipt route:', error);
    }
  }

  const paymentStatusApplication = detailApplication ?? paymentApplication;
  const paymentStatusApplicationId = paymentStatusApplication
    ? Number.parseInt(paymentStatusApplication.applicationNo.replace(/\D/g, ''), 10)
    : null;
  let detail: RtsApplicationDetailData | null = null;
  let paymentStatus: PaymentStatusResult | null = null;

  if (detailApplication || paymentStatusApplication) {
    const [detailResult, paymentStatusResult] = await Promise.allSettled([
      detailApplication
        ? getApplicationDetailAction(detailApplication.applicationNo)
        : Promise.resolve(null),
      paymentStatusApplicationId && Number.isFinite(paymentStatusApplicationId) && paymentStatusApplicationId > 0
        ? getPaymentStatus(paymentStatusApplicationId)
        : Promise.resolve(null),
    ]);

    if (detailResult.status === 'fulfilled') {
      detail = detailResult.value;
    } else {
      console.warn('Failed to resolve citizen dashboard details route:', detailResult.reason);
    }

    if (paymentStatusResult.status === 'fulfilled') {
      paymentStatus = paymentStatusResult.value;
    } else {
      console.warn('Failed to resolve citizen dashboard payment status route:', paymentStatusResult.reason);
    }

    // A payment route must never open checkout for a free or unresolved payment status.
    if (
      paymentApplication &&
      (!paymentStatus || paymentStatus.isFeeRequired === false || Number(paymentStatus.requiredFee) <= 0)
    ) {
      paymentApplication = null;
    }
  }

  return {
    ...emptyCitizenDashboardRouteState,
    detailApplication,
    detail,
    paymentStatus,
    // Receipt wins over payment if both parameters are supplied.
    paymentApplication: receipt ? null : paymentApplication,
    receipt,
  };
}

/**
 * Loads only URL-driven overlays after the application list is already in the
 * browser. Keeping this separate prevents details, receipt, and department
 * navigation from reloading the citizen's complete UPIC application list.
 */
export async function getCitizenDashboardRouteStateAction(
  applications: RtsMisDashboardUserApplicationItem[],
  input: CitizenDashboardRouteInput = {}
): Promise<CitizenDashboardRouteState> {
  return getCitizenDashboardRouteState(applications, input);
}

type ExternalServiceNavigationActionResult =
  | ExternalServiceNavigationResult
  | {
    success: false;
    errorCode: 'login-required' | 'missing-citizen-profile';
    error: string;
  };

export type CitizenResubmitNavigationResult =
  | {
      success: true;
      applicationNo: string;
      applicationId: number;
      serviceId: number;
      departmentId: number;
    }
  | {
      success: false;
      error: string;
      errorCode?: 'login-required';
    };

/** Resolves full-form resubmit routing without changing the MIS dashboard model. */
export async function resolveCitizenResubmitNavigationAction(
  applicationNo: string
): Promise<CitizenResubmitNavigationResult> {
  const normalizedApplicationNo = applicationNo.trim();
  if (!normalizedApplicationNo) {
    return { success: false, error: "Invalid application number." };
  }

  try {
    const profileCookie = (await cookies()).get("rts_citizen_profile")?.value;
    if (!profileCookie) {
      return {
        success: false,
        error: "Citizen session is unavailable.",
        errorCode: 'login-required',
      };
    }

    const profile = JSON.parse(profileCookie) as CitizenProfileCookie;
    const upicId = profile.upicId?.trim();
    if (!upicId) {
      return {
        success: false,
        error: "Citizen profile is incomplete.",
        errorCode: 'login-required',
      };
    }

    const citizenResponse = await getRtsCitizenDashboardData({
      UpicId: upicId,
      ApplicationNo: normalizedApplicationNo,
      pageNumber: 1,
      pageSize: CITIZEN_DASHBOARD_PAGE_SIZE,
    });
    const belongsToCitizen = citizenResponse.status &&
      (citizenResponse.data.result ?? []).some(
        (application) =>
          application.applicationNo.trim().toLowerCase() ===
          normalizedApplicationNo.toLowerCase()
      );

    if (!belongsToCitizen) {
      return { success: false, error: "Application is not available for this citizen." };
    }

    const approvalApplications = await getApprovalApplicationsPaged({
      applicationNo: normalizedApplicationNo,
      pageNumber: 1,
    });
    const application = approvalApplications.applications.find(
      (candidate) =>
        candidate.applicationNo.trim().toLowerCase() ===
        normalizedApplicationNo.toLowerCase()
    );

    if (!application) {
      return { success: false, error: "Application details are unavailable." };
    }

    const applicationId = Number(application.id);
    const serviceId = Number(application.serviceId);
    const departmentId = Number(application.departmentId);

    if (
      !Number.isInteger(applicationId) || applicationId <= 0 ||
      !Number.isInteger(serviceId) || serviceId <= 0 ||
      !Number.isInteger(departmentId) || departmentId <= 0
    ) {
      return { success: false, error: "Application routing details are unavailable." };
    }

    return {
      success: true,
      applicationNo: application.applicationNo || normalizedApplicationNo,
      applicationId,
      serviceId,
      departmentId,
    };
  } catch (error) {
    console.error("Failed to resolve citizen resubmit navigation:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unable to resolve correction form.",
    };
  }
}

/** Resolves a legacy service URL without creating an RTS application record. */
export async function resolveExternalServiceNavigationAction(
  serviceId: number
): Promise<ExternalServiceNavigationActionResult> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("rts_session")?.value;
  const profileCookie = cookieStore.get("rts_citizen_profile")?.value;

  let upicId: string | null = null;
  if (sessionId && profileCookie) {
    try {
      const profile = JSON.parse(profileCookie) as CitizenProfileCookie;
      upicId = profile.upicId?.trim() || null;
    } catch {
      return {
        success: false,
        errorCode: "missing-citizen-profile",
        error: "Your citizen profile is incomplete. Please sign in again.",
      };
    }
  }

  const result = await resolveExternalServiceNavigation(serviceId, upicId);
  if (!result.success) {
    if (result.errorCode === 'missing-upic' && (!sessionId || !upicId)) {
      return {
        success: false,
        errorCode: "login-required",
        error: "Please sign in before opening this service.",
      };
    }
    return result;
  }

  return result;
}

/** Loads all citizen dashboard data from the active server-side profile session or Aaple Sarkar CUID. */
export async function getCitizenDashboardData(
  requestedPageNumber?: number,
  cuidParam?: string
): Promise<CitizenDashboardData> {
  let departments: DepartmentDTO[] = [];
  try {
    departments = await getDashboardDepartments();
  } catch (err) {
    console.error("Failed to fetch dashboard departments:", err);
  }

  const { error: _error, ...applications } = await getCitizenDashboardApplicationsData(
    requestedPageNumber,
    cuidParam
  );

  return { departments, ...applications };
}

/**
 * Loads only the potentially slow application timeline. This is intentionally
 * independent of department/service lookup so the dashboard shell is usable
 * while the external citizen-dashboard endpoint responds.
 */
async function getCitizenDashboardApplicationsData(
  requestedPageNumber?: number,
  cuidParam?: string
): Promise<CitizenDashboardApplicationsData> {
  const pageNumber = normalizeCitizenDashboardPageNumber(requestedPageNumber);
  const emptyPagination = createCitizenDashboardPagination(pageNumber, 0);

  const cookieStore = await cookies();
  const profileCookie = cookieStore.get("rts_citizen_profile")?.value;
  const cuidCookie = cuidParam?.trim() || cookieStore.get("CUID")?.value?.trim();

  // 1. If citizen accessed via Aaple Sarkar (CUID / Track ID present)
  if (cuidCookie) {
    try {
      const asResponse = await apiClient.post<{
        status: boolean;
        message: string;
        totalCount: number;
        data: Array<{
          applicationNo: string;
          aapleSarkarTrackId: string;
          rtsServiceId: number;
          mahaITServiceId: number;
          serviceName: string;
          serviceNameMr: string;
          applicationStatus: string;
          status: string;
          createdDate?: string;
          issuedCertificateGuid?: string;
          certificateUrl?: string;
          trackingUrl?: string;
        }>;
      }>('/AapleSarkar/GetAapleSarkarApplications', {
        CitizenUserId: cuidCookie,
        PageNumber: pageNumber,
        PageSize: CITIZEN_DASHBOARD_PAGE_SIZE,
      });

      const asPayload = asResponse.data;
      if (asResponse.success && asPayload?.status && Array.isArray(asPayload.data)) {
        const userApplications: RtsMisDashboardUserApplicationItem[] = asPayload.data.map(
          (item) => ({
            serviceName: item.serviceName || "Service",
            serviceNameLocal: item.serviceNameMr || item.serviceName || "सेवा",
            applicationNo: item.applicationNo || item.aapleSarkarTrackId,
            propertyNo: null,
            upicId: cuidCookie,
            sla: 15,
            submittedDate: item.createdDate || "",
            status: item.status || "Pending",
            remark: item.applicationStatus,
          })
        );

        return {
          upicId: cuidCookie,
          userApplications: await attachPaymentSnapshots(userApplications),
          pagination: {
            pageNumber,
            pageSize: CITIZEN_DASHBOARD_PAGE_SIZE,
            hasPreviousPage: pageNumber > 1,
            hasNextPage: (asPayload.totalCount ?? 0) > pageNumber * CITIZEN_DASHBOARD_PAGE_SIZE,
          },
        };
      }
    } catch (asErr) {
      console.error("Failed to load Aaple Sarkar citizen applications:", asErr);
      return {
        userApplications: [],
        pagination: emptyPagination,
        error: "Unable to load your applications right now.",
      };
    }

    return {
      upicId: cuidCookie,
      userApplications: [],
      pagination: emptyPagination,
      error: "Unable to load your applications right now.",
    };
  }

  // 2. Standard RTS citizen profile flow
  try {
    if (!profileCookie) {
      return { userApplications: [], pagination: emptyPagination };
    }

    const profile = JSON.parse(profileCookie) as CitizenProfileCookie;
    const upicId = profile.upicId?.trim();
    if (!upicId) {
      return { userApplications: [], pagination: emptyPagination };
    }

    const response = await getRtsCitizenDashboardData({
      UpicId: upicId,
      pageNumber,
      pageSize: CITIZEN_DASHBOARD_PAGE_SIZE,
    });
    const sourceApplications = response.status ? response.data.result ?? [] : [];
    const userApplications = await attachPaymentSnapshots(sourceApplications);

    return {
      upicId,
      userApplications,
      pagination: createCitizenDashboardPagination(pageNumber, userApplications.length),
    };
  } catch (error) {
    console.error("Failed to load citizen dashboard data:", error);
    return {
      userApplications: [],
      pagination: emptyPagination,
      error: "Unable to load your applications right now.",
    };
  }
}

/**
 * Client-triggered dashboard timeline load. It runs after the dashboard shell
 * is visible, avoiding a slow upstream application API from blocking the page.
 */
export async function getCitizenDashboardApplicationsAction(
  requestedPageNumber?: number,
  cuidParam?: string
): Promise<CitizenDashboardApplicationsData> {
  return getCitizenDashboardApplicationsData(requestedPageNumber, cuidParam);
}

/** Loads the logged-in citizen's MIS applications from the server-only profile cookie or Aaple Sarkar CUID. */
export async function getCitizenMisApplications(cuidParam?: string): Promise<RtsMisDashboardUserApplicationItem[]> {
  try {
    const cookieStore = await cookies();
    const profileCookie = cookieStore.get("rts_citizen_profile")?.value;
    const cuidCookie = cuidParam?.trim() || cookieStore.get("CUID")?.value?.trim();

    if (cuidCookie) {
      const asResponse = await apiClient.post<{
        status: boolean;
        data: Array<any>;
      }>('/AapleSarkar/GetAapleSarkarApplications', {
        CitizenUserId: cuidCookie,
        PageNumber: 1,
        PageSize: 100,
      }).catch(() => null);

      if (asResponse?.success && asResponse.data?.status && Array.isArray(asResponse.data.data)) {
        return asResponse.data.data.map((item) => ({
          serviceName: item.serviceName || "Service",
          serviceNameLocal: item.serviceNameMr || item.serviceName || "सेवा",
          applicationNo: item.applicationNo || item.aapleSarkarTrackId,
          propertyNo: null,
          upicId: cuidCookie,
          sla: 15,
          submittedDate: item.createdDate || "",
          status: item.status || "Pending",
          remark: item.applicationStatus,
        }));
      }
    }

    if (!profileCookie) return [];

    const profile = JSON.parse(profileCookie) as CitizenProfileCookie;
    const upicId = profile.upicId?.trim();
    if (!upicId) return [];

    const response = await getRtsCitizenDashboardData({
      UpicId: upicId,
      pageNumber: 1,
      pageSize: CITIZEN_DASHBOARD_PAGE_SIZE,
    });
    return response.status ? response.data.result ?? [] : [];
  } catch (error) {
    console.error("Failed to load citizen MIS applications:", error);
    return [];
  }
}

/**
 * Looks up UPIC-linked applications first, then retries as an application number
 * when the UPIC search has no matching rows or the backend rejects it.
 */
export type CitizenApplicationSearchResult = {
  success: boolean;
  items: RtsMisDashboardUserApplicationItem[];
  reason?: 'not-found' | 'failed';
};

export async function searchCitizenMisApplicationsAction(
  value: string
): Promise<CitizenApplicationSearchResult> {
  const normalizedValue = value.trim();
  if (!normalizedValue) {
    return {
      success: false,
      items: [],
      reason: 'not-found',
    };
  }

  let hasSuccessfulLookup = false;
  let hasRequestFailure = false;

  // 1. Try external live API (onesolutionakola.tabamc.in) by UPIC ID.
  try {
    const upicResponse = await getRtsCitizenDashboardData({
      UpicId: normalizedValue,
      pageNumber: 1,
      pageSize: CITIZEN_DASHBOARD_PAGE_SIZE,
    });

    if (upicResponse.status) {
      hasSuccessfulLookup = true;
    } else {
      hasRequestFailure = true;
    }

    if (upicResponse.status && (upicResponse.data?.result?.length ?? 0) > 0) {
      return { success: true, items: upicResponse.data.result ?? [] };
    }
  } catch {
    hasRequestFailure = true;
  }

  // 2. Try external live API (onesolutionakola.tabamc.in) by ApplicationNo.
  try {
    const applicationResponse = await getRtsCitizenDashboardData({
      ApplicationNo: normalizedValue,
      pageNumber: 1,
      pageSize: CITIZEN_DASHBOARD_PAGE_SIZE,
    });

    if (applicationResponse.status) {
      hasSuccessfulLookup = true;
    } else {
      hasRequestFailure = true;
    }

    if (applicationResponse.status && (applicationResponse.data?.result?.length ?? 0) > 0) {
      const rawItems = applicationResponse.data?.result ?? [];
      const exactMatch = rawItems.filter(
        (item) => item.applicationNo?.trim().toLowerCase() === normalizedValue.toLowerCase()
      );
      if (exactMatch.length > 0) {
        return { success: true, items: exactMatch };
      }
      const partialMatch = rawItems.filter(
        (item) => item.applicationNo?.trim().toLowerCase().includes(normalizedValue.toLowerCase())
      );
      if (partialMatch.length > 0) {
        return { success: true, items: partialMatch };
      }
    }
  } catch {
    hasRequestFailure = true;
  }

  // 3. Fallback: Search local RTS-API database (for newly created / local applications).
  try {
    const { getApprovalApplicationsPaged } = await import(
      "@/lib/api/rts/rts-application-approval.service"
    );
    const localResponse = await getApprovalApplicationsPaged({
      applicationNo: normalizedValue,
    });
    hasSuccessfulLookup = true;

    if (localResponse.applications && localResponse.applications.length > 0) {
      const exactLocal = localResponse.applications.filter(
        (app) => app.applicationNo?.trim().toLowerCase() === normalizedValue.toLowerCase()
      );
      const filteredLocal = exactLocal.length > 0 ? exactLocal : localResponse.applications;

      const localMappedItems: RtsMisDashboardUserApplicationItem[] =
        filteredLocal.map((app) => ({
          applicationNo: app.applicationNo,
          serviceName: app.serviceName || "",
          propertyNo: null,
          upicId: null,
          status: app.applicationStatus || "Submitted",
          submittedDate: app.createdDate ? new Date(app.createdDate).toISOString().split('T')[0] : "",
          sla: Number(app.sla) || 0,
        }));
      return { success: true, items: localMappedItems };
    }
  } catch (localErr) {
    hasRequestFailure = true;
    console.warn("Local RTS-API tracking lookup fallback error:", localErr);
  }

  // 4. Fallback: Search by Receipt No (e.g. REC/RTS/20260820/020027).
  try {
    const { getPaymentReceiptByNo } = await import("@/lib/api/rts/rtspayment.service");
    const receipt = await getPaymentReceiptByNo(normalizedValue);
    hasSuccessfulLookup = true;
    if (receipt && receipt.applicationNo) {
      const { getApprovalApplicationsPaged } = await import(
        "@/lib/api/rts/rts-application-approval.service"
      );
      const appRes = await getApprovalApplicationsPaged({
        applicationNo: receipt.applicationNo,
      });
      if (appRes.applications && appRes.applications.length > 0) {
        const mapped: RtsMisDashboardUserApplicationItem[] = appRes.applications.map((app) => ({
          applicationNo: app.applicationNo,
          serviceName: app.serviceName || receipt.serviceName || "",
          serviceNameLocal: receipt.serviceNameLocal,
          propertyNo: null,
          upicId: null,
          status: app.applicationStatus || "Fee Paid",
          submittedDate: app.createdDate ? new Date(app.createdDate).toISOString().split('T')[0] : "",
          sla: Number(app.sla) || 0,
        }));
        return { success: true, items: mapped };
      } else {
        const fallbackItem: RtsMisDashboardUserApplicationItem = {
          applicationNo: receipt.applicationNo,
          serviceName: receipt.serviceName || "",
          serviceNameLocal: receipt.serviceNameLocal,
          propertyNo: null,
          upicId: null,
          status: "Fee Paid",
          submittedDate: receipt.paymentDate ? new Date(receipt.paymentDate).toISOString().split('T')[0] : "",
          sla: 0,
        };
        return {
          success: true,
          items: [fallbackItem],
        };
      }
    }
  } catch (rcpErr) {
    hasRequestFailure = true;
    console.warn("Receipt lookup fallback error:", rcpErr);
  }

  return {
    success: false,
    items: [],
    reason: hasSuccessfulLookup ? 'not-found' : hasRequestFailure ? 'failed' : 'not-found',
  };
}

export type ServiceReceivingOfficer = {
  stageOrder: number;
  fullName: string | null;
  userName: string | null;
  designation: string | null;
  zoneName?: string | null;
  mobileNo?: string | null;
  email?: string | null;
  officeAddress?: string | null;
  officerRole?: string | null;
};

/** Fetches dynamic documents and workflow officers for a selected service modal. */
export async function getServiceDetailsModalInfoAction(serviceId: number, locale: string = "mr"): Promise<{
  documents: { en: string; mr?: string; hi?: string }[];
  receivingOfficer: string;
  receivingOfficerDetails: {
    fullName: string | null;
    userName: string | null;
    designation: string | null;
    zoneName?: string | null;
    mobileNo?: string | null;
    email?: string | null;
    officeAddress?: string | null;
  };
  receivingOfficers: ServiceReceivingOfficer[];
}> {
  try {
    const { getRtsFieldDefinitionsByServiceId } = await import("@/lib/api/rts/rtsfielddefinition.service");
    const fields = await getRtsFieldDefinitionsByServiceId(serviceId).catch(() => []);

    // This list is presented as "Mandatory Documents Required", so do not
    // include every field in the Document Uploads group. Optional uploads
    // still render in the application form, but must not be advertised here
    // as a required citizen document.
    const docFields = fields.filter(
      (f) => {
        const fieldType = f.fieldType?.trim().toLowerCase();
        const isFileUpload = fieldType === "file" || fieldType === "upload" || fieldType === "filelatlog";

        return isFileUpload && f.isRequired === true && f.isActive !== false;
      }
    );

    const documents = docFields.map((f) => {
      const en = (f.fieldLabel || f.fieldCode || "")
        .replace(/\s*\(\s*optional\s*\)/gi, "")
        .replace(/\s*\(\s*auto\s*\)/gi, "")
        .trim();
      const local = (f.fieldLabelLocal || f.fieldLabel || f.fieldCode || "")
        .replace(/\s*\(\s*optional\s*\)/gi, "")
        .replace(/\s*\(\s*ऐच्छिक\s*\)/gi, "")
        .replace(/\s*\(\s*auto\s*\)/gi, "")
        .trim();

      return {
        en: en || "Required Document",
        mr: local || en || "आवश्यक कागदपत्र",
        hi: local || en || "आवश्यक दस्तावेज़",
      };
    });

    let receivingOfficers: ServiceReceivingOfficer[] = [];

    // 1. Fetch official Zone-wise RTS Officer Allocations via centralized apiClient
    try {
      const officerRes = await apiClient.get<any>(
        `/rts-service-officers/by-service/${serviceId}`,
        { cache: "no-store" },
        false
      );
      if (officerRes.success && officerRes.data) {
        const rawItems = officerRes.data.items || (Array.isArray(officerRes.data) ? officerRes.data : []);
        if (Array.isArray(rawItems) && rawItems.length > 0) {
          const isEnglish = locale === "en";
          receivingOfficers = rawItems.map((item: any, idx: number) => {
            const zone = isEnglish
              ? (item.zoneName || item.zoneNameLocal)
              : (item.zoneNameLocal || item.zoneName);
            const name = isEnglish
              ? (item.officerName || item.officerNameLocal)
              : (item.officerNameLocal || item.officerName);
            const desig = isEnglish
              ? (item.designation || item.designationLocal)
              : (item.designationLocal || item.designation);
            const addr = isEnglish
              ? (item.officeAddress || item.officeAddressLocal)
              : (item.officeAddressLocal || item.officeAddress);

            return {
              stageOrder: item.displayOrder || idx + 1,
              fullName: name || null,
              userName: zone || null,
              designation: desig || null,
              zoneName: zone || null,
              mobileNo: item.mobileNo || null,
              email: item.email || null,
              officeAddress: addr || null,
              officerRole: item.officerRole || "DesignatedOfficer",
            };
          });
        }
      }
    } catch (allocErr) {
      console.warn("Could not fetch zone officer allocations:", allocErr);
    }

    // 2. Fallback to standard 4 Prabhag Samiti Officers (Sachin Deshmukh & team) if API returned empty
    if (receivingOfficers.length === 0) {
      const isEnglish = locale === "en";
      const defaultZones = [
        {
          zone: isEnglish ? "Prabhag Samiti 1" : "प्रभाग समिती १",
          name: isEnglish ? "Sachin Deshmukh" : "श्री. सचिन देशमुख",
          desig: isEnglish ? "Tax Superintendent" : "कर अधीक्षक",
          mobile: "9822011001",
          email: "zone1.tax@akola.gov.in",
          addr: isEnglish ? "Prabhag Samiti Office 1, Akola" : "प्रभाग समिती कार्यालय क्र. १, अकोला",
        },
        {
          zone: isEnglish ? "Prabhag Samiti 2" : "प्रभाग समिती २",
          name: isEnglish ? "Rahul Joshi" : "श्री. राहुल जोशी",
          desig: isEnglish ? "Tax Superintendent" : "कर अधीक्षक",
          mobile: "9822011002",
          email: "zone2.tax@akola.gov.in",
          addr: isEnglish ? "Prabhag Samiti Office 2, Akola" : "प्रभाग समिती कार्यालय क्र. २, अकोला",
        },
        {
          zone: isEnglish ? "Prabhag Samiti 3" : "प्रभाग समिती ३",
          name: isEnglish ? "Anita Patil" : "सौ. अनिता पाटील",
          desig: isEnglish ? "Tax Inspector" : "कर निरीक्षक",
          mobile: "9822011003",
          email: "zone3.tax@akola.gov.in",
          addr: isEnglish ? "Prabhag Samiti Office 3, Akola" : "प्रभाग समिती कार्यालय क्र. ३, अकोला",
        },
        {
          zone: isEnglish ? "Prabhag Samiti 4" : "प्रभाग समिती ४",
          name: isEnglish ? "Gajanan Pawar" : "श्री. गजानन पवार",
          desig: isEnglish ? "Tax Superintendent" : "कर अधीक्षक",
          mobile: "9822011004",
          email: "zone4.tax@akola.gov.in",
          addr: isEnglish ? "Prabhag Samiti Office 4, Akola" : "प्रभाग समिती कार्यालय क्र. ४, अकोला",
        },
      ];

      receivingOfficers = defaultZones.map((z, idx) => ({
        stageOrder: idx + 1,
        fullName: z.name,
        userName: z.zone,
        designation: z.desig,
        zoneName: z.zone,
        mobileNo: z.mobile,
        email: z.email,
        officeAddress: z.addr,
        officerRole: "DesignatedOfficer",
      }));
    }

    let receivingOfficer = "-";
    let receivingOfficerDetails: ServiceReceivingOfficer = {
      stageOrder: 1,
      fullName: null,
      userName: null,
      designation: null,
    };

    if (receivingOfficers.length > 0) {
      receivingOfficerDetails = receivingOfficers[0];
      receivingOfficer = receivingOfficerDetails.fullName || receivingOfficerDetails.userName || receivingOfficerDetails.designation || "-";
    }

    return { documents, receivingOfficer, receivingOfficerDetails, receivingOfficers };
  } catch (error) {
    console.error("Failed to fetch service details modal info:", error);
    return {
      documents: [],
      receivingOfficer: "-",
      receivingOfficerDetails: { fullName: null, userName: null, designation: null },
      receivingOfficers: [],
    };
  }
}

export async function citizenResubmitApplicationAction(
  applicationId: number,
  remark: string,
  serviceId: number,
  fieldValues: Array<{
    fieldDefinitionId: number;
    textValue?: string | null;
    numberValue?: number | null;
    dateValue?: string | null;
    booleanValue?: boolean | null;
    documentGuid?: string | null;
  }>
): Promise<{ success: boolean; message: string }> {
  if (!Number.isInteger(applicationId) || applicationId <= 0) {
    return { success: false, message: "अवैध अर्ज क्रमांक / Invalid Application ID" };
  }

  try {
    const result = await updateRtsApplication(applicationId, {
      isActive: true,
      updatedBy: 0,
      serviceId,
      // The application service retains the persisted workflow values; these
      // satisfy its request contract without exposing workflow control here.
      approvalFlowId: 0,
      currentApprovalFlowStageId: 0,
      currentStageOrder: 0,
      remark: remark?.trim() || "Application corrected and resubmitted by citizen",
      applicationStatus: "Reverted",
      fieldValues: fieldValues.map((field) => ({
        fieldDefinitionId: field.fieldDefinitionId,
        textValue: field.textValue ?? null,
        numberValue: field.numberValue ?? null,
        dateValue: field.dateValue ?? null,
        booleanValue: field.booleanValue ?? null,
        documentGuid: field.documentGuid ?? null,
        updatedBy: 0,
        isActive: true,
      })),
    });

    return {
      success: true,
      message: result.message || "आपला अर्ज दुरुस्त करून यशस्वीरित्या पुन्हा सादर करण्यात आला आहे!",
    };
  } catch (error) {
    console.error("citizenResubmitApplicationAction error:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "अर्ज पुन्हा सादर करताना त्रुटी आली.",
    };
  }
}

export async function getServiceFieldDefinitionsForResubmitAction(
  serviceId: number
): Promise<{ success: boolean; data?: any[]; error?: string }> {
  if (!serviceId || serviceId <= 0) {
    return { success: false, error: "Invalid Service ID" };
  }

  try {
    const { getAllRtsFieldDefinitions } = await import("@/lib/api/rts/rtsfielddefinition.service");
    const items = await getAllRtsFieldDefinitions({ ServiceId: serviceId });
    return { success: true, data: items };
  } catch (err) {
    console.error("getServiceFieldDefinitionsForResubmitAction error:", err);
    return { success: false, error: err instanceof Error ? err.message : "Failed to load field definitions" };
  }
}

export async function uploadCitizenDocumentAction(
  formData: FormData
): Promise<{ success: boolean; documentGuid?: string; fileName?: string; error?: string }> {
  try {
    const file = formData.get("file") as File | null;
    if (!file) {
      return { success: false, error: "कोणतीही फाईल आढळली नाही." };
    }
    const { uploadRtsDocument } = await import("@/lib/api/rts/rtsdocument.service");
    const result = await uploadRtsDocument({ file });
    if (result && result.documentGuid) {
      return { success: true, documentGuid: result.documentGuid, fileName: file.name };
    }
    return { success: false, error: "कागदपत्र अपलोड करण्यात अडचण आली." };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "कागदपत्र अपलोड अयशस्वी.",
    };
  }
}
