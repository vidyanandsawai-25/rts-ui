'use server';

import { getAllRtsDepartments } from '@/lib/api/rts/rtsdepartment.service';
import { getAllRtsServices } from '@/lib/api/rts/rtsservices.service';
import {
  getBanks,
  getPaymentModes,
  getPaymentStatusOptions,
  getPendingClearancePayments,
  type PendingClearanceItem,
  type PendingClearanceQuery,
} from '@/lib/api/rts/rtspayment.service';
import { getApprovalApplicationsPaged } from '@/lib/api/rts/rts-application-approval.service';
import {
  getRtsApplicationDashboardData,
  type RtsApplicationDashboardRequestInput,
} from '@/lib/api/rts/rtsapplicationdashboard.service';
import type { RtsApprovalApplicationListItem } from '@/types/rts/application-approval.types';
import type { RtsApplicationDashboardApplicationItem } from '@/types/rts/rtsapplicationdashboard.types';
import {
  getRtsApplicationsDashboardAction,
  type AdminApplicationGridRow,
  type RtsApplicationsDashboardFilters,
} from '@/app/[locale]/rts/dashboard/rts-applications/actions';
import {
  computeOverdueDays,
  computeRemainingDays,
  resolveSlaTimelineState,
} from '@/lib/utils/rts/application-grid';
import type { DepartmentSummaryReportItem } from '@/lib/utils/rts/report-engine/rtsDomainReports';
import { getAppealDashboardGrid } from '@/lib/api/rts/rtsappeal.service';
import type { RTSAppealDashboardDetailsDto, RTSAppealQueryParameters } from '@/types/rts/appeal.types';

export type RtsReportDomain =
  | 'COLLECTIONS'
  | 'APPLICATIONS'
  | 'SLA_COMPLIANCE'
  | 'APPEALS'
  | 'SETTLEMENT'
  | 'DEPARTMENT_SUMMARY';

export interface RtsReportsQuery {
  domain: RtsReportDomain;
  departmentId?: number;
  serviceId?: number;
  status?: string;
  mode?: string;
  bankId?: string;
  sla?: string;
  search?: string;
  datePreset?: string;
  fromDate?: string;
  toDate?: string;
  pageNumber: number;
  pageSize: number;
}

export interface RtsReportsPageData {
  lookups: RtsReportsFilterOptions;
  applicationRows: AdminApplicationGridRow[];
  collectionItems: PendingClearanceItem[];
  summaryItems: DepartmentSummaryReportItem[];
  appealItems: RTSAppealDashboardDetailsDto[];
  totalCount: number;
  totalPages: number;
  totalAmount: number;
}

type SlaReportCondition = 'OVERDUE' | 'DUE_TODAY' | 'WITHIN_SLA';

/**
 * These departments are owned by the legacy OneSolution application dashboard,
 * not the RTS approval-list API. They must never be combined page-by-page with
 * approval data: the two APIs paginate and sort independently.
 */
const EXTERNAL_APPLICATION_DEPARTMENTS = new Set([
  'property tax',
  'water connection',
  'trade license',
]);

function isExternalApplicationDepartment(departmentName: string | undefined): boolean {
  return EXTERNAL_APPLICATION_DEPARTMENTS.has(departmentName?.trim().toLocaleLowerCase() ?? '');
}

function toExternalDashboardDate(
  value: string | undefined,
  boundary: 'start' | 'end'
): string | null {
  const date = value?.trim();
  if (!date) return null;
  return date.includes('T')
    ? date
    : `${date}T${boundary === 'start' ? '00:00:00' : '23:59:59.999'}`;
}

function parseSlaDays(sla: string | number | undefined | null): number {
  if (typeof sla === 'number') return Number.isFinite(sla) ? Math.max(0, sla) : 0;
  if (!sla) return 0;
  const parsed = parseInt(String(sla), 10);
  return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
}

function matchesSlaReportCondition(
  row: AdminApplicationGridRow,
  condition: SlaReportCondition | undefined
): boolean {
  const slaState = resolveSlaTimelineState(row);
  if (condition === 'OVERDUE') return slaState.kind === 'overdue';
  if (condition === 'DUE_TODAY') return slaState.kind === 'dueToday';
  if (condition === 'WITHIN_SLA') return slaState.kind === 'left';
  return true;
}

