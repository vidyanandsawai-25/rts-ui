import RtsAppealsDashboard from '@/components/modules/rts/appeal/RtsAppealsDashboard';
import {
  getAppealDashboardCardsAction,
  getAppealDashboardGridAction,
} from './actions';

type QueryValue = string | string[] | undefined;
type SearchParams = Record<string, QueryValue>;

const PAGE_SIZE = 10;
const APPEAL_STATUSES = new Set(['Pending', 'Approved', 'Rejected', 'Returned', 'Delayed']);

function readQuery(query: SearchParams, key: string): string | undefined {
  const value = query[key];
  return Array.isArray(value) ? value[0] : value;
}

function getPositivePage(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export default async function RtsAppealsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const searchTerm = readQuery(query, 'search')?.trim() ?? '';
  const requestedStatus = readQuery(query, 'status')?.trim();
  const appealStatus = requestedStatus && APPEAL_STATUSES.has(requestedStatus)
    ? requestedStatus
    : undefined;
  const requestedLevel = readQuery(query, 'tier')?.trim();
  const appealLevel = requestedLevel === '1' || requestedLevel === '2'
    ? Number(requestedLevel)
    : undefined;
  const pageNumber = getPositivePage(readQuery(query, 'pageNumber'));

  const [cards, grid] = await Promise.all([
    getAppealDashboardCardsAction(),
    getAppealDashboardGridAction({
      searchTerm: searchTerm || undefined,
      appealStatus,
      appealLevel,
      pageNumber,
      pageSize: PAGE_SIZE,
      sortBy: 'CreatedDate',
      sortOrder: 'desc',
    }),
  ]);

  return (
    <div className="w-full">
      <RtsAppealsDashboard
        locale={locale}
        cards={cards}
        grid={grid}
        filters={{
          search: searchTerm,
          status: appealStatus ?? 'All',
          tier: appealLevel === undefined ? '' : String(appealLevel),
        }}
      />
    </div>
  );
}
