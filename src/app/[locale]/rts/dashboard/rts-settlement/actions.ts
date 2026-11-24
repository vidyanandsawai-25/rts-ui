'use server';

import { cookies } from 'next/headers';

import {
  getBanks,
  getClearanceStats,
  getPaymentModes,
  getPaymentStatusOptions,
  getPendingClearancePayments,
  type PagedItemsResult,
  type PendingClearanceItem,
  type PendingClearanceQuery,
  type PendingClearanceStats,
  type RTSBankLookup,
  type RTSPaymentModeLookup,
  type RTSPaymentStatusLookup,
} from '@/lib/api/rts/rtspayment.service';
import { getUserIdFromCookies } from '@/lib/utils/cookie';

export interface SettlementInitialData {
  payments: PagedItemsResult<PendingClearanceItem>;
  stats: PendingClearanceStats;
  banks: RTSBankLookup[];
  paymentModes: RTSPaymentModeLookup[];
  paymentStatuses: RTSPaymentStatusLookup[];
}

export interface SettlementExportFilters {
  tab: string;
  mode: string;
  status: string;
  bank: string;
  search: string;
  fromDate: string;
  toDate: string;
  sortBy?: 'BaseAmount' | 'TotalAmount' | 'ReceiptDate' | 'CreatedDate';
  sortOrder?: 'asc' | 'desc';
}

export type SettlementExportResult =
  | { success: true; items: PendingClearanceItem[] }
  | { success: false; error: string };

const EMPTY_STATS: PendingClearanceStats = {
  totalPendingDdCheque: 0,
  totalSettlementCount: 0,
  totalPendingOnline: 0,
  totalCleared: 0,
  totalClearedToday: 0,
  totalBounced: 0,
  totalCancelled: 0,
  totalClearedAmountToday: 0,
};

function emptyPayments(query: PendingClearanceQuery): PagedItemsResult<PendingClearanceItem> {
  return {
    items: [],
    totalCount: 0,
    pageNumber: query.pageNumber ?? 1,
    pageSize: query.pageSize ?? 10,
    totalPages: 1,
  };
}

function buildSettlementExportQuery(
  filters: SettlementExportFilters,
  userId: number,
  pageNumber: number,
  pageSize: number,
): PendingClearanceQuery {
  const tab = filters.tab.trim().toUpperCase();
  const selectedMode = filters.mode.trim().toUpperCase();
  const selectedStatus = filters.status.trim().toUpperCase();
  const isStatusOwningTab = ['PENDING_CLEARANCE', 'SUCCESS', 'BOUNCED', 'CANCELLED'].includes(tab);

  return {
    userId,
    pageNumber,
    pageSize,
    statusCode: isStatusOwningTab
      ? tab
      : selectedStatus !== 'ALL'
        ? selectedStatus
        : undefined,
    paymentMode: tab === 'ONLINE'
      ? selectedMode === 'ALL' ? 'ONLINE' : selectedMode
      : selectedMode !== 'ALL'
        ? selectedMode
        : undefined,
    bankName: filters.bank.trim() && filters.bank.trim().toUpperCase() !== 'ALL'
      ? filters.bank.trim()
      : undefined,
    searchText: filters.search.trim() || undefined,
    fromDate: filters.fromDate.trim() || undefined,
    toDate: filters.toDate.trim() || undefined,
    sortBy: filters.sortBy,
    sortOrder: filters.sortBy ? filters.sortOrder : undefined,
  };
}

/**
 * Retrieves every payment matching the settlement filters for export. The
 * payment API is paged, so exports fetch 100 records per request in bounded
 * batches instead of relying on an unsupported oversized page request.
 */
export async function getAllSettlementPaymentsForExportAction(
  filters: SettlementExportFilters,
): Promise<SettlementExportResult> {
  const cookieStore = await cookies();
  const currentUserId = getUserIdFromCookies(cookieStore);
  if (!currentUserId) {
    return { success: false, error: 'Unable to determine the current user for export.' };
  }

  const exportPageSize = 100;

  try {
    const firstPage = await getPendingClearancePayments(
      buildSettlementExportQuery(filters, currentUserId, 1, exportPageSize),
    );
    const totalCount = firstPage.totalCount ?? firstPage.items.length;
    const totalPages = Math.max(
      1,
      firstPage.totalPages || Math.ceil(totalCount / exportPageSize),
    );
    const allItems = [...firstPage.items];

    for (let firstPageInBatch = 2; firstPageInBatch <= totalPages; firstPageInBatch += 4) {
      const pageNumbers = Array.from(
        { length: Math.min(4, totalPages - firstPageInBatch + 1) },
        (_, index) => firstPageInBatch + index,
      );
      const pages = await Promise.all(
        pageNumbers.map((pageNumber) =>
          getPendingClearancePayments(
            buildSettlementExportQuery(filters, currentUserId, pageNumber, exportPageSize),
          ),
        ),
      );
      allItems.push(...pages.flatMap((page) => page.items));
    }

    if (allItems.length !== totalCount) {
      return {
        success: false,
        error: 'Payment records changed while the export was being prepared. Please try again.',
      };
    }

    return { success: true, items: allItems };
  } catch (error) {
    console.error('Unable to retrieve all settlement payments for export:', error);
    return { success: false, error: 'Unable to retrieve all matching payment records for export.' };
  }
}

/**
 * Server-side snapshot used by the settlement route's initial render and every
 * URL-driven refresh. Individual lookup failures do not prevent the grid from
 * rendering with the data that was successfully retrieved.
 */
export async function getSettlementInitialDataAction(
  query: PendingClearanceQuery,
): Promise<SettlementInitialData> {
  const cookieStore = await cookies();
  const currentUserId = getUserIdFromCookies(cookieStore);
  const paymentQuery = currentUserId ? { ...query, userId: currentUserId } : null;

  const [payments, stats, banks, paymentModes, paymentStatuses] = await Promise.allSettled([
    paymentQuery
      ? getPendingClearancePayments(paymentQuery)
      : Promise.resolve(emptyPayments(query)),
    currentUserId
      ? getClearanceStats(currentUserId)
      : Promise.resolve(EMPTY_STATS),
    getBanks(),
    getPaymentModes(),
    getPaymentStatusOptions(),
  ]);

  return {
    payments: payments.status === 'fulfilled' ? payments.value : emptyPayments(query),
    stats: stats.status === 'fulfilled' ? stats.value : EMPTY_STATS,
    banks: banks.status === 'fulfilled' ? banks.value : [],
    paymentModes: paymentModes.status === 'fulfilled' ? paymentModes.value : [],
    paymentStatuses: paymentStatuses.status === 'fulfilled' ? paymentStatuses.value : [],
  };
}