function paginateReportRows(
  rows: AdminApplicationGridRow[],
  pageNumber: number,
  pageSize: number
): { rows: AdminApplicationGridRow[]; totalCount: number; totalPages: number } {
  const totalCount = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const normalizedPageNumber = Math.min(Math.max(1, pageNumber), totalPages);
  const startIndex = (normalizedPageNumber - 1) * pageSize;
  return {
    rows: rows.slice(startIndex, startIndex + pageSize),
    totalCount,
    totalPages,
  };
}

export interface RtsReportsFilterOptions {
  departments: Array<{ id: number; departmentName: string; departmentNameLocal?: string | null }>;
  services: Array<{ id: number; serviceName: string; serviceNameLocal?: string | null; departmentId?: number }>;
  banks: Array<{ id: number; bankName: string; ifscCode?: string }>;
  paymentModes: Array<{ id: number; modeCode: string; modeNameEn: string; modeNameMr: string; iconName?: string }>;
  paymentStatuses: Array<{
    id: number;
    statusCode: string;
    statusNameEn: string;
    statusNameMr?: string | null;
    badgeColor?: string | null;
  }>;
}

/**
 * 1. Load initial lookups for filter bars
 */
export async function getRtsReportsLookupsAction(): Promise<RtsReportsFilterOptions> {
  const [departments, services, banks, modes, paymentStatuses] = await Promise.all([
    getAllRtsDepartments({ IsActive: true }).catch((err) => {
      console.error('Error fetching departments for reports:', err);
      return [];
    }),
    getAllRtsServices({ IsActive: true }).catch((err) => {
      console.error('Error fetching services for reports:', err);
      return [];
    }),
    getBanks().catch((err) => {
      console.error('Error fetching banks for reports:', err);
      return [];
    }),
    getPaymentModes().catch((err) => {
      console.error('Error fetching payment modes for reports:', err);
      return [];
    }),
    getPaymentStatusOptions().catch((err) => {
      console.error('Error fetching payment statuses for reports:', err);
      return [];
    }),
  ]);

  return {
    departments: (departments || []).filter((department) => department.isActive).map((d) => ({
      id: d.id,
      departmentName: d.departmentName,
      departmentNameLocal: d.departmentNameLocal,
    })),
    services: (services || []).filter((service) => service.isActive).map((s) => ({
      id: s.id,
      serviceName: s.serviceName,
      serviceNameLocal: s.serviceNameLocal,
      departmentId: s.departmentId,
    })),
    banks: (banks || []).map((b) => ({
      id: b.id,
      bankName: b.bankName,
      ifscCode: b.ifscCode,
    })),
    paymentModes: (modes || []).map((m) => ({
      id: m.id,
      modeCode: m.modeCode,
      modeNameEn: m.modeNameEn,
      modeNameMr: m.modeNameMr,
      iconName: m.iconName,
    })),
    paymentStatuses: (paymentStatuses || [])
      .filter((status) => status.isActive)
      .map((status) => ({
        id: status.id,
        statusCode: status.statusCode,
        statusNameEn: status.statusNameEn,
        statusNameMr: status.statusNameMr,
        badgeColor: status.badgeColor,
      })),
  };
}

/**
 * Loads the report page snapshot on the server. The page passes a normalized
 * URL query so a refresh, shared URL, or browser history navigation restores
 * the same report view without requiring a client-side bootstrap request.
 */
