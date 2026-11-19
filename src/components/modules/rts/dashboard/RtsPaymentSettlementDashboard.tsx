'use client';

import { useState, useEffect, useTransition, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  CheckCircle2,
  XCircle,
  Ban,
  FileSpreadsheet,
  Download,
  Upload,
  RefreshCw,
  Clock,
  Clock3,
  Eye,
  Check,
  X,
  CreditCard,
  ShieldCheck,
  AlertOctagon,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Layers,
  User,
  Phone,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Card,
  Modal,
  Label,
  Button,
  Input,
  TextArea,
  Select,
  DateInput,
  SearchInput,
  Badge,
  Tabs,
  TabList,
  Tab,
  MasterTable,
} from '@/components/common';
import type { BadgeVariant, Column } from '@/components/common';
import { useConfirm } from '@/components/common/ConfirmProvider';
import { PaymentReceiptModal } from '@/components/modules/rts/citizen/PaymentReceiptModal';
import {
  approveClearanceAction,
  disapproveClearanceAction,
  cancelReceiptAction,
  uploadBulkClearanceAction,
  getCancellationLogsAction,
  getPaymentReceiptAction,
  getPaymentReceiptByNoAction,
  recordPaymentFailureAction,
} from '@/app/[locale]/service/payment/actions';
import { getUlbDataFromCookies } from '@/lib/utils/cookie';
import type {
  PendingClearanceItem,
  PendingClearanceStats,
  PagedItemsResult,
  BulkClearanceResponse,
  RTSBankLookup,
  RTSPaymentModeLookup,
  RTSPaymentStatusLookup,
  ReceiptCancellationLog,
  PaymentReceiptResult,
} from '@/lib/api/rts/rtspayment.service';
import {
  exportRtsPaymentSettlement,
  type ReportExportFormat,
} from '@/lib/utils/rts/report-engine/rtsDomainReports';
import { resolveIcon } from '@/lib/utils/icon-mapping';

interface RtsPaymentSettlementDashboardProps {
  locale: string;
  initialFilters: SettlementRouteFilters;
  initialPayments: PagedItemsResult<PendingClearanceItem>;
  initialStats: PendingClearanceStats;
  initialBanks: RTSBankLookup[];
  initialPaymentModes: RTSPaymentModeLookup[];
  initialPaymentStatuses: RTSPaymentStatusLookup[];
}

export interface SettlementRouteFilters {
  tab: string;
  mode: string;
  status: string;
  bank: string;
  search: string;
  fromDate: string;
  toDate: string;
  clearedToday: boolean;
  pageNumber: number;
  pageSize: number;
}

type SettlementSortKey =
  | 'applicationNo'
  | 'citizenName'
  | 'serviceName'
  | 'paymentMode'
  | 'instrumentNo'
  | 'totalAmount'
  | 'paymentStatus'
  | 'receiptNo';

type SortDirection = 'asc' | 'desc';
type SettlementTableRow = PendingClearanceItem & Record<string, unknown>;
type SettlementTableTab = 'ALL' | 'PENDING_CLEARANCE' | 'ONLINE' | 'SUCCESS' | 'BOUNCED' | 'CANCELLED';

