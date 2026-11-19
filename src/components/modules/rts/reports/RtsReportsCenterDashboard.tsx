'use client';

import { useState, useEffect, useMemo, useCallback, useRef, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  FileText,
  RefreshCw,
  Search,
  Building2,
  IndianRupee,
  Layers,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  ArrowUpDown,
  CreditCard,
  ExternalLink,
  Scale,
  CalendarDays,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, DatePicker, MasterTable, MultiSelect, Select, Tab, TabList, Tabs, type Column } from '@/components/common';
import { FirstPageButton, LastPageButton, NextPageButton, PageNumberButton, PrevPageButton } from '@/components/common/ActionButtons';
import RtsExportDropdown from '@/components/modules/rts/reports/RtsExportDropdown';
import {
  exportRtsApplications,
  exportRtsPaymentSettlement,
  exportRtsCollections,
  exportRtsSlaCompliance,
  exportRtsDepartmentSummary,
  exportRtsAppeals,
  type ReportExportFormat,
  type DepartmentSummaryReportItem,
} from '@/lib/utils/rts/report-engine/rtsDomainReports';
import {
  getAllApplicationsForExportAction,
  getAllCollectionsForExportAction,
  getAllAppealsForExportAction,
  type RtsReportsPageData,
  type RtsReportsQuery,
  type RtsReportsFilterOptions,
} from '@/app/[locale]/rts/dashboard/rts-reports/actions';
import type { AdminApplicationGridRow } from '@/app/[locale]/rts/dashboard/rts-applications/actions';
import type { PendingClearanceItem } from '@/lib/api/rts/rtspayment.service';
import type { RTSAppealDashboardDetailsDto } from '@/types/rts/appeal.types';
import { resolveSlaTimelineState } from '@/lib/utils/rts/application-grid';
import { getRtsApplicationStatusBadgeProps } from '@/lib/utils/rts/application-status-badge';

export type ReportDomain = RtsReportsQuery['domain'];

interface ColumnDef {
  key: string;
  label: string;
  defaultVisible: boolean;
  align?: 'left' | 'center' | 'right';
  isNumeric?: boolean;
}

type DepartmentSummaryTableRow = DepartmentSummaryReportItem & Record<string, unknown>;
type ReportTableRow = Record<string, unknown>;
type PageToken = number | 'dots';

function buildPagination(current: number, total: number): PageToken[] {
  const pages: PageToken[] = [];
  const window = 3;
  const start = Math.max(1, current - Math.floor(window / 2));
  const end = Math.min(total, start + window - 1);

  if (start > 1) pages.push(1);
  if (start > 2) pages.push('dots');

  for (let page = start; page <= end; page += 1) pages.push(page);

  if (end < total - 1) pages.push('dots');
  if (end < total) pages.push(total);

  return pages;
}

function ReportDateFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const selected = value ? new Date(`${value}T00:00:00`) : undefined;

  return (
    <div className="relative">
      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</label>
      <div className="mt-1 flex items-center gap-1">
        <Button
          variant="secondary"
          size="sm"
          icon={CalendarDays}
          className="w-full justify-between !text-xs"
          iconPosition="right"
          onClick={() => setIsOpen((current) => !current)}
          aria-expanded={isOpen}
        >
          {value || 'YYYY-MM-DD'}
        </Button>
        {value && (
          <Button
            variant="ghost"
            size="xs"
            className="!px-2"
            onClick={() => onChange('')}
            aria-label={`Clear ${label}`}
          >
            ×
          </Button>
        )}
      </div>
      {isOpen && (
        <div className="absolute left-0 z-50 mt-2">
          <DatePicker
            selected={selected}
            onChange={(date) => {
              const month = String(date.getMonth() + 1).padStart(2, '0');
              const day = String(date.getDate()).padStart(2, '0');
              onChange(`${date.getFullYear()}-${month}-${day}`);
              setIsOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

export default function RtsReportsCenterDashboard({
  locale = 'mr',
  initialQuery,
  initialData,
}: {
  locale?: string;
  initialQuery: RtsReportsQuery;
  initialData: RtsReportsPageData;
}) {
  const [isNavigating, startTransition] = useTransition();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations('rts.reportsCenter');
  const isMr = locale === 'mr';
  const numLocale = isMr ? 'mr-IN' : 'en-IN';

  // 1. Report Domain Selection
  const [activeDomain, setActiveDomain] = useState<ReportDomain>(initialQuery.domain);

  // 2. Filter Bar State
  const [showFilters, setShowFilters] = useState<boolean>(true);
  const [selectedDeptId, setSelectedDeptId] = useState<string>(String(initialQuery.departmentId ?? 'ALL'));
  const [selectedServiceId, setSelectedServiceId] = useState<string>(String(initialQuery.serviceId ?? 'ALL'));
  const [selectedStatus, setSelectedStatus] = useState<string>(initialQuery.status ?? 'ALL');
  const [selectedMode, setSelectedMode] = useState<string>(initialQuery.mode ?? 'ALL');
  const [selectedBankId, setSelectedBankId] = useState<string>(initialQuery.bankId ?? 'ALL');
  const [selectedSla, setSelectedSla] = useState<string>(initialQuery.sla ?? 'ALL');
  const [searchText, setSearchText] = useState<string>(initialQuery.search ?? '');
  const [datePreset, setDatePreset] = useState<string>(initialQuery.datePreset ?? 'ALL');
  const [fromDate, setFromDate] = useState<string>(initialQuery.fromDate ?? '');
  const [toDate, setToDate] = useState<string>(initialQuery.toDate ?? '');

  // 3. Grid Data States
  const [applicationRows, setApplicationRows] = useState<AdminApplicationGridRow[]>(initialData.applicationRows);
  const [collectionItems, setCollectionItems] = useState<PendingClearanceItem[]>(initialData.collectionItems);
  const [summaryItems, setSummaryItems] = useState<DepartmentSummaryReportItem[]>(initialData.summaryItems);
  const [appealItems, setAppealItems] = useState<RTSAppealDashboardDetailsDto[]>(initialData.appealItems);
  const [totalCount, setTotalCount] = useState<number>(initialData.totalCount);
  const [totalAmount, setTotalAmount] = useState<number>(initialData.totalAmount);
  const [pageNumber, setPageNumber] = useState<number>(initialQuery.pageNumber);
  const [pageSize, setPageSize] = useState<number>(initialQuery.pageSize);
  const [totalPages, setTotalPages] = useState<number>(initialData.totalPages);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const routeQueryRef = useRef<RtsReportsQuery>(initialQuery);

  // 4. Sorting State
  const [sortKey, setSortKey] = useState<string>('');
  const [, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // 5. Lookups
  const [lookups, setLookups] = useState<RtsReportsFilterOptions>(initialData.lookups);

  useEffect(() => {
    routeQueryRef.current = initialQuery;
    setActiveDomain(initialQuery.domain);
    setSelectedDeptId(String(initialQuery.departmentId ?? 'ALL'));
    setSelectedServiceId(String(initialQuery.serviceId ?? 'ALL'));
    setSelectedStatus(initialQuery.status ?? 'ALL');
    setSelectedMode(initialQuery.mode ?? 'ALL');
    setSelectedBankId(initialQuery.bankId ?? 'ALL');
    setSelectedSla(initialQuery.sla ?? 'ALL');
    setSearchText(initialQuery.search ?? '');
    setDatePreset(initialQuery.datePreset ?? 'ALL');
    setFromDate(initialQuery.fromDate ?? '');
    setToDate(initialQuery.toDate ?? '');
    setPageNumber(initialQuery.pageNumber);
    setPageSize(initialQuery.pageSize);
    setLookups(initialData.lookups);
    setApplicationRows(initialData.applicationRows);
    setCollectionItems(initialData.collectionItems);
    setSummaryItems(initialData.summaryItems);
    setAppealItems(initialData.appealItems);
    setTotalCount(initialData.totalCount);
    setTotalPages(initialData.totalPages);
    setTotalAmount(initialData.totalAmount);
  }, [initialData, initialQuery]);

  const replaceReportQuery = useCallback((changes: Partial<RtsReportsQuery>) => {
    const nextQuery: RtsReportsQuery = { ...routeQueryRef.current, ...changes };
    routeQueryRef.current = nextQuery;
    const params = new URLSearchParams();
    params.set('tab', nextQuery.domain);
    if (nextQuery.departmentId) params.set('departmentId', String(nextQuery.departmentId));
    if (nextQuery.serviceId) params.set('serviceId', String(nextQuery.serviceId));
    if (nextQuery.status) params.set('status', nextQuery.status);
    if (nextQuery.mode) params.set('mode', nextQuery.mode);
    if (nextQuery.bankId) params.set('bankId', nextQuery.bankId);
    if (nextQuery.sla) params.set('sla', nextQuery.sla);
    if (nextQuery.search) params.set('search', nextQuery.search);
    if (nextQuery.datePreset && nextQuery.datePreset !== 'ALL') params.set('datePreset', nextQuery.datePreset);
    if (nextQuery.fromDate) params.set('fromDate', nextQuery.fromDate);
    if (nextQuery.toDate) params.set('toDate', nextQuery.toDate);
    if (nextQuery.pageNumber > 1) params.set('pageNumber', String(nextQuery.pageNumber));
    if (nextQuery.pageSize !== 25) params.set('pageSize', String(nextQuery.pageSize));
    startTransition(() => router.replace(`${pathname}?${params.toString()}`));
  }, [pathname, router, startTransition]);

  // Filtered Services according to selected department
  const filteredServices = useMemo(() => {
    if (selectedDeptId === 'ALL') return lookups.services;
    const deptIdNum = Number(selectedDeptId);
    return lookups.services.filter((s) => s.departmentId === deptIdNum);
  }, [lookups.services, selectedDeptId]);

  // 6. Column Definitions per Domain (100% localized via next-intl)
  const domainColumnsMap = useMemo<Record<ReportDomain, ColumnDef[]>>(() => {
    return {
      COLLECTIONS: [
        { key: 'srNo', label: t('columns.srNo'), defaultVisible: true, align: 'center' },
        { key: 'receiptNo', label: t('columns.receiptNo'), defaultVisible: true, align: 'center' },
        { key: 'createdDate', label: t('columns.receiptDate'), defaultVisible: true, align: 'center' },
        { key: 'applicationNo', label: t('columns.applicationNo'), defaultVisible: true, align: 'left' },
        { key: 'citizenName', label: t('columns.citizenName'), defaultVisible: true, align: 'left' },
        { key: 'departmentName', label: t('columns.departmentName'), defaultVisible: true, align: 'left' },
        { key: 'serviceName', label: t('columns.serviceName'), defaultVisible: true, align: 'left' },
        { key: 'collectedBy', label: t('columns.collectedBy'), defaultVisible: true, align: 'left' },
        { key: 'paymentMode', label: t('columns.paymentMode'), defaultVisible: true, align: 'center' },
        { key: 'totalAmount', label: t('columns.totalAmount'), defaultVisible: true, align: "center", isNumeric: true },
        { key: 'bankName', label: t('columns.bankName'), defaultVisible: true, align: 'left' },
        { key: 'instrumentNo', label: t('columns.instrumentNo'), defaultVisible: false, align: 'center' },
        { key: 'paymentStatus', label: t('columns.paymentStatus'), defaultVisible: true, align: 'center' },
      ],
      APPLICATIONS: [
        { key: 'id', label: t('columns.srNo'), defaultVisible: true, align: 'center' },
        { key: 'applicationNo', label: t('columns.applicationNo'), defaultVisible: true, align: 'left' },
        { key: 'applicationDate', label: t('columns.applicationDate'), defaultVisible: true, align: 'center' },
        { key: 'applicantName', label: t('columns.applicantName'), defaultVisible: true, align: 'left' },
        { key: 'departmentName', label: t('columns.departmentName'), defaultVisible: true, align: 'left' },
        { key: 'serviceName', label: t('columns.serviceName'), defaultVisible: true, align: 'left' },
        { key: 'currentStatus', label: t('columns.currentStatus'), defaultVisible: true, align: 'center' },
        { key: 'assignedTo', label: t('columns.assignedTo'), defaultVisible: true, align: 'left' },
        { key: 'expectedSlaDays', label: t('columns.expectedSlaDays'), defaultVisible: true, align: 'center', isNumeric: true },
        { key: 'remainingDays', label: t('columns.remainingDays'), defaultVisible: true, align: 'center' },
        { key: 'propertyNo', label: t('columns.propertyNo'), defaultVisible: false, align: 'center' },
        { key: 'remarks', label: t('columns.remarks'), defaultVisible: false, align: 'left' },
      ],
      SLA_COMPLIANCE: [
        { key: 'id', label: t('columns.srNo'), defaultVisible: true, align: 'center' },
        { key: 'applicationNo', label: t('columns.applicationNo'), defaultVisible: true, align: 'left' },
        { key: 'applicantName', label: t('columns.applicantName'), defaultVisible: true, align: 'left' },
        { key: 'departmentName', label: t('columns.departmentName'), defaultVisible: true, align: 'left' },
        { key: 'serviceName', label: t('columns.serviceName'), defaultVisible: true, align: 'left' },
        { key: 'expectedSlaDays', label: t('columns.expectedSlaDays'), defaultVisible: true, align: 'center', isNumeric: true },
        { key: 'overdueDays', label: t('columns.overdueDays'), defaultVisible: true, align: 'center' },
        { key: 'currentStatus', label: t('columns.currentStatus'), defaultVisible: true, align: 'center' },
        { key: 'assignedTo', label: t('columns.assignedTo'), defaultVisible: true, align: 'left' },
        { key: 'remarks', label: t('columns.remarks'), defaultVisible: true, align: 'left' },
      ],
      SETTLEMENT: [
        { key: 'transactionId', label: t('columns.srNo'), defaultVisible: true, align: 'center' },
        { key: 'applicationNo', label: t('columns.applicationNo'), defaultVisible: true, align: 'left' },
        { key: 'receiptNo', label: t('columns.receiptNo'), defaultVisible: true, align: 'center' },
        { key: 'citizenName', label: t('columns.citizenName'), defaultVisible: true, align: 'left' },
        { key: 'serviceName', label: t('columns.serviceName'), defaultVisible: true, align: 'left' },
        { key: 'paymentMode', label: t('columns.paymentMode'), defaultVisible: true, align: 'center' },
        { key: 'totalAmount', label: t('columns.totalAmount'), defaultVisible: true, align: 'right', isNumeric: true },
        { key: 'instrumentNo', label: t('columns.instrumentNo'), defaultVisible: true, align: 'center' },
        { key: 'instrumentDate', label: t('columns.instrumentDate'), defaultVisible: true, align: 'center' },
        { key: 'bankName', label: t('columns.bankName'), defaultVisible: true, align: 'left' },
        { key: 'clearanceDate', label: t('columns.clearanceDate'), defaultVisible: true, align: 'center' },
        { key: 'approvalStatus', label: t('columns.approvalStatus'), defaultVisible: true, align: 'center' },
        { key: 'remarks', label: t('columns.remarks'), defaultVisible: false, align: 'left' },
      ],
      DEPARTMENT_SUMMARY: [
        { key: 'srNo', label: t('columns.srNo'), defaultVisible: true, align: 'center' },
        { key: 'departmentName', label: t('columns.departmentName'), defaultVisible: true, align: 'left' },
        { key: 'serviceName', label: t('columns.serviceName'), defaultVisible: true, align: 'left' },
        { key: 'totalApplications', label: t('columns.totalApplications'), defaultVisible: true, align: 'center', isNumeric: true },
        { key: 'approvedCount', label: t('columns.approvedCount'), defaultVisible: true, align: 'center', isNumeric: true },
        { key: 'approvedPercentage', label: t('columns.approvedPercentage'), defaultVisible: true, align: 'center' },
        { key: 'pendingCount', label: t('columns.pendingCount'), defaultVisible: true, align: 'center', isNumeric: true },
        { key: 'rejectedCount', label: t('columns.rejectedCount'), defaultVisible: true, align: 'center', isNumeric: true },
        { key: 'overdueCount', label: t('columns.overdueCount'), defaultVisible: true, align: 'center', isNumeric: true },
        { key: 'slaAdherencePercentage', label: t('columns.slaAdherencePercentage'), defaultVisible: true, align: 'center' },
        { key: 'totalCollectionAmount', label: t('columns.totalCollectionAmount'), defaultVisible: true, align: 'right', isNumeric: true },
      ],
      APPEALS: [
        { key: 'srNo', label: t('columns.srNo'), defaultVisible: true, align: 'center' },
        { key: 'appealNo', label: isMr ? 'अपील क्रमांक' : 'Appeal No', defaultVisible: true, align: 'left' },
        { key: 'applicationNo', label: t('columns.applicationNo'), defaultVisible: true, align: 'left' },
        { key: 'applicantName', label: t('columns.applicantName'), defaultVisible: true, align: 'left' },
        { key: 'departmentName', label: t('columns.departmentName'), defaultVisible: true, align: 'left' },
        { key: 'serviceName', label: t('columns.serviceName'), defaultVisible: true, align: 'left' },
        { key: 'appealLevel', label: isMr ? 'अपील स्तर' : 'Tier', defaultVisible: true, align: 'center' },
        { key: 'appealTypeName', label: isMr ? 'तक्रार प्रकार' : 'Ground', defaultVisible: true, align: 'center' },
        { key: 'createdDate', label: isMr ? 'दाखल दिनांक' : 'Filing Date', defaultVisible: true, align: 'center' },
        { key: 'appealStatus', label: t('columns.currentStatus'), defaultVisible: true, align: 'center' },
        { key: 'delayCondonation', label: isMr ? 'विलंब माफी' : 'Delay Condonation', defaultVisible: true, align: 'center' },
        { key: 'actionRemarks', label: t('columns.remarks'), defaultVisible: false, align: 'left' },
      ],
    };
  }, [t, isMr]);

  // 7. Visible Columns State
  const [visibleColumns, setVisibleColumns] = useState<Record<ReportDomain, string[]>>({
    COLLECTIONS: domainColumnsMap.COLLECTIONS.filter((c) => c.defaultVisible).map((c) => c.key),
    APPLICATIONS: domainColumnsMap.APPLICATIONS.filter((c) => c.defaultVisible).map((c) => c.key),
    SLA_COMPLIANCE: domainColumnsMap.SLA_COMPLIANCE.filter((c) => c.defaultVisible).map((c) => c.key),
    APPEALS: domainColumnsMap.APPEALS.filter((c) => c.defaultVisible).map((c) => c.key),
    SETTLEMENT: domainColumnsMap.SETTLEMENT.filter((c) => c.defaultVisible).map((c) => c.key),
    DEPARTMENT_SUMMARY: domainColumnsMap.DEPARTMENT_SUMMARY.filter((c) => c.defaultVisible).map((c) => c.key),
  });

  const handleVisibleColumnsChange = (nextColumns: string[]) => {
    if (nextColumns.length < 2) {
      toast.warning('At least 2 columns must remain visible.');
      return;
    }

    const selected = new Set(nextColumns);
    setVisibleColumns((prev) => ({
      ...prev,
      [activeDomain]: domainColumnsMap[activeDomain]
        .map((column) => column.key)
        .filter((columnKey) => selected.has(columnKey)),
    }));
  };

  const handleResetDefaultColumns = () => {
    setVisibleColumns((prev) => ({
      ...prev,
      [activeDomain]: domainColumnsMap[activeDomain].filter((c) => c.defaultVisible).map((c) => c.key),
    }));
  };

  // 8. Handle Date Presets
  const handleDatePresetChange = (preset: string) => {
    setDatePreset(preset);
    const today = new Date();
    const formatDateStr = (d: Date) => d.toISOString().split('T')[0];
    let nextFromDate = '';
    let nextToDate = '';

    if (preset === 'TODAY') {
      const todayStr = formatDateStr(today);
      nextFromDate = todayStr;
      nextToDate = todayStr;
    } else if (preset === 'YESTERDAY') {
      const yest = new Date(today);
      yest.setDate(yest.getDate() - 1);
      const yestStr = formatDateStr(yest);
      nextFromDate = yestStr;
      nextToDate = yestStr;
    } else if (preset === 'WEEK') {
      const past = new Date(today);
      past.setDate(past.getDate() - 7);
      nextFromDate = formatDateStr(past);
      nextToDate = formatDateStr(today);
    } else if (preset === 'MONTH') {
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      nextFromDate = formatDateStr(startOfMonth);
      nextToDate = formatDateStr(today);
    } else if (preset === 'LAST_30') {
      const past = new Date(today);
      past.setDate(past.getDate() - 30);
      nextFromDate = formatDateStr(past);
      nextToDate = formatDateStr(today);
    } else if (preset === 'QUARTER') {
      const quarterMonth = Math.floor(today.getMonth() / 3) * 3;
      const startOfQuarter = new Date(today.getFullYear(), quarterMonth, 1);
      nextFromDate = formatDateStr(startOfQuarter);
      nextToDate = formatDateStr(today);
    }
    setFromDate(nextFromDate);
    setToDate(nextToDate);
    setPageNumber(1);
    replaceReportQuery({ datePreset: preset, fromDate: nextFromDate || undefined, toDate: nextToDate || undefined, pageNumber: 1 });
  };

  // Reset Filters
  const handleResetFilters = () => {
    setSelectedDeptId('ALL');
    setSelectedServiceId('ALL');
    setSelectedStatus('ALL');
    setSelectedMode('ALL');
    setSelectedBankId('ALL');
    setSelectedSla('ALL');
    setSearchText('');
    setDatePreset('ALL');
    setFromDate('');
    setToDate('');
    setPageNumber(1);
    replaceReportQuery({
      departmentId: undefined,
      serviceId: undefined,
      status: undefined,
      mode: undefined,
      bankId: undefined,
      sla: undefined,
      search: undefined,
      datePreset: undefined,
      fromDate: undefined,
      toDate: undefined,
      pageNumber: 1,
    });
  };

  // Count Active Filters
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedDeptId !== 'ALL') count++;
    if (selectedServiceId !== 'ALL') count++;
    if (selectedStatus !== 'ALL') count++;
    if (selectedMode !== 'ALL') count++;
    if (selectedBankId !== 'ALL') count++;
    if (selectedSla !== 'ALL') count++;
    if (searchText.trim()) count++;
    if (fromDate || toDate) count++;
    return count;
  }, [
    selectedDeptId,
    selectedServiceId,
    selectedStatus,
    selectedMode,
    selectedBankId,
    selectedSla,
    searchText,
    fromDate,
    toDate,
  ]);

  // 10. Handle Sorting
  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortOrder('asc');
    }
  };

  // 11. Handle Universal Export
  const handleExport = async (format: ReportExportFormat, scope: 'page' | 'all') => {
    setIsExporting(true);
    try {
      const activeDeptObj = lookups.departments.find((d) => d.id === Number(selectedDeptId));
      const activeSvcObj = lookups.services.find((s) => s.id === Number(selectedServiceId));
      const exportSlaCondition =
        selectedSla === 'OVERDUE' || selectedSla === 'DUE_TODAY' || selectedSla === 'WITHIN_SLA'
          ? selectedSla
          : undefined;

      const appliedFilters = {
        Domain: activeDomain,
        Department: activeDeptObj?.departmentName || 'All Departments',
        Service: activeSvcObj?.serviceName || 'All Services',
        Status: selectedStatus !== 'ALL' ? selectedStatus : 'All Statuses',
        'Payment Mode': selectedMode !== 'ALL' ? selectedMode : undefined,
        'Date Range': fromDate ? `${fromDate} to ${toDate || 'Present'}` : undefined,
        Search: searchText || undefined,
      };

      const userVisibleKeys = visibleColumns[activeDomain];

      if (activeDomain === 'COLLECTIONS') {
        let exportData = collectionItems;
        if (scope === 'all' && totalCount > collectionItems.length) {
          toast.info(t('export.downloading'));
          exportData = await getAllCollectionsForExportAction({
            departmentId: selectedDeptId !== 'ALL' ? Number(selectedDeptId) : undefined,
            serviceId: selectedServiceId !== 'ALL' ? Number(selectedServiceId) : undefined,
            paymentMode: selectedMode !== 'ALL' ? selectedMode : undefined,
            statusCode: selectedStatus !== 'ALL' ? selectedStatus : undefined,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            searchText: searchText.trim() || undefined,
          });
        }
        exportRtsCollections(exportData, {
          format,
          departmentName: activeDeptObj?.departmentName,
          appliedFilters,
          visibleColumnKeys: userVisibleKeys,
        });
        toast.success(`Exported (${exportData.length} records)`);
      } else if (activeDomain === 'APPLICATIONS') {
        let exportData = applicationRows;
        if (scope === 'all' && totalCount > applicationRows.length) {
          toast.info(t('export.downloading'));
          exportData = await getAllApplicationsForExportAction({
            departmentId: selectedDeptId !== 'ALL' ? Number(selectedDeptId) : undefined,
            departmentName: activeDeptObj?.departmentName,
            serviceId: selectedServiceId !== 'ALL' ? Number(selectedServiceId) : undefined,
            status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            search: searchText.trim() || undefined,
          });
        }
        exportRtsApplications(exportData, {
          format,
          departmentName: activeDeptObj?.departmentName,
          appliedFilters,
          visibleColumnKeys: userVisibleKeys,
        });
        toast.success(`Exported (${exportData.length} records)`);
      } else if (activeDomain === 'SLA_COMPLIANCE') {
        let exportData = applicationRows;
        if (scope === 'all' && totalCount > applicationRows.length) {
          toast.info(t('export.downloading'));
          exportData = await getAllApplicationsForExportAction({
            departmentId: selectedDeptId !== 'ALL' ? Number(selectedDeptId) : undefined,
            departmentName: activeDeptObj?.departmentName,
            serviceId: selectedServiceId !== 'ALL' ? Number(selectedServiceId) : undefined,
            status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            search: searchText.trim() || undefined,
          }, exportSlaCondition);
        }
        exportRtsSlaCompliance(exportData, {
          format,
          departmentName: activeDeptObj?.departmentName,
          appliedFilters,
          visibleColumnKeys: userVisibleKeys,
        });
        toast.success(`Exported (${exportData.length} records)`);
      } else if (activeDomain === 'SETTLEMENT') {
        let exportData = collectionItems;
        if (scope === 'all' && totalCount > collectionItems.length) {
          toast.info(t('export.downloading'));
          exportData = await getAllCollectionsForExportAction({
            departmentId: selectedDeptId !== 'ALL' ? Number(selectedDeptId) : undefined,
            serviceId: selectedServiceId !== 'ALL' ? Number(selectedServiceId) : undefined,
            paymentMode: selectedMode !== 'ALL' ? selectedMode : undefined,
            statusCode: selectedStatus !== 'ALL' ? selectedStatus : undefined,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            searchText: searchText.trim() || undefined,
          });
        }
        exportRtsPaymentSettlement(exportData, {
          format,
          appliedFilters,
          visibleColumnKeys: userVisibleKeys,
        });
        toast.success(`Exported (${exportData.length} records)`);
      } else if (activeDomain === 'DEPARTMENT_SUMMARY') {
        exportRtsDepartmentSummary(summaryItems, {
          format,
          appliedFilters,
          visibleColumnKeys: userVisibleKeys,
        });
        toast.success(`Exported (${summaryItems.length} records)`);
      } else if (activeDomain === 'APPEALS') {
        let exportData = appealItems;
        if (scope === 'all' && totalCount > appealItems.length) {
          toast.info(t('export.downloading'));
          exportData = await getAllAppealsForExportAction({
            searchTerm: searchText.trim() || undefined,
            appealStatus: selectedStatus !== 'ALL' ? selectedStatus : undefined,
          });
        }
        exportRtsAppeals(exportData, {
          format,
          appliedFilters,
          visibleColumnKeys: userVisibleKeys,
        });
        toast.success(`Exported (${exportData.length} records)`);
      }
    } catch (err) {
      console.error('Export failed:', err);
      toast.error('Failed to export report.');
    } finally {
      setIsExporting(false);
    }
  };

  // 12. Helper Badges and Formatters (100% localized, no english in marathi)
  const renderStatusBadge = (statusStr: string) => {
    const s = (statusStr || '').toUpperCase();
    if (s.includes('APPROV') || s.includes('CLEARED') || s.includes('PAID') || s.includes('SUCCESS')) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="h-3 w-3" />
          {t('status.approved')}
        </span>
      );
    }
    if (s.includes('BOUNC') || s.includes('REJECT') || s.includes('CANCEL') || s.includes('FAIL')) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 border border-rose-200">
          <XCircle className="h-3 w-3" />
          {s.includes('CANCEL') ? t('status.cancelled') : s.includes('BOUNC') ? t('status.bounced') : t('status.rejected')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 border border-amber-200">
        <Clock className="h-3 w-3" />
        {s.includes('PROCESS') ? t('status.inProcess') : s.includes('CLEARANCE') ? t('status.pendingClearance') : t('status.pending')}
      </span>
    );
  };

  /**
   * Application Register and SLA reports represent workflow status, not payment
   * status. Keep their appearance aligned with the Applications dashboard and
   * retain the server-provided status label instead of falling back to Pending.
   */
  const renderApplicationStatusBadge = (statusStr: string | null | undefined) => {
    const status = statusStr?.trim();

    if (!status) return <span className="text-xs text-slate-400">—</span>;

    return (
      <Badge size="sm" {...getRtsApplicationStatusBadgeProps(status)}>
        {status}
      </Badge>
    );
  };

  const renderTimelineStatusBadge = (row: AdminApplicationGridRow) => {
    const timeline = resolveSlaTimelineState(row);

    if (timeline.kind === 'overdue') {
      return <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">{timeline.days} {t('table.daysOverdue')}</span>;
    }
    if (timeline.kind === 'dueToday') {
      return <span className="rounded border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">{t('table.dueToday')}</span>;
    }
    if (timeline.kind === 'left') {
      return <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{timeline.days} {t('table.daysLeft')}</span>;
    }

    return <span className="text-xs text-slate-400">—</span>;
  };

  const formatPaymentMode = (mode: string | undefined | null) => {
    const m = (mode || '').toUpperCase();
    if (m.includes('CASH')) return t('paymentModes.cash');
    if (m.includes('CHEQUE')) return t('paymentModes.cheque');
    if (m.includes('DD')) return t('paymentModes.dd');
    return t('paymentModes.online');
  };

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(numLocale);
    } catch {
      return '—';
    }
  };

  const departmentSummaryColumns = useMemo<Column<DepartmentSummaryTableRow>[]>(
    () =>
      domainColumnsMap.DEPARTMENT_SUMMARY
        .filter((column) => visibleColumns.DEPARTMENT_SUMMARY.includes(column.key))
        .map((column) => ({
          key: column.key,
          label: (
            <Button
              variant="ghost"
              size="xs"
              className="!h-auto !p-0 !text-inherit hover:!bg-transparent"
              onClick={() => handleSort(column.key)}
              icon={ArrowUpDown}
              iconPosition="right"
            >
              {column.label}
            </Button>
          ),
          align: column.align,
          headerClassName: '!text-white',
          cellClassName: 'text-xs',
          render: (value, row, index) => {
            switch (column.key) {
              case 'srNo':
                return <span className="font-mono font-bold text-slate-500">{index + 1}</span>;
              case 'departmentName':
                return <span className="font-bold text-slate-800">{isMr && row.departmentNameLocal ? row.departmentNameLocal : row.departmentName}</span>;
              case 'serviceName':
                return <span className="text-slate-700">{isMr && row.serviceNameLocal ? row.serviceNameLocal : row.serviceName}</span>;
              case 'approvedCount':
                return <span className="font-mono font-bold text-emerald-700">{Number(value || 0).toLocaleString(numLocale)}</span>;
              case 'pendingCount':
                return <span className="font-mono font-bold text-amber-700">{Number(value || 0).toLocaleString(numLocale)}</span>;
              case 'rejectedCount':
                return <span className="font-mono font-bold text-rose-700">{Number(value || 0).toLocaleString(numLocale)}</span>;
              case 'overdueCount':
                return <span className="font-mono font-bold text-orange-700">{Number(value || 0).toLocaleString(numLocale)}</span>;
              case 'approvedPercentage':
                return <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">{Number(value || 0)}%</span>;
              case 'slaAdherencePercentage':
                return <span className="font-bold text-slate-800">{Number(value || 0)}%</span>;
              case 'totalCollectionAmount':
                return <span className="font-mono font-black text-slate-900">₹{Number(value || 0).toLocaleString(numLocale, { minimumFractionDigits: 2 })}</span>;
              default:
                return <span className="font-mono font-bold text-slate-800">{Number(value || 0).toLocaleString(numLocale)}</span>;
            }
          },
        })),
    [domainColumnsMap.DEPARTMENT_SUMMARY, isMr, numLocale, visibleColumns.DEPARTMENT_SUMMARY]
  );

  const reportTableRows = useMemo<ReportTableRow[]>(() => {
    if (activeDomain === 'COLLECTIONS' || activeDomain === 'SETTLEMENT') {
      return collectionItems as unknown as ReportTableRow[];
    }
    if (activeDomain === 'APPEALS') return appealItems as unknown as ReportTableRow[];
    return applicationRows as unknown as ReportTableRow[];
  }, [activeDomain, appealItems, applicationRows, collectionItems]);

  const reportTableColumns = useMemo<Column<ReportTableRow>[]>(() => {
    const renderSortableLabel = (column: ColumnDef) => (
      <Button
        variant="ghost"
        size="xs"
        className="!h-auto !p-0 !text-inherit hover:!bg-transparent"
        onClick={() => handleSort(column.key)}
        icon={ArrowUpDown}
        iconPosition="right"
      >
        {column.label}
      </Button>
    );

    return domainColumnsMap[activeDomain]
      .filter((column) => visibleColumns[activeDomain].includes(column.key))
      .map((column) => ({
        key: column.key,
        label: renderSortableLabel(column),
        align: column.align,
        headerClassName: '!text-white',
        cellClassName: 'text-xs',
        render: (_value, rawRow, index) => {
          if (activeDomain === 'COLLECTIONS' || activeDomain === 'SETTLEMENT') {
            const row = rawRow as unknown as PendingClearanceItem;
            switch (column.key) {
              case 'srNo':
              case 'transactionId':
                return <span className="font-mono font-bold text-slate-500">{(pageNumber - 1) * pageSize + index + 1}</span>;
              case 'receiptNo':
                return <span className="font-mono font-bold text-[#173B73]">{row.receiptNo || '—'}</span>;
              case 'createdDate':
                return <span className="text-slate-600">{formatDate(row.createdDate)}</span>;
              case 'applicationNo':
                return <span className="font-mono font-bold text-slate-800">{row.applicationNo || '—'}</span>;
              case 'citizenName':
                return <span className="font-medium text-slate-800">{row.citizenName || '—'}</span>;
              case 'departmentName':
                return <span className="text-slate-600">{isMr && row.departmentNameLocal ? row.departmentNameLocal : row.departmentName || '—'}</span>;
              case 'serviceName':
                return <span className="font-medium text-slate-700">{isMr && row.serviceNameLocal ? row.serviceNameLocal : row.serviceName || '—'}</span>;
              case 'collectedBy':
                return <span className="text-slate-600">{row.collectedBy || '—'}</span>;
              case 'paymentMode':
                return <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">{formatPaymentMode(row.paymentMode)}</span>;
              case 'totalAmount':
                return <span className="font-mono font-black text-slate-900">₹{Number(row.totalAmount || 0).toLocaleString(numLocale, { minimumFractionDigits: 2 })}</span>;
              case 'bankName':
                return <span className="text-slate-600">{row.bankName || t('paymentModes.cash')}</span>;
              case 'instrumentNo':
                return <span className="font-mono text-slate-600">{row.instrumentNo || '—'}</span>;
              case 'instrumentDate':
                return <span className="text-slate-600">{formatDate(row.instrumentDate)}</span>;
              case 'clearanceDate':
                return <span className="text-slate-600">{formatDate(row.clearanceDate)}</span>;
              case 'approvalStatus':
                return renderStatusBadge(row.approvalStatus || row.paymentStatus);
              case 'paymentStatus':
                return renderStatusBadge(row.isReceiptCancelled ? 'Cancelled' : row.paymentStatus);
              case 'remarks':
                return <span className="block max-w-xs truncate text-slate-500">{row.remarks || '—'}</span>;
              default:
                return '—';
            }
          }

          if (activeDomain === 'APPEALS') {
            const row = rawRow as unknown as RTSAppealDashboardDetailsDto;
            switch (column.key) {
              case 'srNo': return <span className="font-mono font-bold text-slate-500">{(pageNumber - 1) * pageSize + index + 1}</span>;
              case 'appealNo': return <span className="font-mono font-bold text-blue-700">{row.appealNo || (row.id ? `APP-${row.id}` : '—')}</span>;
              case 'applicationNo': return <span className="font-mono font-bold text-slate-700">{row.applicationNo || `RTS${row.applicationId}`}</span>;
              case 'applicantName': return <span className="font-medium text-slate-800">{row.applicantName || '—'}</span>;
              case 'departmentName': return <span className="text-slate-600">{row.departmentName || '—'}</span>;
              case 'serviceName': return <span className="font-medium text-slate-700">{row.serviceName || '—'}</span>;
              case 'appealLevel': return <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${row.appealLevel === 2 ? 'border-purple-200 bg-purple-50 text-purple-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>{row.appealLevelDisplay || (row.appealLevel === 2 ? '2nd Appeal' : '1st Appeal')}</span>;
              case 'appealTypeName': return <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">{row.appealTypeName || '—'}</span>;
              case 'createdDate': return <span className="font-mono text-xs text-slate-600">{formatDate(row.filingDate)}</span>;
              case 'appealStatus': return renderStatusBadge(row.appealStatus || 'Submitted');
              case 'delayCondonation': return row.isDelayed ? <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">{isMr ? 'कलम १८ आवश्यक' : 'Sec 18 Req'}</span> : <span className="text-xs text-slate-400">—</span>;
              case 'actionRemarks': return <span className="block max-w-xs truncate text-xs text-slate-600">{row.actionRemarks || '—'}</span>;
              default: return '—';
            }
          }

          const row = rawRow as unknown as AdminApplicationGridRow;
          switch (column.key) {
            case 'id': return <span className="font-mono font-bold text-slate-500">{(pageNumber - 1) * pageSize + index + 1}</span>;
            case 'applicationNo': return <span className="font-mono font-bold text-[#173B73]">{row.applicationNo || `RTS${row.applicationId}`}</span>;
            case 'applicationDate': return <span className="text-slate-600">{formatDate(row.applicationDate)}</span>;
            case 'applicantName': return <span className="font-medium text-slate-800">{row.applicantName || '—'}</span>;
            case 'departmentName': return <span className="text-slate-600">{isMr && row.departmentNameLocal ? row.departmentNameLocal : row.departmentName || '—'}</span>;
            case 'serviceName': return <span className="font-medium text-slate-700">{isMr && row.serviceNameLocal ? row.serviceNameLocal : row.serviceName || '—'}</span>;
            case 'currentStatus': return renderApplicationStatusBadge(row.currentStatus);
            case 'assignedTo': return <span className="text-slate-600">{row.assignedToName || row.assignedTo || '—'}</span>;
            case 'expectedSlaDays': return <span className="font-mono text-slate-700">{row.expectedSlaDays || 7}</span>;
            case 'remainingDays': return renderTimelineStatusBadge(row);
            case 'overdueDays': {
              const timeline = resolveSlaTimelineState(row);
              if (timeline.kind === 'overdue') {
                return <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">{timeline.days} {t('table.breached')}</span>;
              }
              if (timeline.kind === 'dueToday') {
                return <span className="rounded border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">{t('table.dueToday')}</span>;
              }
              return <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{t('table.compliant')}</span>;
            }
            case 'propertyNo': return <span className="font-mono text-slate-600">{row.propertyNo || row.upicId || '—'}</span>;
            case 'remarks': return <span className="block max-w-xs truncate text-slate-500">{row.remarks || '—'}</span>;
            default: return '—';
          }
        },
      }));
  }, [activeDomain, domainColumnsMap, isMr, numLocale, pageNumber, pageSize, visibleColumns]);

  const dateScopeLabel =
    datePreset === 'ALL'
      ? t('kpi.allHistory')
      : datePreset === 'CUSTOM'
        ? [fromDate, toDate].filter(Boolean).join(' – ') || t('kpi.allHistory')
        : ({
          TODAY: t('filters.today'),
          YESTERDAY: t('filters.yesterday'),
          WEEK: t('filters.week'),
          MONTH: t('filters.month'),
          LAST_30: t('filters.last30'),
          QUARTER: t('filters.quarter'),
        }[datePreset] ?? t('kpi.allHistory'));

  const paginationPages = useMemo(
    () => buildPagination(pageNumber, Math.max(1, totalPages)),
    [pageNumber, totalPages]
  );

  return (
    <div className="space-y-4 pb-12">
      {/* 1. Header Card - Official Banner */}
      <Card
        padding="sm"
        className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
      >
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700 shadow-sm">
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-slate-800">
                {t('title')}
              </h1>
              <span className="rounded-full bg-blue-50 border border-blue-200 px-3 py-0.5 text-xs font-bold text-[#173B73]">
                {t('badge')}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {t('subtitle')}
            </p>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick links to related dashboards */}
          <div className="hidden lg:flex items-center gap-1 border-r border-slate-200 pr-2 mr-1">
            <Link
              href={`/${locale}/rts/dashboard/rts-applications`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition"
              title={t('tabs.applications')}
            >
              <span>{t('tabs.applications')}</span>
              <ExternalLink className="h-3 w-3 text-slate-400" />
            </Link>
            <Link
              href={`/${locale}/rts/dashboard/rts-settlement`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition"
              title={t('tabs.settlement')}
            >
              <span>{t('tabs.settlement')}</span>
              <ExternalLink className="h-3 w-3 text-slate-400" />
            </Link>
            <Link
              href={`/${locale}/rts/dashboard/rts-mis`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition"
              title={t('tabs.departmentSummary')}
            >
              <span>{t('tabs.departmentSummary')}</span>
              <ExternalLink className="h-3 w-3 text-slate-400" />
            </Link>
          </div>

          {/* Export Dropdown */}
          <RtsExportDropdown
            onExport={handleExport}
            currentPageCount={
              activeDomain === 'COLLECTIONS' || activeDomain === 'SETTLEMENT'
                ? collectionItems.length
                : activeDomain === 'DEPARTMENT_SUMMARY'
                  ? summaryItems.length
                  : applicationRows.length
            }
            totalFilteredCount={totalCount}
            isLoading={isExporting}
            buttonLabel={t('export.button')}
          />
        </div>
      </Card>

      {/* 2. Report Domain Switcher (6 Major Report Categories - 100% localized) */}
      <Tabs
        value={activeDomain}
        onChange={(value) => {
          const domain = value as ReportDomain;
          setActiveDomain(domain);
          setPageNumber(1);
          replaceReportQuery({ domain, pageNumber: 1 });
        }}
        variant="pills"
        size="sm"
      >
        <TabList
          scrollable={false}
          className="!flex !flex-wrap !items-stretch !gap-2 !overflow-visible !rounded-none !bg-transparent !p-0"
        >
          {[
            {
              id: 'COLLECTIONS' as ReportDomain,
              label: t('tabs.collections'),
              sub: t('tabs.collectionsSub'),
              icon: IndianRupee,
              color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
              activeClass: '!border-emerald-600 !bg-white !ring-2 !ring-emerald-500/20 !text-emerald-900',
            },
            {
              id: 'APPLICATIONS' as ReportDomain,
              label: t('tabs.applications'),
              sub: t('tabs.applicationsSub'),
              icon: FileText,
              color: 'text-blue-700 bg-blue-50 border-blue-200',
              activeClass: '!border-blue-600 !bg-white !ring-2 !ring-blue-500/20 !text-blue-900',
            },
            {
              id: 'SLA_COMPLIANCE' as ReportDomain,
              label: t('tabs.sla'),
              sub: t('tabs.slaSub'),
              icon: Clock,
              color: 'text-amber-700 bg-amber-50 border-amber-200',
              activeClass: '!border-amber-600 !bg-white !ring-2 !ring-amber-500/20 !text-amber-900',
            },
            {
              id: 'SETTLEMENT' as ReportDomain,
              label: t('tabs.settlement'),
              sub: t('tabs.settlementSub'),
              icon: CreditCard,
              color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
              activeClass: '!border-indigo-600 !bg-white !ring-2 !ring-indigo-500/20 !text-indigo-900',
            },
            {
              id: 'DEPARTMENT_SUMMARY' as ReportDomain,
              label: t('tabs.departmentSummary'),
              sub: t('tabs.departmentSummarySub'),
              icon: Building2,
              color: 'text-purple-700 bg-purple-50 border-purple-200',
              activeClass: '!border-purple-600 !bg-white !ring-2 !ring-purple-500/20 !text-purple-900',
            },
            {
              id: 'APPEALS' as ReportDomain,
              label: t('tabs.appeals'),
              sub: t('tabs.appealsSub'),
              icon: Scale,
              color: 'text-amber-800 bg-amber-50 border-amber-300',
              activeClass: '!border-amber-600 !bg-white !ring-2 !ring-amber-500/20 !text-amber-950',
            },
          ].map((domain) => {
            const isActive = activeDomain === domain.id;
            const IconComponent = domain.icon;
            return (
              <Tab
                key={domain.id}
                value={domain.id}
                title={`${domain.label} — ${domain.sub}`}
                className={`!flex !w-auto !flex-none !items-center !justify-start !gap-3 !rounded-xl !border !p-3 !text-left !transition-all ${isActive
                    ? domain.activeClass + ' !shadow-sm'
                    : '!border-slate-200 !bg-white !text-slate-600 hover:!bg-slate-50/80'
                  }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${isActive ? domain.color : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                  >
                    <IconComponent className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block whitespace-nowrap text-xs font-extrabold tracking-tight text-slate-800">
                      {domain.label}
                    </span>
                    <span className="mt-0.5 block whitespace-nowrap text-[10px] text-slate-500">{domain.sub}</span>
                  </span>
                </span>
              </Tab>
            );
          })}
        </TabList>
      </Tabs>

      {/* 3. KPI Highlights Bar for Current Domain */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-2.5">
        <Card
          padding="none"
          className="relative overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-[#2563EB] bg-white p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {t('kpi.totalRecords')}
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-slate-800">
            {(totalCount ?? 0).toLocaleString(numLocale)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {t('kpi.matchingFilters')}
          </p>
        </Card>

        {totalAmount > 0 && (
          <Card
            padding="none"
            className="relative overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-[#10B981] bg-white p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {t('kpi.totalRevenue')}
            </p>
            <p className="mt-1 font-mono text-2xl font-black text-emerald-800">
              ₹{(totalAmount ?? 0).toLocaleString(numLocale, { minimumFractionDigits: 2 })}
            </p>
            <p className="mt-0.5 text-[10px] text-emerald-600">
              {t('kpi.revenueSub')}
            </p>
          </Card>
        )}

        <Card
          padding="none"
          className="relative overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-[#2563EB] bg-white p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {t('kpi.activeDepartment')}
          </p>
          <p className="mt-1 text-sm font-bold truncate text-blue-900">
            {selectedDeptId === 'ALL'
              ? t('kpi.allDepartments')
              : (() => {
                const d = lookups.departments.find((x) => x.id === Number(selectedDeptId));
                return isMr && d?.departmentNameLocal ? d.departmentNameLocal : d?.departmentName || t('kpi.activeDepartment');
              })()}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {selectedServiceId === 'ALL' ? t('filters.allServices') : t('filters.service')}
          </p>
        </Card>

        <Card
          padding="none"
          className="relative overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-[#F59E0B] bg-white p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {t('kpi.filterScope')}
          </p>
          <p className="mt-1 text-sm font-bold text-amber-900">
            {activeFiltersCount > 0 ? t('filters.activeFiltersCount', { count: activeFiltersCount }) : t('filters.unfilteredAll')}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {dateScopeLabel}
          </p>
        </Card>

        <Card
          padding="none"
          className="relative overflow-hidden rounded-xl border border-slate-200 border-l-[4px] border-l-violet-500 bg-white p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {t('kpi.exportReadiness')}
          </p>
          <p className="mt-1 text-sm font-bold text-purple-900">{t('kpi.exportFormats')}</p>
          <p className="mt-0.5 text-[10px] text-slate-500">{t('kpi.exportEncoding')}</p>
        </Card>
      </div>

      {/* 4. Filter Engine Panel with Show / Hide Toggle */}
      <Card padding="none" className="rounded-2xl border-slate-200 p-4 shadow-sm">
        {/* Toggle Bar */}
        <div className="-mx-4 -mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-800">{t('filters.title')}</p>
              <p className="text-[10px] text-slate-500">
                {activeFiltersCount > 0
                  ? t('filters.activeFiltersCount', { count: activeFiltersCount })
                  : t('filters.unfilteredAll')}
              </p>
            </div>
            <Button
              variant="secondary"
              size="xs"
              icon={ChevronDown}
              onClick={() => setShowFilters((prev) => !prev)}
              className="ml-1 border border-slate-200 bg-white font-semibold text-slate-700 shadow-sm hover:bg-slate-100"
              aria-expanded={showFilters}
            >
              <span>{showFilters ? t('filters.hideFilters') : t('filters.showFilters')}</span>
            </Button>

            {/* Quick Reset */}
            {activeFiltersCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                icon={RotateCcw}
                onClick={handleResetFilters}
                className="ml-1 shrink-0 !h-8 !whitespace-nowrap rounded-md border border-transparent px-2.5 text-xs font-semibold text-rose-600 hover:border-rose-100 hover:bg-rose-50 hover:text-rose-700"
                aria-label={t('filters.clearFilters')}
                title={t('filters.clearFilters')}
              >
                <span>{t('filters.clearFilters')}</span>
                <span className="rounded-full bg-rose-100 ml-2 px-1.5 py-0.5  text-[10px] font-bold leading-none text-rose-700">
                  {activeFiltersCount}
                </span>
              </Button>
            )}
          </div>

          {/* Column customizer */}
          <div className="flex items-center gap-2">
            <div className="hidden text-right xl:block">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{t('filters.columns')}</p>
              <p className="text-[10px] text-slate-400">
                {visibleColumns[activeDomain].length}/{domainColumnsMap[activeDomain].length}
              </p>
            </div>
            <MultiSelect
              options={domainColumnsMap[activeDomain].map((column) => ({
                value: column.key,
                label: column.label,
              }))}
              value={visibleColumns[activeDomain]}
              onChange={handleVisibleColumnsChange}
              placeholder={`${t('filters.columns')} (${visibleColumns[activeDomain].length}/${domainColumnsMap[activeDomain].length})`}
              selectSize="sm"
              showSelectAll
              className="w-52 sm:w-60"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={handleResetDefaultColumns}
              className="border border-slate-200 bg-white text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-100"
              title={t('filters.resetColumns')}
            >
              {t('filters.resetColumns')}
            </Button>
            {/* Refresh Button */}
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={() => startTransition(() => router.refresh())}
              disabled={isNavigating}
              isLoading={isNavigating}
              title={t('filters.refreshTable')}
            >
              {t('filters.refreshTable')}
            </Button>
          </div>
        </div>

        {/* Collapsible Filter Inputs (100% localized, no parenthesis bilingual strings) */}
        {showFilters && (
          <div className="pt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* 1. Department Filter */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t('filters.department')}
              </label>
              <Select
                value={selectedDeptId}
                onChange={(_, value) => {
                  setSelectedDeptId(value);
                  setSelectedServiceId('ALL');
                  setPageNumber(1);
                  replaceReportQuery({
                    departmentId: value === 'ALL' ? undefined : Number(value),
                    serviceId: undefined,
                    pageNumber: 1,
                  });
                }}
                selectSize="sm"
                className="mt-1"
                options={[
                  { value: 'ALL', label: t('filters.allDepartments') },
                  ...lookups.departments.map((dept) => ({
                    value: dept.id.toString(),
                    label: isMr && dept.departmentNameLocal ? dept.departmentNameLocal : dept.departmentName,
                  })),
                ]}
              />
            </div>

            {/* 2. Service Filter */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t('filters.service')}
              </label>
              <Select
                value={selectedServiceId}
                onChange={(_, value) => {
                  setSelectedServiceId(value);
                  setPageNumber(1);
                  replaceReportQuery({ serviceId: value === 'ALL' ? undefined : Number(value), pageNumber: 1 });
                }}
                selectSize="sm"
                className="mt-1"
                options={[
                  { value: 'ALL', label: t('filters.allServices') },
                  ...filteredServices.map((service) => ({
                    value: service.id.toString(),
                    label: isMr && service.serviceNameLocal ? service.serviceNameLocal : service.serviceName,
                  })),
                ]}
              />
            </div>

            {/* 3. Status Filter */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t('filters.status')}
              </label>
              <Select
                value={selectedStatus}
                onChange={(_, value) => {
                  setSelectedStatus(value);
                  setPageNumber(1);
                  replaceReportQuery({ status: value === 'ALL' ? undefined : value, pageNumber: 1 });
                }}
                selectSize="sm"
                className="mt-1"
                options={[
                  { value: 'ALL', label: t('filters.allStatuses') },
                  ...(activeDomain === 'COLLECTIONS' || activeDomain === 'SETTLEMENT'
                    ? (lookups.paymentStatuses || []).map((status) => ({
                        value: status.statusCode,
                        label: isMr && status.statusNameMr
                          ? status.statusNameMr
                          : status.statusNameEn,
                      }))
                    : [
                      { value: 'Pending', label: t('status.pending') },
                      { value: 'Approved', label: t('status.approved') },
                      { value: 'Rejected', label: t('status.rejected') },
                      { value: 'InProcess', label: t('status.inProcess') },
                    ]),
                ]}
              />
            </div>

            {/* 4. Payment Mode OR SLA Status */}
            {activeDomain === 'COLLECTIONS' || activeDomain === 'SETTLEMENT' ? (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('filters.paymentMode')}
                </label>
                <Select
                  value={selectedMode}
                  onChange={(_, value) => {
                    setSelectedMode(value);
                    setPageNumber(1);
                    replaceReportQuery({ mode: value === 'ALL' ? undefined : value, pageNumber: 1 });
                  }}
                  selectSize="sm"
                  className="mt-1"
                  options={[
                    { value: 'ALL', label: t('filters.allModes') },
                    ...(lookups.paymentModes || []).map((paymentMode) => ({
                      value: paymentMode.modeCode,
                      label: isMr ? (paymentMode.modeNameMr || paymentMode.modeNameEn) : paymentMode.modeNameEn,
                    })),
                  ]}
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('filters.slaCondition')}
                </label>
                <Select
                  value={selectedSla}
                  onChange={(_, value) => {
                    setSelectedSla(value);
                    setPageNumber(1);
                    replaceReportQuery({ sla: value === 'ALL' ? undefined : value, pageNumber: 1 });
                  }}
                  selectSize="sm"
                  className="mt-1"
                  options={[
                    { value: 'ALL', label: t('filters.allSla') },
                    { value: 'WITHIN_SLA', label: t('filters.withinSla') },
                    { value: 'DUE_TODAY', label: t('filters.dueToday') },
                    { value: 'OVERDUE', label: t('filters.overdue') },
                  ]}
                />
              </div>
            )}

            {/* 5. Date Range Presets */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t('filters.datePreset')}
              </label>
              <Select
                value={datePreset}
                onChange={(_, value) => handleDatePresetChange(value)}
                selectSize="sm"
                className="mt-1"
                options={[
                  { value: 'ALL', label: t('filters.allDates') },
                  { value: 'TODAY', label: t('filters.today') },
                  { value: 'YESTERDAY', label: t('filters.yesterday') },
                  { value: 'WEEK', label: t('filters.week') },
                  { value: 'MONTH', label: t('filters.month') },
                  { value: 'LAST_30', label: t('filters.last30') },
                  { value: 'QUARTER', label: t('filters.quarter') },
                ]}
              />
            </div>

            {/* 6. Custom From Date */}
            <ReportDateFilter
              label={t('filters.fromDate')}
              value={fromDate}
              onChange={(value) => {
                setFromDate(value);
                setDatePreset(value ? 'CUSTOM' : 'ALL');
                setPageNumber(1);
                replaceReportQuery({
                  datePreset: value ? 'CUSTOM' : 'ALL',
                  fromDate: value || undefined,
                  pageNumber: 1,
                });
              }}
            />

            {/* 7. Custom To Date */}
            <ReportDateFilter
              label={t('filters.toDate')}
              value={toDate}
              onChange={(value) => {
                setToDate(value);
                setDatePreset(value ? 'CUSTOM' : 'ALL');
                setPageNumber(1);
                replaceReportQuery({
                  datePreset: value ? 'CUSTOM' : 'ALL',
                  toDate: value || undefined,
                  pageNumber: 1,
                });
              }}
            />

            {/* 8. Search Input */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t('filters.search')}
              </label>
              <div className="relative mt-1">
                <input
                  type="text"
                  placeholder={t('filters.searchPlaceholder')}
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setPageNumber(1);
                    replaceReportQuery({ search: e.target.value.trim() || undefined, pageNumber: 1 });
                  }}
                  className="block w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs font-semibold text-slate-700 placeholder:text-slate-400 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* 5. Live Data Preview Table */}
      <Card padding="none" className="overflow-hidden rounded-2xl border-slate-200 shadow-sm">
        {/* Table Top Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/50 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-slate-800">
              {t('table.livePreview')} {domainColumnsMap[activeDomain] ? t(`tabs.${activeDomain === 'COLLECTIONS' ? 'collections' : activeDomain === 'APPLICATIONS' ? 'applications' : activeDomain === 'SLA_COMPLIANCE' ? 'sla' : activeDomain === 'SETTLEMENT' ? 'settlement' : activeDomain === 'APPEALS' ? 'appeals' : 'departmentSummary'}`) : ''}
            </span>
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700">
              {t('table.recordsCount', { count: (totalCount ?? 0).toLocaleString(numLocale) })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500">{t('table.pageSize')}</label>
            <Select
              value={String(pageSize)}
              onChange={(_, value) => {
                setPageSize(Number(value));
                setPageNumber(1);
                replaceReportQuery({ pageSize: Number(value), pageNumber: 1 });
              }}
              selectSize="sm"
              className="w-20"
              options={[10, 25, 50, 100].map((size) => ({ value: String(size), label: String(size) }))}
            />
          </div>
        </div>

        {/* Scrollable Table View */}
        {String(activeDomain) === 'DEPARTMENT_SUMMARY' ? (
          <MasterTable<DepartmentSummaryTableRow>
            columns={departmentSummaryColumns}
            data={summaryItems as DepartmentSummaryTableRow[]}
            loading={isNavigating}
            getRowKey={(_, index) => index}
            emptyText={t('table.noRecords')}
            loadingText={t('table.loading')}
            maxBodyHeightClassName="min-h-[150px] max-h-auto"
            theadClassName="!bg-[#143D7D] [&_tr]:!bg-[#143D7D] [&_th]:!bg-[#143D7D] [&_th]:!text-white [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-xs [&_th]:border-none"
            tableClassName="min-w-[1180px] border-collapse text-left text-xs text-slate-700 [&_tbody_tr]:hover:bg-blue-50 [&_tbody_tr]:border-b [&_tbody_tr]:border-slate-100 [&_tbody_td]:align-middle"
            rowClassName={(_, index) => (index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white')}
            footerLeftContent={
              totalAmount > 0 ? (
                <span className="text-xs font-bold text-slate-700">
                  {t('table.totalAmountSum')}: ₹{totalAmount.toLocaleString(numLocale, { minimumFractionDigits: 2 })}
                </span>
              ) : undefined
            }
          />
        ) : (
          <>
            <MasterTable<ReportTableRow>
              columns={reportTableColumns}
              data={reportTableRows}
              loading={isNavigating}
              pageNumber={pageNumber}
              pageSize={pageSize}
              totalCount={totalCount}
              totalPages={totalPages}
              getRowKey={(row, index) => {
                const transactionId = Number(row.transactionId);
                if (Number.isFinite(transactionId) && transactionId > 0) {
                  return `payment-${transactionId}`;
                }

                const applicationNo = typeof row.applicationNo === 'string'
                  ? row.applicationNo.trim()
                  : '';
                if (applicationNo) {
                  return `application-${String(row.source ?? 'report')}-${applicationNo}`;
                }

                const id = Number(row.id ?? row.applicationId);
                if (Number.isFinite(id) && id > 0) {
                  return `record-${id}`;
                }

                return `row-${pageNumber}-${index}`;
              }}
              emptyText={t('table.noRecords')}
              loadingText={t('table.loading')}
              maxBodyHeightClassName="min-h-[150px] max-h-auto"
              theadClassName="!bg-[#143D7D] [&_tr]:!bg-[#143D7D] [&_th]:!bg-[#143D7D] [&_th]:!text-white [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-xs [&_th]:border-none"
              tableClassName="min-w-[1180px] border-collapse text-left text-xs text-slate-700 [&_tbody_tr]:hover:bg-blue-50 [&_tbody_tr]:border-b [&_tbody_tr]:border-slate-100 [&_tbody_td]:align-middle"
              rowClassName={(_, index) => (index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white')}
              footerLeftContent={
                totalAmount > 0 ? (
                  <span className="text-xs font-bold text-slate-700">
                    {t('table.totalAmountSum')}: ₹{totalAmount.toLocaleString(numLocale, { minimumFractionDigits: 2 })}
                  </span>
                ) : undefined
              }
            />
          </>
        )}

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3">
            <span className="text-xs text-slate-500">
              {t('table.showing', {
                current: pageNumber,
                totalPages: totalPages,
                total: (totalCount ?? 0).toLocaleString(numLocale),
              })}
            </span>

            <div className="flex flex-wrap items-center gap-1">
              <PrevPageButton
                disabled={pageNumber <= 1}
                onClick={() => {
                  const nextPage = Math.max(1, pageNumber - 1);
                  setPageNumber(nextPage);
                  replaceReportQuery({ pageNumber: nextPage });
                }}
                title={t('table.previous')}
              />
              <FirstPageButton
                disabled={pageNumber <= 1}
                onClick={() => {
                  setPageNumber(1);
                  replaceReportQuery({ pageNumber: 1 });
                }}
                title={t('table.first')}
              />
              {paginationPages.map((page, index) =>
                page === 'dots' ? (
                  <span key={`pagination-dots-${index}`} className="px-1 text-xs text-slate-400">...</span>
                ) : (
                  <PageNumberButton
                    key={`pagination-page-${page}`}
                    page={page}
                    active={pageNumber === page}
                    onClick={() => {
                      setPageNumber(page);
                      replaceReportQuery({ pageNumber: page });
                    }}
                  />
                )
              )}
              <LastPageButton
                disabled={pageNumber >= totalPages}
                onClick={() => {
                  setPageNumber(totalPages);
                  replaceReportQuery({ pageNumber: totalPages });
                }}
                title={t('table.last')}
              />
              <NextPageButton
                disabled={pageNumber >= totalPages}
                onClick={() => {
                  const nextPage = Math.min(totalPages, pageNumber + 1);
                  setPageNumber(nextPage);
                  replaceReportQuery({ pageNumber: nextPage });
                }}
                title={t('table.next')}
              />
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