export async function getRtsReportsPageDataAction(
  query: RtsReportsQuery
): Promise<RtsReportsPageData> {
  const lookups = await getRtsReportsLookupsAction();
  const departmentId = query.departmentId;
  const serviceId = query.serviceId;
  const status = query.status === 'CLEARED' ? 'SUCCESS' : query.status;
  const fromDate = query.fromDate;
  const toDate = query.toDate;
  const pageNumber = query.pageNumber;
  const pageSize = query.pageSize;

  if (query.domain === 'COLLECTIONS' || query.domain === 'SETTLEMENT') {
    const result = await getRtsCollectionsReportDataAction({
      pageNumber,
      pageSize,
      departmentId,
      serviceId,
      paymentMode: query.mode,
      statusCode: status,
      fromDate,
      toDate,
      searchText: query.search,
    });

    return {
      lookups,
      applicationRows: [],
      collectionItems: result.items,
      summaryItems: [],
      appealItems: [],
      totalCount: result.totalCount,
      totalPages: result.totalPages,
      totalAmount: result.totalAmount,
    };
  }

  if (query.domain === 'APPLICATIONS' || query.domain === 'SLA_COMPLIANCE') {
    const departmentName = lookups.departments.find((department) => department.id === departmentId)?.departmentName;
    const result = await getRtsApplicationsReportDataAction(
      {
        departmentId,
        departmentName,
        serviceId,
        status,
        fromDate,
        toDate,
        search: query.search,
      },
      pageNumber,
      pageSize,
      query.domain === 'SLA_COMPLIANCE'
        ? (query.sla === 'OVERDUE' || query.sla === 'DUE_TODAY' || query.sla === 'WITHIN_SLA'
            ? query.sla
            : undefined)
        : undefined
    );

    return {
      lookups,
      applicationRows: result.rows,
      collectionItems: [],
      summaryItems: [],
      appealItems: [],
      totalCount: result.totalCount,
      totalPages: result.totalPages,
      totalAmount: 0,
    };
  }

  if (query.domain === 'DEPARTMENT_SUMMARY') {
    const summaryItems = await getRtsDepartmentSummaryReportDataAction(departmentId, fromDate, toDate);
    return {
      lookups,
      applicationRows: [],
      collectionItems: [],
      summaryItems,
      appealItems: [],
      totalCount: summaryItems.length,
      totalPages: 1,
      totalAmount: summaryItems.reduce((sum, item) => sum + (item.totalCollectionAmount || 0), 0),
    };
  }

  const appeals = await getRtsAppealsReportDataAction({
    pageNumber,
    pageSize,
    searchTerm: query.search,
    appealStatus: status,
  });
  return {
    lookups,
    applicationRows: [],
    collectionItems: [],
    summaryItems: [],
    appealItems: appeals.items,
    totalCount: appeals.totalCount,
    totalPages: appeals.totalPages,
    totalAmount: 0,
  };
}

function mapApprovalAppToGridRow(app: RtsApprovalApplicationListItem): AdminApplicationGridRow {
  const slaDays = parseSlaDays(app.sla);
  const isActionable =
    (app.applicationStatus || '').toLowerCase() === 'pending' ||
    (app.applicationStatus || '').toLowerCase() === 'submitted';

  const remainingDays =
    app.remainingDays != null
      ? app.remainingDays
      : isActionable
        ? computeRemainingDays(app.createdDate, slaDays)
        : null;

  const dueDays = app.dueDays ?? null;

  const overdueDays =
    app.overdueDays != null
      ? app.overdueDays
      : isActionable
        ? computeOverdueDays(app.createdDate, slaDays)
        : null;

  const remarks = app.remark || '—';
  const currentStageName = app.applicationStatus
    ? app.applicationStatus.charAt(0).toUpperCase() + app.applicationStatus.slice(1)
    : 'Pending';
  const officerFullName = [app.officerFirstName, app.officerLastName]
    .map((name) => name?.trim())
    .filter((name): name is string => Boolean(name))
    .join(' ');
  const assignedToStr = app.userName?.trim() || '—';
  const assignedToName = officerFullName || assignedToStr;

  return {
    source: 'approval',
    applicationId: app.id,
    applicationNo: app.applicationNo,
    propertyNo: app.propertyNo?.trim() || null,
    upicId: app.upicId?.trim() || null,
    applicationDate: app.createdDate,
    applicantName: app.applicantName?.trim() || '—',
    serviceName: app.serviceName || 'Unknown Service',
    serviceNameLocal: app.serviceNameLocal?.trim() || null,
    departmentName: app.departmentName || 'Unknown Department',
    departmentNameLocal: app.departmentNameLocal?.trim() || null,
    currentStatus: app.applicationStatus,
    currentStageName,
    remarks,
    expectedSlaDays: slaDays,
    remainingDays,
    dueDays,
    overdueDays,
    lastUpdatedDate: app.updatedDate || app.createdDate,
    assignedTo: assignedToStr,
    assignedToName,
    assignedToRole: '',
    assignedUserId: app.userId ?? null,
  };
}