export const RtsPaymentSettlementDashboard: React.FC<RtsPaymentSettlementDashboardProps> = ({
  locale,
  initialFilters,
  initialPayments,
  initialStats,
  initialBanks,
  initialPaymentModes,
  initialPaymentStatuses,
}) => {
  const t = useTranslations('rts');
  const { confirm } = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  const isMr = locale === 'mr';
  const useLocalizedServiceNames = locale !== 'en';
  const displayLocale = isMr ? 'mr-IN' : 'en-IN';

  const [isPending, startTransition] = useTransition();

  const numberFormatter = useMemo(() => new Intl.NumberFormat(displayLocale), [displayLocale]);
  const formatCurrency = useCallback(
    (amount: number) => `₹ ${numberFormatter.format(amount || 0)}`,
    [numberFormatter]
  );

  // Data States
  const [items, setItems] = useState<PendingClearanceItem[]>(initialPayments.items);
  const [totalCount, setTotalCount] = useState<number>(initialPayments.totalCount);
  const [pageNumber, setPageNumber] = useState<number>(initialPayments.pageNumber);
  const [pageSize, setPageSize] = useState<number>(initialPayments.pageSize);
  const [totalPages, setTotalPages] = useState<number>(initialPayments.totalPages || 1);
  const [stats, setStats] = useState<PendingClearanceStats>(initialStats);

  // Filter States
  const [activeTab, setActiveTab] = useState<string>(initialFilters.tab);
  const [selectedMode, setSelectedMode] = useState<string>(initialFilters.mode);
  const [selectedStatus, setSelectedStatus] = useState<string>(initialFilters.status);
  const [selectedBankName, setSelectedBankName] = useState<string>(initialFilters.bank);
  const [searchText, setSearchText] = useState<string>(initialFilters.search);
  const [fromDate, setFromDate] = useState<string>(initialFilters.fromDate);
  const [toDate, setToDate] = useState<string>(initialFilters.toDate);
  const [isClearedTodayQuickFilter, setIsClearedTodayQuickFilter] = useState<boolean>(initialFilters.clearedToday);
  const searchNavigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sorting States
  const [sortKey, setSortKey] = useState<SettlementSortKey | null>('applicationNo');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSort = useCallback((key: SettlementSortKey) => {
    setSortKey((prevKey) => {
      if (prevKey === key) {
        setSortDirection((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return key;
      }
      setSortDirection('asc');
      return key;
    });
  }, []);

  // Lookup data
  const [banks, setBanks] = useState<RTSBankLookup[]>(initialBanks);
  const [paymentModes, setPaymentModes] = useState<RTSPaymentModeLookup[]>(initialPaymentModes);
  const [paymentStatuses, setPaymentStatuses] = useState<RTSPaymentStatusLookup[]>(initialPaymentStatuses);

  // Modals States
  const [selectedItem, setSelectedItem] = useState<PendingClearanceItem | null>(null);

  // 1. Approve Clearance Modal
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [clearanceDate, setClearanceDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [bankRefNo, setBankRefNo] = useState<string>('');
  const [actionRemarks, setActionRemarks] = useState<string>('');
  const [approvePaymentModeId, setApprovePaymentModeId] = useState<number | undefined>(undefined);
  const [approveBankId, setApproveBankId] = useState<number | undefined>(undefined);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [cancellingGatewayOrderId, setCancellingGatewayOrderId] = useState<string | null>(null);

  // 2. Disapprove / Bounce Modal
  const [isDisapproveOpen, setIsDisapproveOpen] = useState(false);
  const [selectedBounceReason, setSelectedBounceReason] = useState<string>('');
  const [bouncePenalty, setBouncePenalty] = useState<number>(0);

  // 3. Cancel Receipt Modal
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelledByOfficer, setCancelledByOfficer] = useState<string>('');

  // 4. Bulk Excel Modal
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkClearanceResponse | null>(null);

  // 5. Official Citizen Digital Receipt View Modal
  const [receiptModalData, setReceiptModalData] = useState<PaymentReceiptResult | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<number | null>(null);

  // 6. Cancellation Audit Trail Modal
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<ReceiptCancellationLog[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  // 7. Settlement Export State
  const [isExporting, setIsExporting] = useState(false);

  // Bounce Reasons list
  const bounceReasonsList = useMemo(
    () => [
      t('paymentSettlement.bounceReasons.insufficientFunds'),
      t('paymentSettlement.bounceReasons.signatureMismatch'),
      t('paymentSettlement.bounceReasons.accountClosed'),
      t('paymentSettlement.bounceReasons.staleCheque'),
      t('paymentSettlement.bounceReasons.stoppedPayment'),
      t('paymentSettlement.bounceReasons.drawerAccountFrozen'),
      t('paymentSettlement.bounceReasons.referToDrawer'),
    ],
    [t]
  );

  // Route changes stream fresh SSR data into the existing client dashboard instance.
  useEffect(() => {
    setItems(initialPayments.items);
    setTotalCount(initialPayments.totalCount);
    setPageNumber(initialPayments.pageNumber);
    setPageSize(initialPayments.pageSize);
    setTotalPages(initialPayments.totalPages || 1);
    setStats(initialStats);
    setBanks(initialBanks);
    setPaymentModes(initialPaymentModes);
    setPaymentStatuses(initialPaymentStatuses);
    setActiveTab(initialFilters.tab);
    setSelectedMode(initialFilters.mode);
    setSelectedStatus(initialFilters.status);
    setSelectedBankName(initialFilters.bank);
    setSearchText(initialFilters.search);
    setFromDate(initialFilters.fromDate);
    setToDate(initialFilters.toDate);
    setIsClearedTodayQuickFilter(initialFilters.clearedToday);
  }, [initialBanks, initialFilters, initialPaymentModes, initialPaymentStatuses, initialPayments, initialStats]);

  const navigateToFilters = useCallback((updates: Partial<SettlementRouteFilters> = {}) => {
    const nextFilters: SettlementRouteFilters = {
      ...initialFilters,
      tab: activeTab,
      mode: selectedMode,
      status: selectedStatus,
      bank: selectedBankName,
      search: searchText.trim(),
      fromDate,
      toDate,
      clearedToday: isClearedTodayQuickFilter,
      pageNumber,
      pageSize,
      ...updates,
    };
    const params = new URLSearchParams();

    if (nextFilters.tab !== 'PENDING_CLEARANCE') params.set('tab', nextFilters.tab);
    if (nextFilters.mode !== 'ALL') params.set('mode', nextFilters.mode);
    if (nextFilters.status !== 'ALL') params.set('status', nextFilters.status);
    if (nextFilters.bank !== 'ALL') params.set('bank', nextFilters.bank);
    if (nextFilters.search) params.set('search', nextFilters.search);
    if (nextFilters.fromDate) params.set('fromDate', nextFilters.fromDate);
    if (nextFilters.toDate) params.set('toDate', nextFilters.toDate);
    if (nextFilters.clearedToday) params.set('clearedToday', '1');
    if (nextFilters.pageNumber > 1) params.set('pageNumber', String(nextFilters.pageNumber));
    if (nextFilters.pageSize !== 10) params.set('pageSize', String(nextFilters.pageSize));

    const href = params.size ? `${pathname}?${params.toString()}` : pathname;
    startTransition(() => router.push(href));
  }, [activeTab, fromDate, initialFilters, isClearedTodayQuickFilter, pageNumber, pageSize, pathname, router, searchText, selectedBankName, selectedMode, selectedStatus, startTransition, toDate]);

  useEffect(() => () => {
    if (searchNavigationTimer.current) clearTimeout(searchNavigationTimer.current);
  }, []);

  const refreshServerData = useCallback(() => {
    startTransition(() => router.refresh());
  }, [router, startTransition]);

  // Dynamic payment modes derived from database lookup
  const availablePaymentModes = useMemo(() => {
    if (!paymentModes || paymentModes.length === 0) return [];
    const isMr = locale === 'mr';
    const mapped = paymentModes.map((m) => ({
      value: m.modeCode,
      label: isMr ? (m.modeNameMr || m.modeNameEn) : m.modeNameEn,
      code: m.modeCode.toUpperCase(),
    }));

    if (activeTab === 'PENDING_CLEARANCE' || activeTab === 'BOUNCED') {
      return mapped.filter((m) =>
        !['CASH', 'UPI', 'NETBANKING', 'CREDIT_CARD', 'DEBIT_CARD', 'WALLET'].includes(m.code)
      );
    }
    if (activeTab === 'ONLINE') {
      const onlineModes = mapped.filter((m) =>
        ['ONLINE', 'UPI', 'NETBANKING', 'CREDIT_CARD', 'DEBIT_CARD', 'WALLET'].includes(m.code)
      );
      // `ONLINE` is the API's aggregate reconciliation filter. Keep it
      // selectable even though it is not a row in the payment-mode master.
      return [
        { value: 'ONLINE', label: t('paymentSettlement.tabs.online'), code: 'ONLINE' },
        ...onlineModes.filter((mode) => mode.code !== 'ONLINE'),
      ];
    }
    return mapped;
  }, [paymentModes, activeTab, locale, t]);

  const tabStatusCode = useMemo(() => (
    ['PENDING_CLEARANCE', 'SUCCESS', 'BOUNCED', 'CANCELLED'].includes(activeTab)
      ? activeTab
      : null
  ), [activeTab]);
  const isStatusLockedByTab = tabStatusCode !== null;
  const availablePaymentStatuses = useMemo(() => paymentStatuses.map((status) => ({
    value: status.statusCode,
    label: locale === 'mr' && status.statusNameMr ? status.statusNameMr : status.statusNameEn,
  })), [locale, paymentStatuses]);

  const handleTabChange = useCallback((newTabId: string, mode = 'ALL') => {
    const clearTodayFilter = isClearedTodayQuickFilter;
    const nextStatus = ['PENDING_CLEARANCE', 'SUCCESS', 'BOUNCED', 'CANCELLED'].includes(newTabId)
      ? newTabId
      : 'ALL';
    setActiveTab(newTabId);
    setSelectedMode(mode);
    setSelectedStatus(nextStatus);
    if (clearTodayFilter) {
      setFromDate('');
      setToDate('');
      setIsClearedTodayQuickFilter(false);
    }
    setPageNumber(1);
    navigateToFilters({
      tab: newTabId,
      mode,
      status: nextStatus,
      fromDate: clearTodayFilter ? '' : fromDate,
      toDate: clearTodayFilter ? '' : toDate,
      clearedToday: false,
      pageNumber: 1,
    });
  }, [fromDate, isClearedTodayQuickFilter, navigateToFilters, toDate]);

  const handleKpiNavigation = useCallback((key: string, tabId: string, mode = 'ALL') => {
    if (key !== 'todayCleared') {
      handleTabChange(tabId, mode);
      return;
    }

    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');

    setActiveTab(tabId);
    setSelectedMode(mode);
    setFromDate(today);
    setToDate(today);
    setIsClearedTodayQuickFilter(true);
    setPageNumber(1);
    navigateToFilters({
      tab: tabId,
      mode,
      fromDate: today,
      toDate: today,
      clearedToday: true,
      pageNumber: 1,
    });
  }, [handleTabChange, navigateToFilters]);

  const applySearchFilter = useCallback((value = searchText) => {
    if (searchNavigationTimer.current) clearTimeout(searchNavigationTimer.current);
    setPageNumber(1);
    navigateToFilters({ search: value.trim(), pageNumber: 1 });
  }, [navigateToFilters, searchText]);

  const handleSearchChange = useCallback((value: string) => {
    setSearchText(value);
    if (searchNavigationTimer.current) clearTimeout(searchNavigationTimer.current);
    searchNavigationTimer.current = setTimeout(() => applySearchFilter(value), 350);
  }, [applySearchFilter]);

  const handleResetFilters = () => {
    if (searchNavigationTimer.current) clearTimeout(searchNavigationTimer.current);
    setSearchText('');
    setSelectedMode('ALL');
    setSelectedStatus(tabStatusCode ?? 'ALL');
    setSelectedBankName('ALL');
    setFromDate('');
    setToDate('');
    setIsClearedTodayQuickFilter(false);
    setPageNumber(1);
    navigateToFilters({ mode: 'ALL', status: tabStatusCode ?? 'ALL', bank: 'ALL', search: '', fromDate: '', toDate: '', clearedToday: false, pageNumber: 1 });
  };

  // 1. Handle Approve Modal
  const handleOpenApprove = (item: PendingClearanceItem) => {
    setSelectedItem(item);
    setClearanceDate(new Date().toISOString().split('T')[0]);
    setBankRefNo(item.bankRefNo || '');
    setActionRemarks('');
    const matchedMode = paymentModes.find(
      (m) => m.modeCode.toUpperCase() === (item.paymentMode || '').toUpperCase()
    );
    setApprovePaymentModeId(matchedMode?.id);
    setApproveBankId(item.bankId ?? undefined);
    setIsApproveOpen(true);
  };

  const handleConfirmApprove = async () => {
    if (!selectedItem) return;
    setIsSubmittingAction(true);
    try {
      const res = await approveClearanceAction({
        transactionId: selectedItem.transactionId,
        clearanceDate: clearanceDate,
        bankRefNo: bankRefNo || undefined,
        remarks: actionRemarks || undefined,
        paymentModeId: approvePaymentModeId,
        bankId: approveBankId,
      });

      if (res.success) {
        toast.success(t('paymentSettlement.messages.approvedSuccess'));
        setIsApproveOpen(false);
        refreshServerData();
      } else {
        toast.error(res.error || 'Failed to approve clearance.');
      }
    } catch {
      toast.error('Error processing approval.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // 2. Handle Disapprove / Bounce Modal
  const handleOpenDisapprove = (item: PendingClearanceItem) => {
    setSelectedItem(item);
    setSelectedBounceReason(bounceReasonsList[0] || '');
    setBouncePenalty(0);
    setActionRemarks('');
    setIsDisapproveOpen(true);
  };

  const handleConfirmDisapprove = async () => {
    if (!selectedItem) return;
    const finalReason = selectedBounceReason;
    if (!finalReason) {
      toast.error(t('paymentSettlement.fields.bounceReason'));
      return;
    }

    setIsSubmittingAction(true);
    try {
      const penaltyNote = bouncePenalty > 0 ? ` [Penalty: ₹${bouncePenalty}]` : '';
      const combinedRemarks = actionRemarks ? `${actionRemarks}${penaltyNote}` : (penaltyNote.trim() || undefined);

      const res = await disapproveClearanceAction({
        transactionId: selectedItem.transactionId,
        reason: finalReason,
        remarks: combinedRemarks,
      });

      if (res.success) {
        toast.success(t('paymentSettlement.messages.bounceSuccess'));
        setIsDisapproveOpen(false);
        refreshServerData();
      } else {
        toast.error(res.error || 'Failed to record bounce.');
      }
    } catch {
      toast.error('Error processing bounce record.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // 3. Handle Cancel Receipt Modal
  const handleOpenCancel = (item: PendingClearanceItem) => {
    setSelectedItem(item);
    setCancelReason('');
    setCancelledByOfficer('');
    setIsCancelOpen(true);
  };

  const handleConfirmCancel = async () => {
    if (!selectedItem) return;
    if (!cancelReason.trim()) {
      toast.error(t('paymentSettlement.fields.cancellationReason'));
      return;
    }

    setIsSubmittingAction(true);
    try {
      const res = await cancelReceiptAction({
        transactionId: selectedItem.transactionId,
        reason: cancelReason.trim(),
        remarks: cancelledByOfficer || undefined,
      });

      if (res.success) {
        toast.success(t('paymentSettlement.messages.cancelSuccess'));
        setIsCancelOpen(false);
        refreshServerData();
      } else {
        toast.error(res.error || 'Failed to cancel receipt.');
      }
    } catch {
      toast.error('Error cancelling receipt.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // 4. Handle Digital Receipt View - Show Exact Citizen Official Receipt
  const handleOpenReceipt = async (item: PendingClearanceItem) => {
    setLoadingReceiptId(item.transactionId);
    try {
      let res;
      if (item.receiptNo) {
        res = await getPaymentReceiptByNoAction(item.receiptNo);
      }
      if (!res?.success || !res?.data) {
        res = await getPaymentReceiptAction(item.applicationId);
      }

      if (res?.success && res?.data) {
        if (item.isReceiptCancelled) {
          res.data.paymentStatus = 'CANCELLED';
        }
        setReceiptModalData(res.data);
      } else {
        // Fallback: construct full official PaymentReceiptResult from item
        const fallbackReceipt: PaymentReceiptResult = {
          transactionId: item.transactionId,
          applicationId: item.applicationId,
          applicationNo: item.applicationNo,
          serviceName: item.serviceName,
          serviceNameLocal: item.serviceNameLocal || item.serviceName,
          departmentName: item.departmentName,
          departmentNameLocal: item.departmentNameLocal || item.departmentName,
          amount: item.totalAmount,
          baseAmount: item.totalAmount,
          lateFeeAmount: 0,
          discountAmount: 0,
          amountInWords: '',
          amountInWordsLocal: `${item.totalAmount} रुपये फक्त`,
          currency: item.currency || 'INR',
          paymentGateway: item.paymentMode === 'CASH' ? 'CFC Municipal Counter' : (item.paymentMode || 'Counter'),
          gatewayPaymentId: item.instrumentNo || item.bankRefNo || '',
          transactionNo: item.transactionNo || `TXN${item.transactionId}`,
          bankRefNo: item.bankRefNo ?? undefined,
          bankName: item.bankName ?? undefined,
          instrumentNo: item.instrumentNo ?? undefined,
          receiptNo: item.receiptNo || `REC/RTS/${item.transactionId}`,
          paymentDate: item.paymentDate || item.receiptDate || new Date().toISOString(),
          paymentStatus: item.isReceiptCancelled ? 'CANCELLED' : (item.paymentStatus || 'SUCCESS'),
          paymentMode: item.paymentMode,
          channel: 'CFC Municipal Counter (नागरी सुविधा केंद्र काऊंटर)',
          customerName: item.citizenName || 'Applicant',
          customerMobile: item.citizenMobile ?? undefined,
          ulbName: getUlbDataFromCookies().ulbName || '',
          ulbNameLocal: getUlbDataFromCookies().ulbNameLocal || '',
          ulbLogo: getUlbDataFromCookies().ulbLogo || '/images/org_logo.png',
        };
        setReceiptModalData(fallbackReceipt);
      }
    } catch {
      toast.error('पावती लोड करताना त्रुटी आली.');
    } finally {
      setLoadingReceiptId(null);
    }
  };

  // 5. Handle Audit Logs
  const handleOpenAuditLog = async (item: PendingClearanceItem) => {
    setSelectedItem(item);
    setIsAuditModalOpen(true);
    setIsLoadingLogs(true);
    try {
      const res = await getCancellationLogsAction(item.applicationId, item.transactionId);
      if (res.success && res.data) {
        setAuditLogs(res.data);
      } else {
        setAuditLogs([]);
      }
    } catch (err) {
      console.error('Failed to load cancellation logs:', err);
      setAuditLogs([]);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  // 6. Bulk Excel Upload
  const handleBulkUpload = async () => {
    if (!bulkFile) {
      toast.error(t('paymentSettlement.messages.invalidFile'));
      return;
    }
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', bulkFile);
      const res = await uploadBulkClearanceAction(formData);
      if (res.success && res.data) {
        setBulkResult(res.data);
        toast.success(t('paymentSettlement.messages.uploadSuccess'));
        refreshServerData();
      } else {
        toast.error(res.error || 'Bulk upload failed.');
      }
    } catch {
      toast.error('Error during bulk file upload.');
    } finally {
      setIsUploading(false);
    }
  };

  // 7. Settlement Export Handler (Excel / CSV)
  const handleExportSettlement = (format: ReportExportFormat) => {
    if (items.length === 0) {
      toast.warning(t('paymentSettlement.table.empty'));
      return;
    }
    setIsExporting(true);
    try {
      exportRtsPaymentSettlement(sortedItems, {
        format,
        appliedFilters: {
          Tab: activeTab,
          'Payment Mode': selectedMode !== 'ALL' ? selectedMode : 'All Modes',
          'Payment Status': (tabStatusCode ?? selectedStatus) !== 'ALL'
            ? (tabStatusCode ?? selectedStatus)
            : 'All Statuses',
          Bank: selectedBankName !== 'ALL' ? selectedBankName : 'All Banks',
          'Date Range': fromDate ? `${fromDate} to ${toDate || 'Present'}` : 'All Dates',
          Search: searchText || undefined,
        },
      });
      toast.success(
        isMr
          ? `${sortedItems.length} नोंदी यशस्वीरीत्या एक्सपोर्ट केल्या!`
          : `Exported ${sortedItems.length} records successfully!`
      );
    } catch (err) {
      console.error('Settlement export failed:', err);
      toast.error(isMr ? 'एक्सपोर्ट करताना त्रुटी आली.' : 'Failed to export settlement list.');
    } finally {
      setIsExporting(false);
    }
  };

  // KPI Metrics list matching RTS Dashboard format
  const kpiCards = useMemo(
    () => [
      {
        key: 'pendingDdCheque',
        label: t('paymentSettlement.kpi.pendingAmount'),
        value: stats.totalPendingDdCheque,
        subValue: t('paymentSettlement.kpi.txnCount', { count: stats.totalPendingDdCheque }),
        borderClassName: 'border-l-[#F59E0B]',
        iconClassName: 'bg-amber-50 border-amber-100 text-[#F59E0B]',
        Icon: Clock3,
        tabId: 'PENDING_CLEARANCE',
        mode: 'CHEQUE',
      },
      {
        key: 'pendingOnline',
        label: t('paymentSettlement.tabs.online'),
        value: stats.totalPendingOnline,
        subValue: t('paymentSettlement.kpi.txnCount', { count: stats.totalPendingOnline }),
        borderClassName: 'border-l-[#2563EB]',
        iconClassName: 'bg-blue-50 border-blue-100 text-[#2563EB]',
        Icon: CreditCard,
        tabId: 'ONLINE',
        mode: 'ONLINE',
      },
      {
        key: 'todayCleared',
        label: t('paymentSettlement.kpi.todayCleared'),
        value: stats.totalClearedToday,
        subValue: formatCurrency(stats.totalClearedAmountToday),
        borderClassName: 'border-l-[#10B981]',
        iconClassName: 'bg-emerald-50 border-emerald-100 text-[#10B981]',
        Icon: CheckCircle2,
        tabId: 'SUCCESS',
        mode: 'ALL',
      },
      {
        key: 'bounced',
        label: t('paymentSettlement.kpi.bouncedCheques'),
        value: stats.totalBounced,
        subValue: t('paymentSettlement.kpi.txnCount', { count: stats.totalBounced }),
        borderClassName: 'border-l-rose-500',
        iconClassName: 'bg-rose-50 border-rose-100 text-rose-600',
        Icon: XCircle,
        tabId: 'BOUNCED',
        mode: 'ALL',
      },
      {
        key: 'cancelled',
        label: t('paymentSettlement.kpi.cancelledReceipts'),
        value: stats.totalCancelled,
        subValue: t('paymentSettlement.kpi.receiptsCount', { count: stats.totalCancelled }),
        borderClassName: 'border-l-violet-500',
        iconClassName: 'bg-violet-50 border-violet-100 text-violet-600',
        Icon: Ban,
        tabId: 'CANCELLED',
        mode: 'ALL',
      },
    ],
    [stats, t, formatCurrency]
  );

  const tabs = useMemo(
    () => [
      {
        id: 'ALL',
        label: t('paymentSettlement.tabs.allPending'),
        count: stats.totalSettlementCount,
      },
      {
        id: 'PENDING_CLEARANCE',
        label: t('paymentSettlement.tabs.chequeDd'),
        count: stats.totalPendingDdCheque,
      },
      {
        id: 'ONLINE',
        label: t('paymentSettlement.tabs.online'),
        count: stats.totalPendingOnline,
      },
      {
        id: 'SUCCESS',
        label: t('paymentSettlement.tabs.cleared'),
        count: stats.totalCleared,
      },
      {
        id: 'BOUNCED',
        label: t('paymentSettlement.tabs.bounced'),
        count: stats.totalBounced,
      },
      {
        id: 'CANCELLED',
        label: t('paymentSettlement.tabs.cancelled'),
        count: stats.totalCancelled,
      },
    ],
    [stats, t]
  );

  const sortedItems = useMemo(() => {
    if (!sortKey) return items;

    return [...items].sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];

      if (sortKey === 'totalAmount') {
        const numA = Number(valA) || 0;
        const numB = Number(valB) || 0;
        return sortDirection === 'asc' ? numA - numB : numB - numA;
      }

      const strA = (valA ?? '').toString().toLowerCase();
      const strB = (valB ?? '').toString().toLowerCase();

      return sortDirection === 'asc'
        ? strA.localeCompare(strB)
        : strB.localeCompare(strA);
    });
  }, [items, sortKey, sortDirection]);

  const renderSortableHeader = useCallback(
    (key: SettlementSortKey, label: string, align: 'left' | 'center' | 'right' = 'left') => {
      const isActive = sortKey === key;
      const Icon = !isActive ? ArrowUpDown : sortDirection === 'asc' ? ArrowUp : ArrowDown;

      return (
        <button
          type="button"
          onClick={() => handleSort(key)}
          className={`group inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-inherit transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/80 ${align === 'center' ? 'mx-auto' : align === 'right' ? 'ml-auto' : ''
            }`}
          title={`${label} द्वारे क्रमवारी लावा`}
        >
          <span>{label}</span>
          <Icon
            aria-hidden
            className={`h-3 w-3 shrink-0 ${isActive ? 'opacity-100 text-amber-300' : 'opacity-60 group-hover:opacity-100'
              }`}
          />
        </button>
      );
    },
    [sortKey, sortDirection, handleSort]
  );

  const renderSettlementActions = (item: SettlementTableRow) => {
    const status = item.paymentStatus?.toUpperCase();
    const isCashMode = item.paymentMode?.toUpperCase() === 'CASH' || item.paymentMode === 'रोख';
    const isPendingClearance = !isCashMode && (status === 'PENDING_CLEARANCE' || status === 'PENDING');
    const isSuccess = status === 'SUCCESS';
    const isCancelled = item.isReceiptCancelled;

    return (
      <>
        {isPendingClearance && (
          <>
            <Button
              onClick={() => confirm({
                variant: 'info',
                size: 'sm',
                title: t('paymentSettlement.confirm.approveTitle'),
                description: t('paymentSettlement.confirm.approveDescription', { applicationNo: item.applicationNo }),
                confirmText: t('paymentSettlement.confirm.continue'),
                meta: { id: item.transactionId, name: item.applicationNo },
                onConfirm: () => handleOpenApprove(item),
              })}
              variant="success"
              size="xs"
              icon={Check}
              title={t('paymentSettlement.buttons.approve')}
            >
              {t('paymentSettlement.buttons.approve')}
            </Button>
            <Button
              onClick={() => confirm({
                variant: 'warning',
                size: 'sm',
                title: t('paymentSettlement.confirm.bounceTitle'),
                description: t('paymentSettlement.confirm.bounceDescription', { applicationNo: item.applicationNo }),
                confirmText: t('paymentSettlement.confirm.continue'),
                meta: { id: item.transactionId, name: item.applicationNo },
                onConfirm: () => handleOpenDisapprove(item),
              })}
              variant="danger"
              size="xs"
              icon={X}
              title={t('paymentSettlement.buttons.bounce')}
            >
              {t('paymentSettlement.buttons.bounce')}
            </Button>
          </>
        )}

        {isSuccess && !isCancelled && (
          <>
            <Button
              onClick={() => handleOpenReceipt(item)}
              disabled={loadingReceiptId === item.transactionId}
              variant="secondary"
              size="xs"
              icon={loadingReceiptId === item.transactionId ? RefreshCw : Eye}
              isLoading={loadingReceiptId === item.transactionId}
              title={t('paymentSettlement.buttons.viewReceipt')}
            >
              {t('paymentSettlement.buttons.viewReceipt')}
            </Button>
            <Button
              onClick={() => confirm({
                variant: 'warning',
                size: 'sm',
                title: t('paymentSettlement.confirm.cancelTitle'),
                description: t('paymentSettlement.confirm.cancelDescription', {
                  receiptNo: item.receiptNo || item.applicationNo,
                }),
                confirmText: t('paymentSettlement.confirm.continue'),
                meta: { id: item.transactionId, name: item.receiptNo || item.applicationNo },
                onConfirm: () => handleOpenCancel(item),
              })}
              variant="danger"
              size="xs"
              icon={Ban}
              title={t('paymentSettlement.buttons.cancelReceipt')}
            >
              {t('paymentSettlement.buttons.cancelReceipt')}
            </Button>
          </>
        )}

        {isCancelled && (
          <>
            <Button
              onClick={() => handleOpenReceipt(item)}
              disabled={loadingReceiptId === item.transactionId}
              variant="secondary"
              size="xs"
              icon={loadingReceiptId === item.transactionId ? RefreshCw : Eye}
              isLoading={loadingReceiptId === item.transactionId}
              title={t('paymentSettlement.buttons.viewReceipt')}
            >
              {t('paymentSettlement.buttons.viewReceipt')}
            </Button>
            <Button onClick={() => handleOpenAuditLog(item)} variant="secondary" size="xs" icon={FileSpreadsheet} title={t('paymentSettlement.buttons.auditTrail')}>
              {t('paymentSettlement.buttons.auditTrail')}
            </Button>
          </>
        )}
      </>
    );
  };

  const renderOnlineActions = (item: SettlementTableRow) => {
    const gatewayOrderId = item.instrumentNo?.trim();
    const canCancel = item.paymentStatus?.trim().toUpperCase() === 'INITIATED' && Boolean(gatewayOrderId);
    const isCancelling = cancellingGatewayOrderId === gatewayOrderId;

    return (
      <>
        <Button
          variant="success"
          size="xs"
          icon={Check}
          onClick={() => confirm({
            variant: 'info',
            size: 'sm',
            title: t('paymentSettlement.onlineActions.approveTitle'),
            description: t('paymentSettlement.onlineActions.approveDescription'),
            confirmText: t('paymentSettlement.confirm.continue'),
            meta: { name: item.applicationNo },
            onConfirm: () => {},
          })}
        >
          {t('paymentSettlement.onlineActions.approve')}
        </Button>
        <Button
          variant="danger"
          size="xs"
          icon={Ban}
          disabled={!canCancel || isCancelling}
          isLoading={isCancelling}
          onClick={() => confirm({
            variant: 'warning',
            size: 'sm',
            title: t('paymentSettlement.onlineActions.cancelTitle'),
            description: t('paymentSettlement.onlineActions.cancelDescription', { orderId: gatewayOrderId || '' }),
            confirmText: t('paymentSettlement.onlineActions.cancel'),
            meta: { name: item.applicationNo },
            onConfirm: async () => {
              if (!gatewayOrderId || !canCancel) return;
              setCancellingGatewayOrderId(gatewayOrderId);
              try {
                const result = await recordPaymentFailureAction({
                  applicationId: item.applicationId,
                  gatewayOrderId,
                  failureReason: 'Gateway order marked as failed by an officer from Online Reconciliation.',
                });
                if (!result.success) {
                  toast.error(result.error || t('paymentSettlement.onlineActions.cancelError'));
                  return;
                }
                toast.success(t('paymentSettlement.onlineActions.cancelSuccess'));
                refreshServerData();
              } catch {
                toast.error(t('paymentSettlement.onlineActions.cancelError'));
              } finally {
                setCancellingGatewayOrderId(null);
              }
            },
          })}
        >
          {t('paymentSettlement.onlineActions.cancel')}
        </Button>
      </>
    );
  };

  const allSettlementColumns: Column<SettlementTableRow>[] = [
    {
      key: 'transactionId',
      label: t('paymentSettlement.table.srNo'),
      width: '3.5rem',
      align: 'center',
      headerClassName: '!text-center !text-white',
      cellClassName: '!px-4 !py-3.5 text-center font-mono font-bold text-slate-500',
      render: (_, __, index) => numberFormatter.format((pageNumber - 1) * pageSize + index + 1),
    },
    {
      key: 'applicationNo',
      label: renderSortableHeader('applicationNo', t('paymentSettlement.table.applicationNo')),
      headerClassName: '!text-white',
      cellClassName: '!px-4 !py-3.5',
      render: (_, item) => (
        <>
          <div className="font-mono text-[13px] font-bold text-[#173B73]">{item.applicationNo}</div>
          <div className="mt-0.5 flex flex-col gap-0.5">
            {item.demandNo && <span className="font-mono text-[10px] font-medium text-teal-700" title={isMr ? 'फी मागणी क्र.' : 'Fee Demand No.'}>{item.demandNo}</span>}
            {item.transactionNo && <span className="font-mono text-[10px] text-slate-500" title={isMr ? 'व्यवहार क्र.' : 'Transaction No.'}>{item.transactionNo}</span>}
          </div>
        </>
      ),
    },
    {
      key: 'citizenName',
      label: renderSortableHeader('citizenName', t('paymentSettlement.table.applicantNameAndMobile')),
      headerClassName: '!text-white',
      cellClassName: '!px-4 !py-3.5',
      render: (_, item) => (
        <>
          <div className="font-semibold text-slate-800">{item.citizenName || '-'}</div>
          {item.citizenMobile && <div className="font-mono text-[11px] text-slate-400">{item.citizenMobile}</div>}
        </>
      ),
    },
    {
      key: 'serviceName',
      label: renderSortableHeader('serviceName', t('paymentSettlement.table.service')),
      headerClassName: '!text-white',
      cellClassName: '!px-4 !py-3.5',
      render: (_, item) => {
        const serviceName = useLocalizedServiceNames
          ? item.serviceNameLocal || item.serviceName
          : item.serviceName;
        const departmentName = useLocalizedServiceNames
          ? item.departmentNameLocal || item.departmentName
          : item.departmentName;

        return (
          <>
            <div className="leading-snug font-medium text-slate-900">{serviceName}</div>
            <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-600">
              {departmentName}
            </div>
          </>
        );
      },
    },
    {
      key: 'paymentMode',
      label: renderSortableHeader('paymentMode', t('paymentSettlement.table.mode')),
      align: 'center',
      width: '8.75rem',
      headerClassName: '!min-w-[140px] !text-white',
      cellClassName: '!min-w-[140px] !whitespace-nowrap !px-4 !py-3.5',
      render: (_, item) => {
        const normalizedMode = item.paymentMode?.trim().toUpperCase() || '';
        const configuredMode = paymentModes.find((mode) =>
          [mode.modeCode, mode.modeNameEn, mode.modeNameMr]
            .some((value) => value.trim().toUpperCase() === normalizedMode)
        );
        const displayMode = configuredMode
          ? (isMr ? configuredMode.modeNameMr || configuredMode.modeNameEn : configuredMode.modeNameEn)
          : item.paymentMode || '-';
        const modeCode = configuredMode?.modeCode.toUpperCase() || normalizedMode;
        const isCheque = modeCode === 'CHEQUE';
        const isDraft = modeCode === 'DD' || modeCode === 'DEMAND_DRAFT';
        const isOnline = ['ONLINE', 'UPI', 'NETBANKING', 'CREDIT_CARD', 'DEBIT_CARD', 'WALLET'].includes(modeCode);
        const PaymentModeIcon = resolveIcon(configuredMode?.iconName, displayMode);

        return (
          <Badge
            size="md"
            icon={PaymentModeIcon}
            variant={isCheque ? 'warning' : isDraft ? 'info' : isOnline ? 'default' : 'success'}
            className={
              isCheque
                ? 'rounded-md !w-max !max-w-none !whitespace-nowrap border-amber-200 bg-amber-50 text-amber-700'
                : isDraft
                  ? 'rounded-md !w-max !max-w-none !whitespace-nowrap border-purple-200 bg-purple-50 text-purple-700'
                  : isOnline
                    ? 'rounded-md !w-max !max-w-none !whitespace-nowrap border-blue-200 bg-blue-50 text-blue-700'
                    : 'rounded-md !w-max !max-w-none !whitespace-nowrap border-emerald-200 bg-emerald-50 text-emerald-700'
            }
          >
            {displayMode}
          </Badge>
        );
      },
    },
    {
      key: 'instrumentNo',
      label: renderSortableHeader('instrumentNo', t('paymentSettlement.table.instrument')),
      headerClassName: '!text-white',
      cellClassName: '!px-4 !py-3.5',
      render: (_, item) => {
        const referenceNo = item.instrumentNo || item.bankRefNo;

        return referenceNo ? (
          <div>
            <span className="font-mono text-[11px] font-bold text-slate-800">#{referenceNo}</span>
            {item.instrumentDate ? (
              <span className="ml-1 text-[10px] text-slate-400">({new Date(item.instrumentDate).toLocaleDateString(displayLocale)})</span>
            ) : null}
            <div className="max-w-[180px] truncate text-[11px] text-slate-600">{item.bankName} {item.branchName ? `(${item.branchName})` : ''}</div>
          </div>
        ) : <span className="text-slate-400">-</span>;
      },
    },
    {
      key: 'totalAmount',
      label: renderSortableHeader('totalAmount', t('paymentSettlement.table.amount'), 'right'),
      align: "center",
      headerClassName: '!text-white',
      cellClassName: '!px-4 !py-3.5 font-mono text-[13px] font-bold text-slate-900',
      render: (_, item) => formatCurrency(item.totalAmount),
    },
    {
      key: 'paymentStatus',
      label: renderSortableHeader('paymentStatus', t('paymentSettlement.table.status'), 'center'),
      align: 'center',
      width: '8.75rem',
      headerClassName: '!min-w-[140px] !text-white',
      cellClassName: '!min-w-[140px] !whitespace-nowrap !px-4 !py-3.5',
      render: (_, item) => {
        const status = item.paymentStatus?.toUpperCase();
        const effectiveStatus = item.isReceiptCancelled ? 'CANCELLED' : status;
        const configuredStatus = paymentStatuses.find(
          (paymentStatus) => paymentStatus.statusCode.trim().toUpperCase() === effectiveStatus
        );
        const defaultLabel = effectiveStatus === 'SUCCESS'
          ? t('paymentSettlement.status.cleared')
          : effectiveStatus === 'BOUNCED'
            ? t('paymentSettlement.status.bounced')
            : effectiveStatus === 'CANCELLED'
              ? t('paymentSettlement.status.cancelled')
              : effectiveStatus === 'INITIATED'
                ? t('paymentSettlement.status.initiated')
                : t('paymentSettlement.status.pending');
        const statusLabel = configuredStatus
          ? (isMr && configuredStatus.statusNameMr ? configuredStatus.statusNameMr : configuredStatus.statusNameEn)
          : defaultLabel;
        const serverColor = item.statusBadgeColor || configuredStatus?.badgeColor || '';
        const statusVisual: { variant: BadgeVariant; icon: typeof Clock; className: string } =
          serverColor.includes('emerald') || effectiveStatus === 'SUCCESS'
            ? { variant: 'success', icon: CheckCircle2, className: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
            : serverColor.includes('rose') || effectiveStatus === 'BOUNCED'
              ? { variant: 'destructive', icon: XCircle, className: 'border-rose-200 bg-rose-50 text-rose-700' }
              : serverColor.includes('blue')
                ? { variant: 'info', icon: Clock, className: 'border-blue-200 bg-blue-50 text-blue-700' }
                : serverColor.includes('purple') || serverColor.includes('violet')
                  ? { variant: 'secondary', icon: Clock, className: 'border-violet-200 bg-violet-50 text-violet-700' }
                  : effectiveStatus === 'CANCELLED'
                    ? { variant: 'destructive', icon: Ban, className: 'border-rose-300 bg-rose-50 text-rose-800' }
                    : { variant: 'warning', icon: Clock, className: 'border-amber-200 bg-amber-50 text-amber-700' };

        return (
          <Badge
            variant={statusVisual.variant}
            size="md"
            icon={statusVisual.icon}
            className={`rounded-md !w-max !max-w-none !whitespace-nowrap font-black ${statusVisual.className}`}
          >
            {statusLabel}
          </Badge>
        );
      },
    },
    {
      key: 'receiptNo',
      label: renderSortableHeader('receiptNo', t('paymentSettlement.table.receiptNo'), 'center'),
      align: "left",
      headerClassName: '!text-white',
      cellClassName: '!px-4 !py-3.5 font-mono',
      render: (_, item) => item.receiptNo ? (
        <div>
          <Button
            type="button"
            onClick={() => handleOpenReceipt(item)}
            disabled={loadingReceiptId === item.transactionId}
            variant="ghost"
            size="xs"
            className="!h-auto !p-0 !font-bold text-orange-600 hover:!underline"
            title={t('paymentSettlement.buttons.viewReceipt')}
          >
            {item.receiptNo}
          </Button>
          {item.receiptDate && <div className="text-[10px] text-slate-400">{new Date(item.receiptDate).toLocaleDateString(displayLocale)}</div>}
        </div>
      ) : <span className="text-slate-400">-</span>,
    },
  ];

  // Each settlement tab has its own table schema. This mirrors the reports
  // centre's domainColumnsMap pattern and prevents irrelevant empty columns.
  const commonSettlementColumns = allSettlementColumns.filter(
    (column) => !['instrumentNo', 'totalAmount', 'paymentStatus', 'receiptNo'].includes(String(column.key))
  );
  const instrumentColumn = allSettlementColumns.find((column) => column.key === 'instrumentNo')!;
  const amountColumn = allSettlementColumns.find((column) => column.key === 'totalAmount')!;
  const statusColumn = allSettlementColumns.find((column) => column.key === 'paymentStatus')!;
  const receiptColumn = allSettlementColumns.find((column) => column.key === 'receiptNo')!;

  const onlineApplicantColumn: Column<SettlementTableRow> = {
    ...allSettlementColumns.find((column) => column.key === 'citizenName')!,
    render: (_, item) => (
      <div className="space-y-0.5">
        <div className="flex items-start gap-1 font-semibold text-slate-800">
          <User aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
          <span>{item.citizenName || '-'}</span>
        </div>
        {item.citizenMobile && (
          <div className="flex items-center gap-1 font-mono text-[11px] text-slate-400">
            <Phone aria-hidden="true" className="h-3 w-3 shrink-0" />
            <span>{item.citizenMobile}</span>
          </div>
        )}
      </div>
    ),
  };

  const gatewayOrderColumn: Column<SettlementTableRow> = {
    key: 'instrumentNo',
    label: renderSortableHeader('instrumentNo', t('paymentSettlement.table.gatewayOrderNo')),
    headerClassName: '!text-white',
    cellClassName: '!px-4 !py-3.5',
    render: (_, item) => {
      const gatewayOrderNo = item.instrumentNo || item.gatewayPaymentId || item.transactionNo;
      const createdDate = item.createdDate ? new Date(item.createdDate) : null;
      return gatewayOrderNo ? (
        <div>
          <span className="font-mono text-[11px] font-bold text-slate-800">#{gatewayOrderNo}</span>
          {createdDate && !Number.isNaN(createdDate.getTime()) && (
            <div className="mt-0.5 text-left text-[10px] text-slate-500">({createdDate.toLocaleDateString(displayLocale)})</div>
          )}
          {item.bankName && <div className="max-w-[180px] truncate text-[11px] text-slate-600">{item.bankName}</div>}
        </div>
      ) : <span className="text-slate-400">-</span>;
    },
  };

  const clearanceReferenceColumn: Column<SettlementTableRow> = {
    key: 'instrumentNo',
    label: renderSortableHeader('instrumentNo', t('paymentSettlement.table.clearanceInfo')),
    headerClassName: '!text-white',
    cellClassName: '!px-4 !py-3.5',
    render: (_, item) => {
      const referenceNo = item.bankRefNo || item.instrumentNo;
      return referenceNo ? (
        <div>
          <span className="font-mono text-[11px] font-bold text-slate-800">#{referenceNo}</span>
          {item.clearanceDate && <span className="ml-1 text-[10px] text-slate-400">({new Date(item.clearanceDate).toLocaleDateString(displayLocale)})</span>}
          {item.bankName && <div className="max-w-[180px] truncate text-[11px] text-slate-600">{item.bankName}</div>}
        </div>
      ) : <span className="text-slate-400">-</span>;
    },
  };

  const rejectionReasonColumn: Column<SettlementTableRow> = {
    key: 'instrumentNo',
    label: renderSortableHeader('instrumentNo', t('paymentSettlement.table.rejectionInfo')),
    headerClassName: '!text-white',
    cellClassName: '!px-4 !py-3.5',
    render: (_, item) => item.failureReason ? (
      <div className="max-w-[180px] text-[11px] font-medium text-rose-700">{item.failureReason}</div>
    ) : <span className="text-slate-400">-</span>,
  };

  const cancellationReasonColumn: Column<SettlementTableRow> = {
    key: 'instrumentNo',
    label: renderSortableHeader('instrumentNo', t('paymentSettlement.table.cancellationInfo')),
    headerClassName: '!text-white',
    cellClassName: '!px-4 !py-3.5',
    render: (_, item) => item.cancellationReason ? (
      <div className="max-w-[180px] text-[11px] font-medium text-slate-700">{item.cancellationReason}</div>
    ) : <span className="text-slate-400">-</span>,
  };

  const settlementColumnsMap: Record<SettlementTableTab, Column<SettlementTableRow>[]> = {
    ALL: allSettlementColumns,
    PENDING_CLEARANCE: [...commonSettlementColumns, instrumentColumn, amountColumn, statusColumn, receiptColumn],
    ONLINE: [...commonSettlementColumns.map((column) => column.key === 'citizenName' ? onlineApplicantColumn : column), gatewayOrderColumn, amountColumn, statusColumn],
    SUCCESS: [...commonSettlementColumns, clearanceReferenceColumn, amountColumn, statusColumn, receiptColumn],
    BOUNCED: [...commonSettlementColumns, rejectionReasonColumn, amountColumn, statusColumn, receiptColumn],
    CANCELLED: [...commonSettlementColumns, cancellationReasonColumn, amountColumn, statusColumn, receiptColumn],
  };
  const activeSettlementTab: SettlementTableTab = (Object.prototype.hasOwnProperty.call(settlementColumnsMap, activeTab)
    ? activeTab
    : 'ALL') as SettlementTableTab;
  const settlementColumns = settlementColumnsMap[activeSettlementTab];
  const settlementActionRendererMap: Partial<Record<SettlementTableTab, typeof renderSettlementActions>> = {
    ALL: renderSettlementActions,
    PENDING_CLEARANCE: renderSettlementActions,
    ONLINE: renderOnlineActions,
    SUCCESS: renderSettlementActions,
    CANCELLED: renderSettlementActions,
  };
  const activeSettlementActions = settlementActionRendererMap[activeSettlementTab];

  return (
    <div className="space-y-4">
      {/* 1. Header Card - Pure RTS White Aesthetic */}
      <Card
        padding="sm"
        className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
      >
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-800">
                {t('paymentSettlement.title')}
              </h1>
              <Badge variant="default" size="sm" className="border-blue-100 bg-blue-50 text-[#173B73]">
                {t('paymentSettlement.badge')}
              </Badge>
            </div>
            <p className="mt-0.5 text-[13px] text-slate-500">
              {t('paymentSettlement.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/${locale}/rts/dashboard/rts-reports`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-bold text-blue-700 shadow-sm transition hover:bg-blue-100"
            title="Open RTS Central Report Engine"
          >
            <Layers className="h-4 w-4 text-blue-600" />
            <span>Reports Center</span>
          </Link>

          <a
            href="/api/rts/clearance-template"
            download
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            {t('paymentSettlement.buttons.downloadTemplate')}
          </a>

          <Button
            onClick={() => {
              setBulkFile(null);
              setBulkResult(null);
              setIsBulkOpen(true);
            }}
            icon={Upload}
            size="sm"
            className="!bg-[#173B73] hover:!bg-[#122e5a]"
          >
            {t('paymentSettlement.buttons.bulkUpload')}
          </Button>

          <Button
            type="button"
            onClick={() => handleExportSettlement('excel')}
            disabled={isExporting || items.length === 0}
            icon={FileSpreadsheet}
            variant="success"
            size="sm"
            className="!border !border-emerald-300 !bg-emerald-50 !text-emerald-800 hover:!bg-emerald-100"
            title={t('paymentSettlement.buttons.exportExcelTitle')}
          >
            {t('paymentSettlement.buttons.exportExcel')}
          </Button>

          <Button
            type="button"
            onClick={() => handleExportSettlement('csv')}
            disabled={isExporting || items.length === 0}
            icon={Download}
            variant="secondary"
            size="sm"
            title={t('paymentSettlement.buttons.exportCsvTitle')}
          >
            {t('paymentSettlement.buttons.exportCsv')}
          </Button>

          {/* <Button
            onClick={refreshServerData}
            disabled={isPending}
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            className="!w-8 !px-0"
            title={t('paymentSettlement.buttons.refresh')}
            isLoading={isPending}
            aria-label={t('paymentSettlement.buttons.refresh')}
          /> */}
        </div>
      </Card>

      {/* 2. Settlement summary - compact KPI pattern used by the application dashboard */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {kpiCards.map((metric) => (
          <Card
            key={metric.key}
            padding="none"
            className={`relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 border-l-[4px] ${metric.borderClassName}`}
          >
            <Button
              type="button"
              onClick={() => handleKpiNavigation(metric.key, metric.tabId, metric.mode)}
              variant="ghost"
              className="!relative !block !h-auto !w-full !px-3.5 !py-3.5 !pr-16 !text-left hover:!bg-transparent"
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <span
                  className="flex items-center gap-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate"
                  title={metric.label}
                >
                  {metric.label}
                </span>

                <div className="mt-2 flex min-w-0 flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500">
                    {metric.subValue}
                  </span>
                  <span className="text-2xl font-extrabold leading-none text-slate-900">
                    {numberFormatter.format(metric.value)}
                  </span>
                </div>

                <div
                  className={`absolute right-3.5 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl border ${metric.iconClassName}`}
                >
                  <metric.Icon className="size-6" strokeWidth={2.5} />
                </div>
              </div>
            </Button>
          </Card>
        ))}
      </div>

      {/* 3. Filter Bar & Tabs */}
      <Card padding="none" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-4 px-6 py-4">
          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
            <Tabs
              value={activeTab}
              onChange={(value) => handleTabChange(String(value))}
              variant="pills"
              size="sm"
            >
              <TabList
                scrollable
                className="!gap-1.5  !bg-transparent !p-0 !pb-3 !rounded-none"
              >
                {tabs.map((tab) => (
                  <Tab
                    key={tab.id}
                    value={tab.id}
                    className="!rounded-xl !border !border-slate-200 !bg-slate-50 !px-4 !py-2 !font-bold !text-slate-700 hover:!border-slate-300 hover:!bg-slate-100 data-[state=active]:!border-[#173B73] data-[state=active]:!bg-[#173B73] data-[state=active]:!text-white data-[state=active]:!shadow-md"
                  >
                    <span className="flex items-center gap-2">
                      <span>{tab.label}</span>
                      {typeof tab.count === 'number' && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${activeTab === tab.id
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200 text-slate-700'
                            }`}
                        >
                          {numberFormatter.format(tab.count)}
                        </span>
                      )}
                    </span>
                  </Tab>
                ))}
              </TabList>
            </Tabs>

            <Button
              onClick={refreshServerData}
              disabled={isPending}
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              className="mb-4"
              title={t('paymentSettlement.buttons.refresh')}
              isLoading={isPending}
              aria-label={t('paymentSettlement.buttons.refresh')}
            >
              {t('paymentSettlement.buttons.refresh')}
            </Button>
          </div>

          {/* Filter Inputs Form */}
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {/* Search Box */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">
                {t('paymentSettlement.filters.searchLabel')}
              </Label>
              <SearchInput
                value={searchText}
                onChange={handleSearchChange}
                onEnter={() => applySearchFilter()}
                placeholder={t('paymentSettlement.filters.searchPlaceholder')}
                ariaLabel={t('paymentSettlement.filters.searchLabel')}
                className="!mb-0 !w-full"
                inputClassName="!rounded-xl !py-2 !text-xs focus:!border-[#173B73] focus:!ring-1 focus:!ring-[#173B73]"
              />
            </div>

            {/* Payment Mode Selector */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">
                {t('paymentSettlement.table.mode')}
              </Label>
              <Select
                value={selectedMode}
                onChange={(_, value) => {
                  setSelectedMode(value);
                  setPageNumber(1);
                  navigateToFilters({ mode: value, pageNumber: 1 });
                }}
                options={[
                  { value: 'ALL', label: t('paymentSettlement.filters.allModes') },
                  ...availablePaymentModes.map((mode) => ({ value: mode.value, label: mode.label })),
                ]}
                selectSize="sm"
                ariaLabel={t('paymentSettlement.table.mode')}
                className="w-full"
              />
            </div>

            {/* Bank Master Dropdown */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">
                {t('paymentSettlement.table.bank')}
              </Label>
              <Select
                value={selectedBankName}
                onChange={(_, value) => {
                  setSelectedBankName(value);
                  setPageNumber(1);
                  navigateToFilters({ bank: value, pageNumber: 1 });
                }}
                options={[
                  { value: 'ALL', label: t('paymentSettlement.filters.allBanks') },
                  ...banks.map((bank) => ({ value: bank.bankName, label: bank.bankName })),
                ]}
                selectSize="sm"
                ariaLabel={t('paymentSettlement.table.bank')}
                className="w-full"
              />
            </div>

            {/* A status-owning tab remains the single source of truth for this filter. */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">
                {t('paymentSettlement.table.status')}
              </Label>
              <Select
                value={tabStatusCode ?? selectedStatus}
                onChange={(_, value) => {
                  if (isStatusLockedByTab) return;
                  setSelectedStatus(value);
                  setPageNumber(1);
                  navigateToFilters({ status: value, pageNumber: 1 });
                }}
                options={[
                  { value: 'ALL', label: t('paymentSettlement.filters.allStatuses') },
                  ...availablePaymentStatuses,
                ]}
                disabled={isStatusLockedByTab}
                selectSize="sm"
                ariaLabel={t('paymentSettlement.table.status')}
                className="w-full"
              />
            </div>

            {/* From Date */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">
                {t('paymentSettlement.filters.fromDate')}
              </Label>
              <DateInput
                value={fromDate}
                onValueChange={(value) => {
                  setFromDate(value);
                  setIsClearedTodayQuickFilter(false);
                  setPageNumber(1);
                  navigateToFilters({ fromDate: value, clearedToday: false, pageNumber: 1 });
                }}
                displayFormat="DD-MM-YYYY"
                className="w-full !rounded-xl !py-2 !text-xs focus:!border-[#173B73] focus:!ring-1 focus:!ring-[#173B73]"
              />
            </div>

            {/* To Date */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">
                {t('paymentSettlement.filters.toDate')}
              </Label>
              <DateInput
                value={toDate}
                onValueChange={(value) => {
                  setToDate(value);
                  setIsClearedTodayQuickFilter(false);
                  setPageNumber(1);
                  navigateToFilters({ toDate: value, clearedToday: false, pageNumber: 1 });
                }}
                displayFormat="DD-MM-YYYY"
                className="w-full !rounded-xl !py-2 !text-xs focus:!border-[#173B73] focus:!ring-1 focus:!ring-[#173B73]"
              />
            </div>

            {/* Clear all filters */}
            <div className="flex items-center">
              <Button
                type="button"
                onClick={handleResetFilters}
                variant="secondary"
                size="sm"
                disabled={isPending}
                className="w-full"
              >
                {t('paymentSettlement.buttons.clearFilters')}
              </Button>
            </div>
          </div>
        </div>

        {/* 4. Transactions Data Table - Signature RTS Akola #0A3275 Header with Column Sorting */}
        <MasterTable<SettlementTableRow>
          columns={settlementColumns}
          data={sortedItems as SettlementTableRow[]}
          loading={isPending}
          getRowKey={(row) => row.transactionId}
          renderActions={activeSettlementActions}
          actionLabel={t('paymentSettlement.table.actions')}
          actionHeaderAlign="center"
          actionCellAlign="center"
          emptyText={t('paymentSettlement.table.empty')}
          paginationConfig={{ enabled: true }}
          maxBodyHeightClassName="min-h-[150px] max-h-auto"
          pageNumber={pageNumber}
          pageSize={pageSize}
          totalCount={totalCount}
          totalPages={totalPages}
          onPageChange={(nextPage) => {
            setPageNumber(nextPage);
            navigateToFilters({ pageNumber: nextPage });
          }}
          theadClassName="!bg-[#143D7D] [&_tr]:!bg-[#143D7D] [&_th]:!bg-[#143D7D] [&_th]:!text-white [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-xs [&_th]:border-none"
          tableClassName="min-w-[1180px] border-collapse text-left text-xs text-slate-700 [&_tbody_tr]:hover:bg-blue-50 [&_tbody_tr]:border-b [&_tbody_tr]:border-slate-100 [&_tbody_td]:align-middle"
          rowClassName={(row) => row.isReceiptCancelled ? 'bg-rose-50/20' : ''}
          footerLeftContent={<span className="text-xs text-slate-500">{t('paymentSettlement.filters.recordsCount', { count: totalCount })}</span>}
          containerClassName="!gap-0 [&>div]:!rounded-none [&>div]:!border-0 [&>div]:!shadow-none"
          footerClassName="!rounded-none !border-slate-100 !bg-white !shadow-none"
        />
      </Card>

      {/* 5. Approve Clearance Modal */}
      <Modal
        open={isApproveOpen}
        onClose={() => setIsApproveOpen(false)}
        maxWidth="md"
        title={
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <Check className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {t('paymentSettlement.modals.approveTitle')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('paymentSettlement.table.applicationNo')}: {selectedItem?.applicationNo}
              </p>
            </div>
          </div>
        }
      >
        <div className="space-y-4 pt-2 text-xs">
          {/* Summary Box */}
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 text-slate-700">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">{t('paymentSettlement.table.applicant')}:</span>
                <span className="font-bold text-slate-800">{selectedItem?.citizenName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">{t('paymentSettlement.table.amount')}:</span>
                <span className="font-black text-emerald-800 text-sm">
                  {formatCurrency(selectedItem?.totalAmount || 0)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">{t('paymentSettlement.table.instrument')}:</span>
                <span className="font-mono font-bold text-slate-900">
                  {selectedItem?.instrumentNo || '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">{t('paymentSettlement.table.bank')}:</span>
                <span className="font-semibold text-slate-900">
                  {selectedItem?.bankName || '-'} {selectedItem?.branchName ? `(${selectedItem.branchName})` : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Form Fields */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-slate-700">
                  {t('paymentSettlement.fields.paymentMode')}
                </Label>
                <Select
                  value={approvePaymentModeId ? String(approvePaymentModeId) : ''}
                  onChange={(_, value) => setApprovePaymentModeId(value ? Number(value) : undefined)}
                  options={[
                    { value: '', label: t('paymentSettlement.fields.selectMode') },
                    ...paymentModes.map((mode) => ({
                      value: String(mode.id),
                      label: locale === 'mr' ? (mode.modeNameMr || mode.modeNameEn) : mode.modeNameEn,
                    })),
                  ]}
                  selectSize="sm"
                  ariaLabel={t('paymentSettlement.fields.paymentMode')}
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold text-slate-700">
                  {t('paymentSettlement.fields.bank')}
                </Label>
                <Select
                  value={approveBankId ? String(approveBankId) : ''}
                  onChange={(_, value) => setApproveBankId(value ? Number(value) : undefined)}
                  options={[
                    { value: '', label: t('paymentSettlement.fields.selectBank') },
                    ...banks.map((bank) => ({
                      value: String(bank.id),
                      label: `${bank.bankName}${bank.branchName ? ` (${bank.branchName})` : ''}`,
                    })),
                  ]}
                  selectSize="sm"
                  ariaLabel={t('paymentSettlement.fields.bank')}
                  className="w-full"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">
                {t('paymentSettlement.fields.clearanceDate')} *
              </Label>
              <DateInput
                value={clearanceDate}
                onValueChange={setClearanceDate}
                required
                displayFormat="DD-MM-YYYY"
                className="w-full !rounded-xl !py-2 !text-xs focus:!border-emerald-600 focus:!ring-1 focus:!ring-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">
                {t('paymentSettlement.fields.bankRef')}
              </Label>
              <Input
                type="text"
                placeholder={t('paymentSettlement.fields.bankRefPlaceholder')}
                value={bankRefNo}
                onChange={(e) => setBankRefNo(e.target.value)}
                className="w-full !rounded-xl !py-2 !text-xs focus:!border-emerald-600 focus:!ring-1 focus:!ring-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">
                {t('paymentSettlement.fields.remarks')}
              </Label>
              <TextArea
                rows={2}
                placeholder={t('paymentSettlement.fields.remarksPlaceholder')}
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                className="w-full !rounded-xl !p-2.5 !text-xs focus:!border-emerald-600 focus:!ring-1 focus:!ring-emerald-600"
              />
            </div>
          </div>

          <div className="rounded-xl bg-blue-50 p-2.5 text-[11px] text-blue-800 border border-blue-100 flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
            <span>
              {t('paymentSettlement.modals.approveSubtitle')}
            </span>
          </div>

          {/* Modal Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button
              type="button"
              onClick={() => setIsApproveOpen(false)}
              disabled={isSubmittingAction}
              variant="secondary"
              size="sm"
            >
              {t('paymentSettlement.buttons.close')}
            </Button>
            <Button
              type="button"
              onClick={handleConfirmApprove}
              disabled={isSubmittingAction}
              variant="success"
              size="sm"
              isLoading={isSubmittingAction}
            >
              {isSubmittingAction ? '...' : t('paymentSettlement.buttons.submit')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* 6. Disapprove / Bounce Modal */}
      <Modal
        open={isDisapproveOpen}
        onClose={() => setIsDisapproveOpen(false)}
        maxWidth="md"
        title={
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-700 text-white shadow-sm">
              <X className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {t('paymentSettlement.modals.bounceTitle')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('paymentSettlement.table.applicationNo')}: {selectedItem?.applicationNo}
              </p>
            </div>
          </div>
        }
      >
        <div className="space-y-4 pt-2 text-xs">
          <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 space-y-1.5 text-slate-700">
            <div className="flex justify-between">
              <span className="text-slate-500">{t('paymentSettlement.table.instrument')}:</span>
              <span className="font-mono font-bold text-slate-900">{selectedItem?.instrumentNo || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t('paymentSettlement.table.bank')}:</span>
              <span className="font-semibold">{selectedItem?.bankName || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t('paymentSettlement.table.amount')}:</span>
              <span className="font-bold text-rose-700">{formatCurrency(selectedItem?.totalAmount || 0)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">
                {t('paymentSettlement.fields.bounceReason')} *
              </Label>
              <Select
                value={selectedBounceReason}
                onChange={(_, value) => setSelectedBounceReason(value)}
                options={bounceReasonsList.map((reason) => ({ value: reason, label: reason }))}
                selectSize="sm"
                ariaLabel={t('paymentSettlement.fields.bounceReason')}
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">
                {t('paymentSettlement.fields.penaltyAmount')}
              </Label>
              <Input
                type="number"
                min={0}
                value={bouncePenalty}
                onChange={(e) => setBouncePenalty(Number(e.target.value) || 0)}
                className="w-full !rounded-xl !py-2 !text-xs focus:!border-rose-600 focus:!ring-1 focus:!ring-rose-600"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">
                {t('paymentSettlement.fields.remarks')}
              </Label>
              <TextArea
                rows={2}
                placeholder={t('paymentSettlement.fields.remarksPlaceholder')}
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                className="w-full !rounded-xl !p-2.5 !text-xs focus:!border-rose-600 focus:!ring-1 focus:!ring-rose-600"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button
              type="button"
              onClick={() => setIsDisapproveOpen(false)}
              disabled={isSubmittingAction}
              variant="secondary"
              size="sm"
            >
              {t('paymentSettlement.buttons.close')}
            </Button>
            <Button
              type="button"
              onClick={handleConfirmDisapprove}
              disabled={isSubmittingAction}
              variant="danger"
              size="sm"
              isLoading={isSubmittingAction}
            >
              {isSubmittingAction ? '...' : t('paymentSettlement.buttons.submit')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* 7. Cancel Receipt & Reversal Modal */}
      <Modal
        open={isCancelOpen}
        onClose={() => setIsCancelOpen(false)}
        maxWidth="md"
        title={
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-800 text-white shadow-sm">
              <Ban className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {t('paymentSettlement.modals.cancelTitle')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('paymentSettlement.table.receiptNo')}: {selectedItem?.receiptNo}
              </p>
            </div>
          </div>
        }
      >
        <div className="space-y-4 pt-2 text-xs">
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-1.5 text-slate-700">
            <div className="flex items-center gap-2 text-rose-800 font-bold">
              <AlertOctagon className="h-4 w-4 shrink-0 text-rose-700" />
              <span>{t('paymentSettlement.messages.confirmCancel')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 text-xs border-t border-rose-200/60 mt-2">
              <div>
                <span className="text-slate-500 block text-[11px]">{t('paymentSettlement.table.applicationNo')}:</span>
                <span className="font-mono font-bold text-slate-900">{selectedItem?.applicationNo}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">{t('paymentSettlement.table.amount')}:</span>
                <span className="font-black text-rose-800">{formatCurrency(selectedItem?.totalAmount || 0)}</span>
              </div>
            </div>
          </div>

          {(selectedItem?.paymentMode?.toUpperCase() === 'CASH' || selectedItem?.paymentMode === 'रोख') && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-800">
                <AlertOctagon className="h-4 w-4 shrink-0 text-amber-700" />
                <span>रोख (Cash) पावती रद्द करण्याची सूचना</span>
              </div>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                सदर पावती रद्द केल्यास अर्ज पुन्हा <strong>&quot;Payment Pending&quot;</strong> स्थितीवर जाईल. नागरिकाकडून घेतलेली रोख रक्कम नियमानुसार परत केल्याची नोंद शेऱ्यामध्ये नमूद करावी.
              </p>
            </div>
          )}

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">
                {t('paymentSettlement.fields.cancellationReason')} *
              </Label>
              <TextArea
                rows={3}
                placeholder={t('paymentSettlement.fields.cancellationReasonPlaceholder')}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full !rounded-xl !p-2.5 !text-xs focus:!border-rose-600 focus:!ring-1 focus:!ring-rose-600"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">
                {t('paymentSettlement.fields.cancelledBy')}
              </Label>
              <Input
                type="text"
                value={cancelledByOfficer}
                onChange={(e) => setCancelledByOfficer(e.target.value)}
                className="w-full !rounded-xl !py-2 !text-xs focus:!border-rose-600 focus:!ring-1 focus:!ring-rose-600"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button
              type="button"
              onClick={() => setIsCancelOpen(false)}
              disabled={isSubmittingAction}
              variant="secondary"
              size="sm"
            >
              {t('paymentSettlement.buttons.close')}
            </Button>
            <Button
              type="button"
              onClick={handleConfirmCancel}
              disabled={isSubmittingAction}
              variant="danger"
              size="sm"
              isLoading={isSubmittingAction}
            >
              {isSubmittingAction ? '...' : t('paymentSettlement.buttons.submit')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* 8. Bulk Bank Scroll Upload Modal */}
      <Modal
        open={isBulkOpen}
        onClose={() => setIsBulkOpen(false)}
        maxWidth="lg"
        title={
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#173B73] text-white shadow-sm">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {t('paymentSettlement.modals.uploadTitle')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('paymentSettlement.modals.uploadSubtitle')}
              </p>
            </div>
          </div>
        }
      >
        <div className="space-y-4 pt-2 text-xs">
          <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <FileSpreadsheet className="mx-auto h-10 w-10 text-emerald-600" />
            <div className="mt-2 text-xs font-semibold text-slate-700">
              {bulkFile ? bulkFile.name : t('paymentSettlement.fields.excelFile')}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              InstrumentNo, BankName, Amount, ClearanceDate, BankRefNo
            </p>

            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#173B73] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#122e5a]">
              <span>{t('paymentSettlement.buttons.bulkUpload')}</span>
              <input
                type="file"
                accept=".xlsx, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setBulkFile(e.target.files[0]);
                  }
                }}
              />
            </label>
          </div>

          {bulkResult && (
            <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
              <h4 className="font-bold text-slate-800 text-xs">Upload Summary:</h4>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="bg-slate-50 p-2 rounded-lg">
                  <div className="text-slate-400 text-[10px]">Total Rows</div>
                  <div className="font-bold text-slate-800">{bulkResult.totalRows}</div>
                </div>
                <div className="bg-emerald-50 p-2 rounded-lg">
                  <div className="text-emerald-700 text-[10px]">Processed</div>
                  <div className="font-bold text-emerald-700">{bulkResult.processedCount}</div>
                </div>
                <div className="bg-blue-50 p-2 rounded-lg">
                  <div className="text-blue-700 text-[10px]">Success</div>
                  <div className="font-bold text-blue-700">{bulkResult.successCount}</div>
                </div>
                <div className="bg-rose-50 p-2 rounded-lg">
                  <div className="text-rose-700 text-[10px]">Failed</div>
                  <div className="font-bold text-rose-700">{bulkResult.failureCount}</div>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button
              type="button"
              onClick={() => setIsBulkOpen(false)}
              disabled={isUploading}
              variant="secondary"
              size="sm"
            >
              {t('paymentSettlement.buttons.close')}
            </Button>
            <Button
              type="button"
              onClick={handleBulkUpload}
              disabled={!bulkFile || isUploading}
              size="sm"
              isLoading={isUploading}
              className="!bg-[#173B73] hover:!bg-[#122e5a]"
            >
              {isUploading ? '...' : t('paymentSettlement.buttons.uploadAndProcess')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* 9. Official Citizen Payment Receipt Modal */}
      {receiptModalData && (
        <PaymentReceiptModal
          receipt={receiptModalData}
          onClose={() => setReceiptModalData(null)}
        />
      )}

      {/* 10. Cancellation Audit Trail Modal */}
      <Modal
        open={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        maxWidth="lg"
        title={
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#173B73]" />
            <span className="font-bold text-slate-900">{t('paymentSettlement.modals.auditTitle')}</span>
          </div>
        }
      >
        <div className="space-y-4 pt-2 text-xs">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                  <th className="py-2.5 px-3">Date & Time</th>
                  <th className="py-2.5 px-3">Cancelled By</th>
                  <th className="py-2.5 px-3">Receipt No</th>
                  <th className="py-2.5 px-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingLogs ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      Loading audit logs...
                    </td>
                  </tr>
                ) : auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      No cancellation logs found for this transaction.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono text-slate-600">
                        {new Date(log.cancelledDate).toLocaleString(displayLocale)}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800">
                        {log.cancelledByName || log.cancelledBy || 'Officer'}
                      </td>
                      <td className="py-2 px-3 font-mono text-rose-700 font-bold">
                        {log.receiptNumber}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {log.cancellationReason}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-200">
            <Button
              type="button"
              onClick={() => setIsAuditModalOpen(false)}
              variant="secondary"
              size="sm"
            >
              {t('paymentSettlement.buttons.close')}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default RtsPaymentSettlementDashboard;
