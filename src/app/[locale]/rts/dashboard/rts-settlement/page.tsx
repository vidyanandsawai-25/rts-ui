import RtsPaymentSettlementDashboard, {
  type SettlementRouteFilters,
} from '@/components/modules/rts/dashboard/RtsPaymentSettlementDashboard';
import { getSettlementInitialDataAction } from './actions';

type QueryValue = string | string[] | undefined;
type SearchParams = Record<string, QueryValue>;

const SETTLEMENT_TABS = new Set([
  'PENDING_CLEARANCE',
  'ONLINE',
  'SUCCESS',
  'BOUNCED',
  'CANCELLED',
  'ALL',
]);

function readQuery(query: SearchParams, key: string): string | undefined {
  const value = query[key];
  return Array.isArray(value) ? value[0] : value;
}

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function isoDate(value: string | undefined): string {
  const date = value?.trim() ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';

  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
    ? date
    : '';
}

function settlementSortBy(value: string | undefined): 'BaseAmount' | 'TotalAmount' | 'ReceiptDate' | 'CreatedDate' | undefined {
  return value === 'BaseAmount' || value === 'TotalAmount' || value === 'ReceiptDate' || value === 'CreatedDate'
    ? value
    : undefined;
}

function settlementSortOrder(value: string | undefined): 'asc' | 'desc' {
  return value?.toLowerCase() === 'desc' ? 'desc' : 'asc';
}

function settlementFiltersFromQuery(query: SearchParams): SettlementRouteFilters {
  const requestedTab = readQuery(query, 'tab')?.trim().toUpperCase() ?? '';
  // Preserve older bookmarked URLs that used PENDING for the online tab.
  const normalizedTab = requestedTab === 'PENDING' ? 'ONLINE' : requestedTab;
  const selectedMode = readQuery(query, 'mode')?.trim().toUpperCase() ?? 'ALL';
  const selectedStatus = readQuery(query, 'status')?.trim().toUpperCase() ?? 'ALL';
  const selectedBank = (readQuery(query, 'bank') ?? '').trim().slice(0, 200);

  return {
    tab: SETTLEMENT_TABS.has(normalizedTab) ? normalizedTab : 'PENDING_CLEARANCE',
    // The backend recognizes ONLINE as the aggregate online-reconciliation
    // filter. It is not a value in the payment-status master.
    mode: normalizedTab === 'ONLINE' ? 'ONLINE' : (selectedMode || 'ALL'),
    status: selectedStatus || 'ALL',
    bank: selectedBank || 'ALL',
    search: (readQuery(query, 'search') ?? '').trim().slice(0, 200),
    fromDate: isoDate(readQuery(query, 'fromDate')),
    toDate: isoDate(readQuery(query, 'toDate')),
    sortBy: settlementSortBy(readQuery(query, 'sortBy')),
    sortOrder: settlementSortOrder(readQuery(query, 'sortOrder')),
    clearedToday: readQuery(query, 'clearedToday') === '1',
    pageNumber: positiveInteger(readQuery(query, 'pageNumber'), 1),
    pageSize: positiveInteger(readQuery(query, 'pageSize'), 10),
  };
}

export default async function RtsPaymentSettlementPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const filters = settlementFiltersFromQuery(query);

  const initialData = await getSettlementInitialDataAction({
    pageNumber: filters.pageNumber,
    pageSize: filters.pageSize,
    // Online reconciliation is selected by the API's special payment-mode
    // query (`ONLINE`), not by a payment-status code.
    statusCode: filters.tab === 'ALL' || filters.tab === 'ONLINE'
      ? (filters.status === 'ALL' ? undefined : filters.status)
      : filters.tab,
    paymentMode: filters.mode === 'ALL' ? undefined : filters.mode,
    bankName: filters.bank === 'ALL' ? undefined : filters.bank,
    searchText: filters.search || undefined,
    fromDate: filters.fromDate || undefined,
    toDate: filters.toDate || undefined,
    sortBy: filters.sortBy,
    sortOrder: filters.sortBy ? filters.sortOrder : undefined,
  });

  return (
    <div className="w-full">
      <RtsPaymentSettlementDashboard
        locale={locale}
        initialFilters={filters}
        initialPayments={initialData.payments}
        initialStats={initialData.stats}
        initialBanks={initialData.banks}
        initialPaymentModes={initialData.paymentModes}
        initialPaymentStatuses={initialData.paymentStatuses}
      />
    </div>
  );
}