/** Maps the legacy application-dashboard contract into the report grid shape. */
function mapExternalApplicationDashboardRow(
  application: RtsApplicationDashboardApplicationItem
): AdminApplicationGridRow {
  const slaDays = parseSlaDays(application.sla);
  const status = application.applicationStatus?.trim() || 'Pending';
  const isActionable = status.toLowerCase() === 'pending' || status.toLowerCase() === 'submitted';
  const assignedToName = application.userName?.trim() || '—';

  return {
    source: 'applicationDashboard',
    applicationId: application.id > 0 ? application.id : 0,
    applicationNo: application.applicationNo,
    propertyNo: application.propertyNo?.trim() || null,
    upicId: application.upicId?.trim() || null,
    applicationDate: application.createdDate,
    applicantName: application.applicantName?.trim() || '—',
    serviceName: application.serviceName || 'Unknown Service',
    serviceNameLocal: application.serviceNameLocal?.trim() || null,
    departmentName: application.departmentName || 'Unknown Department',
    departmentNameLocal: application.departmentNameLocal?.trim() || null,
    currentStatus: status,
    currentStageName: status.charAt(0).toUpperCase() + status.slice(1),
    remarks: application.remark?.trim() || '—',
    expectedSlaDays: slaDays,
    remainingDays:
      application.remainingDays != null
        ? application.remainingDays
        : isActionable
          ? computeRemainingDays(application.createdDate, slaDays)
          : null,
    dueDays: application.dueDays ?? null,
    overdueDays:
      application.overdueDays != null
        ? application.overdueDays
        : isActionable
          ? computeOverdueDays(application.createdDate, slaDays)
          : null,
    lastUpdatedDate: application.updatedDate || application.createdDate,
    assignedTo: assignedToName,
    assignedToName,
    assignedToRole: '',
    assignedUserId: application.userId ?? null,
  };
}

/**
 * Builds one complete, source-specific external result before applying the
 * report page. The legacy endpoint currently returns its own small pages, so
 * using one of those pages directly in a 25-row RTS report would make totals
 * and navigation incorrect.
 */
