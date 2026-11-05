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