async function getExternalApplicationsReportDataAction(
  filters: Partial<RtsApplicationsDashboardFilters>,
  pageNumber: number,
  pageSize: number,
  slaCondition?: SlaReportCondition
): Promise<{ rows: AdminApplicationGridRow[]; totalCount: number; totalPages: number }> {
  const payload: RtsApplicationDashboardRequestInput = {
    ApplicationNo: filters.applicationNo ?? filters.search ?? null,
    ApplicationStatus: filters.status ?? null,
    DepartmentName: filters.departmentName ?? null,
    ServiceId: filters.serviceId ?? null,
    FromDate: toExternalDashboardDate(filters.fromDate, 'start'),
    ToDate: toExternalDashboardDate(filters.toDate, 'end'),
    PageNumber: 1,
    // The legacy API may cap this to 10. Its response pageSize is honoured
    // below when loading the remaining source pages.
    PageSize: Math.max(pageSize, 100),
  };
  const firstResponse = await getRtsApplicationDashboardData(payload);
  if (!firstResponse.status) {
    return { rows: [], totalCount: 0, totalPages: 1 };
  }

  const firstItems = firstResponse.data.applicationDahboardData ?? [];
  const sourceTotalCount = firstResponse.data.totalRecords ?? firstItems.length;
  const fullResponse =
    sourceTotalCount > firstItems.length
      ? await getRtsApplicationDashboardData({
          ...payload,
          PageNumber: 1,
          // This endpoint supports an export-sized page, unlike the approval
          // API which is capped at 100 records per request.
          PageSize: sourceTotalCount,
        })
      : firstResponse;
  const fullItems = fullResponse.status ? (fullResponse.data.applicationDahboardData ?? []) : firstItems;
  const sourcePageSize = Math.max(
    1,
    fullResponse.data.pageSize ?? (fullItems.length > 0 ? fullItems.length : pageSize)
  );
  const sourceTotalPages = Math.max(1, Math.ceil(sourceTotalCount / sourcePageSize));
  const additionalResponses = await Promise.all(
    Array.from({ length: Math.max(0, sourceTotalPages - 1) }, (_, index) =>
      getRtsApplicationDashboardData({ ...payload, PageNumber: index + 2, PageSize: sourcePageSize })
    )
  );
  const sourceItems = [
    ...fullItems,
    ...additionalResponses.flatMap((response) =>
      response.status ? (response.data.applicationDahboardData ?? []) : []
    ),
  ];
  const search = filters.search?.trim().toLocaleLowerCase();
  const normalizedStatus = filters.status?.trim().toLocaleLowerCase();
  const status = normalizedStatus === 'all' ? undefined : normalizedStatus;
  const departmentName = filters.departmentName?.trim().toLocaleLowerCase();
  const fromDate = filters.fromDate ? new Date(`${filters.fromDate}T00:00:00`) : null;
  const toDate = filters.toDate ? new Date(`${filters.toDate}T23:59:59.999`) : null;
  const filteredItems = sourceItems.filter((item) => {
    if (filters.serviceId != null && item.serviceId !== filters.serviceId) return false;
    if (departmentName && item.departmentName?.trim().toLocaleLowerCase() !== departmentName) return false;
    if (status && item.applicationStatus?.trim().toLocaleLowerCase() !== status) return false;
    if (search) {
      const searchable = `${item.applicationNo} ${item.applicantName ?? ''} ${item.serviceName} ${item.departmentName}`
        .toLocaleLowerCase();
      if (!searchable.includes(search)) return false;
    }
    const applicationDate = item.createdDate ? new Date(item.createdDate) : null;
    if (fromDate && (!applicationDate || applicationDate < fromDate)) return false;
    if (toDate && (!applicationDate || applicationDate > toDate)) return false;
    return true;
  });
  return paginateReportRows(
    filteredItems
      .map(mapExternalApplicationDashboardRow)
      .filter((row) => matchesSlaReportCondition(row, slaCondition)),
    pageNumber,
    pageSize
  );
}

async function getAllApprovalApplicationsForReport(
  params: Parameters<typeof getApprovalApplicationsPaged>[0]
): Promise<RtsApprovalApplicationListItem[]> {
  const firstPage = await getApprovalApplicationsPaged({ ...params, pageNumber: 1, pageSize: 100 });
  const sourcePageSize = Math.max(1, firstPage.pageSize || firstPage.applications.length || 100);
  const totalPages = Math.max(1, Math.ceil(firstPage.totalCount / sourcePageSize));
  const additionalPages = await Promise.all(
    Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
      getApprovalApplicationsPaged({ ...params, pageNumber: index + 2, pageSize: sourcePageSize })
    )
  );
  return [firstPage, ...additionalPages].flatMap((page) => page.applications);
}

/**
 * 2. Fetch Applications Report Data (Flexible Page Size)
 */
export async function getRtsApplicationsReportDataAction(
  filters: Partial<RtsApplicationsDashboardFilters> = {},
  pageNumber = 1,
  pageSize = 25,
  slaCondition?: SlaReportCondition
): Promise<{
  rows: AdminApplicationGridRow[];
  totalCount: number;
  totalPages: number;
}> {
  const isExternalDepartment = isExternalApplicationDepartment(filters.departmentName);

  // Property Tax, Water Connection and Trade License records belong to the
  // legacy source. Query it alone so a department selection can never display
  // rows from a different source. "All Departments" deliberately stays on the
  // authoritative RTS approval API until a backend aggregation endpoint exists.
  if (isExternalDepartment) {
    return getExternalApplicationsReportDataAction(filters, pageNumber, pageSize, slaCondition);
  }

  try {
    const requestParams = {
      pageNumber,
      pageSize,
      departmentId: filters.departmentId,
      serviceId: filters.serviceId,
      search: filters.search,
      applicationNo: filters.applicationNo,
      status: filters.status,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
    };
    const pagedResult = slaCondition
      ? undefined
      : await getApprovalApplicationsPaged(requestParams);

    if (pagedResult && Array.isArray(pagedResult.applications) && pagedResult.applications.length > 0) {
      const rows = pagedResult.applications.map(mapApprovalAppToGridRow);
      const totalCount = pagedResult.totalCount ?? rows.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

      return {
        rows,
        totalCount,
        totalPages,
      };
    }

    if (slaCondition) {
      const allApplications = await getAllApprovalApplicationsForReport(requestParams);
      return paginateReportRows(
        allApplications.map(mapApprovalAppToGridRow).filter((row) => matchesSlaReportCondition(row, slaCondition)),
        pageNumber,
        pageSize
      );
    }
  } catch (err) {
    console.warn('getApprovalApplicationsPaged failed for reports:', err);
  }

  // Do not fall back to the dashboard's two-source merger here. It combines
  // independently paginated APIs, which makes report filters and totals lie.
  return {
    rows: [],
    totalCount: 0,
    totalPages: 1,
  };
}

/**
 * 3. Fetch Full Applications Data for Export (up to 10,000)
 */
export async function getAllApplicationsForExportAction(
  filters: Partial<RtsApplicationsDashboardFilters> = {},
  slaCondition?: SlaReportCondition
): Promise<AdminApplicationGridRow[]> {
  if (isExternalApplicationDepartment(filters.departmentName)) {
    const result = await getExternalApplicationsReportDataAction(
      filters,
      1,
      10_000,
      slaCondition
    );
    return result.rows;
  }

  try {
    const allApplications = await getAllApprovalApplicationsForReport({
      departmentId: filters.departmentId,
      serviceId: filters.serviceId,
      search: filters.search,
      applicationNo: filters.applicationNo,
      status: filters.status,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
    });
    return allApplications
      .map(mapApprovalAppToGridRow)
      .filter((row) => matchesSlaReportCondition(row, slaCondition));
  } catch (err) {
    console.warn('getAllApplicationsForExportAction approval export error:', err);
  }

  return [];
}

/**
 * 4. Fetch Collections & Settlement Report Data
 */
export async function getRtsCollectionsReportDataAction(
  query: PendingClearanceQuery
): Promise<{
  items: PendingClearanceItem[];
  totalCount: number;
  totalPages: number;
  totalAmount: number;
}> {
  try {
    const res = await getPendingClearancePayments(query);
    const items = res.items || [];
    const totalAmount = res.totalAmount ?? items.reduce((sum, item) => sum + (Number(item.totalAmount) || 0), 0);

    return {
      items,
      totalCount: res.totalCount || items.length,
      totalPages: res.totalPages || Math.max(1, Math.ceil((res.totalCount || items.length) / (query.pageSize || 25))),
      totalAmount,
    };
  } catch (err) {
    console.error('Error fetching clearance payments:', err);
    return {
      items: [],
      totalCount: 0,
      totalPages: 1,
      totalAmount: 0,
    };
  }
}

/**
 * 5. Fetch Full Collections / Settlement Data for Export (up to 10,000)
 */
export async function getAllCollectionsForExportAction(
  query: Omit<PendingClearanceQuery, 'pageNumber' | 'pageSize'>
): Promise<PendingClearanceItem[]> {
  try {
    const res = await getPendingClearancePayments({
      ...query,
      pageNumber: 1,
      pageSize: 10000,
    });
    return res.items || [];
  } catch (err) {
    console.error('Error fetching all collections for export:', err);
    return [];
  }
}

/**
 * 6. Generate Department & Service MIS Summary Report Data
 */
export async function getRtsDepartmentSummaryReportDataAction(
  departmentId?: number,
  fromDate?: string,
  toDate?: string
): Promise<DepartmentSummaryReportItem[]> {
  try {
    const [appsResult, clearanceResult] = await Promise.all([
      getApprovalApplicationsPaged({
        pageNumber: 1,
        pageSize: 5000,
        departmentId,
        fromDate,
        toDate,
      }).catch(() => null),
      getPendingClearancePayments({
        fromDate,
        toDate,
        pageNumber: 1,
        pageSize: 10000,
      }).catch(() => null),
    ]);

    const apps: AdminApplicationGridRow[] =
      appsResult?.applications && appsResult.applications.length > 0
        ? appsResult.applications.map(mapApprovalAppToGridRow)
        : (await getRtsApplicationsDashboardAction({ departmentId, fromDate, toDate, pageNumber: 1 })).rows || [];

    const payments = clearanceResult?.items || [];

    const groupMap = new Map<string, DepartmentSummaryReportItem>();

    apps.forEach((app) => {
      const deptName = app.departmentName || 'General Administration';
      const svcName = app.serviceName || 'Standard Service';
      const key = `${deptName}___${svcName}`;

      if (!groupMap.has(key)) {
        groupMap.set(key, {
          departmentName: deptName,
          departmentNameLocal: app.departmentNameLocal || undefined,
          serviceName: svcName,
          serviceNameLocal: app.serviceNameLocal || undefined,
          totalApplications: 0,
          approvedCount: 0,
          approvedPercentage: 0,
          pendingCount: 0,
          rejectedCount: 0,
          overdueCount: 0,
          slaAdherencePercentage: 100,
          totalCollectionAmount: 0,
        });
      }

      const item = groupMap.get(key)!;
      item.totalApplications += 1;

      const status = (app.currentStatus || '').toLowerCase();
      if (status.includes('approved') || status.includes('completed')) {
        item.approvedCount += 1;
      } else if (status.includes('reject')) {
        item.rejectedCount += 1;
      } else {
        item.pendingCount += 1;
      }

      if (app.overdueDays && app.overdueDays > 0) {
        item.overdueCount += 1;
      }
    });

    payments.forEach((pay) => {
      const deptName = pay.departmentName || 'General Administration';
      const svcName = pay.serviceName || 'Standard Service';
      const key = `${deptName}___${svcName}`;

      if (groupMap.has(key)) {
        const item = groupMap.get(key)!;
        item.totalCollectionAmount = (item.totalCollectionAmount || 0) + (Number(pay.totalAmount) || 0);
      }
    });

    const summaryItems: DepartmentSummaryReportItem[] = [];
    let idx = 1;
    groupMap.forEach((item) => {
      item.srNo = idx++;
      if (item.totalApplications > 0) {
        item.approvedPercentage = Math.round((item.approvedCount / item.totalApplications) * 100);
        const adherentCount = Math.max(0, item.totalApplications - item.overdueCount);
        item.slaAdherencePercentage = Math.round((adherentCount / item.totalApplications) * 100);
      }
      summaryItems.push(item);
    });

    return summaryItems.sort((a, b) => b.totalApplications - a.totalApplications);
  } catch (err) {
    console.error('Error generating RTS Department Summary Report data:', err);
    return [];
  }
}

/**
 * 7. Fetch Appeals Report Data for Grid
 */
export async function getRtsAppealsReportDataAction(
  params: RTSAppealQueryParameters = {}
): Promise<{
  items: RTSAppealDashboardDetailsDto[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}> {
  try {
    const res = await getAppealDashboardGrid(params);
    const totalCount = res.totalCount || 0;
    const pageSize = params.pageSize || 25;
    return {
      items: res.items || [],
      totalCount,
      pageNumber: params.pageNumber || 1,
      pageSize,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    };
  } catch (err) {
    console.error('Error fetching appeals report data:', err);
    return {
      items: [],
      totalCount: 0,
      pageNumber: 1,
      pageSize: 25,
      totalPages: 1,
    };
  }
}

/**
 * 8. Fetch Full Appeals Data for Export (up to 10,000)
 */
export async function getAllAppealsForExportAction(
  params: RTSAppealQueryParameters = {}
): Promise<RTSAppealDashboardDetailsDto[]> {
  try {
    const res = await getAppealDashboardGrid({
      ...params,
      pageNumber: 1,
      pageSize: 10000,
    });
    return res.items || [];
  } catch (err) {
    console.error('Error fetching all appeals for export:', err);
    return [];
  }
}
