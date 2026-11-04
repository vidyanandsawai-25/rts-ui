import RtsReportsCenterDashboard from '@/components/modules/rts/reports/RtsReportsCenterDashboard';
import {
  getRtsReportsPageDataAction,
  type RtsReportDomain,
  type RtsReportsQuery,
} from './actions';

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const DEFAULT_QUERY: RtsReportsQuery = {
  domain: 'COLLECTIONS',
  pageNumber: 1,
  pageSize: 25,
};

const REPORT_DOMAINS: readonly RtsReportDomain[] = [
  'COLLECTIONS',
  'APPLICATIONS',
  'SLA_COMPLIANCE',
  'APPEALS',
  'SETTLEMENT',
  'DEPARTMENT_SUMMARY',
];

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function validNumber(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function parseQuery(searchParams: Record<string, string | string[] | undefined>): RtsReportsQuery {
  const tab = firstValue(searchParams.tab);
  const status = firstValue(searchParams.status);
  const domain = REPORT_DOMAINS.includes(tab as RtsReportDomain)
    ? (tab as RtsReportDomain)
    : DEFAULT_QUERY.domain;
  const pageSize = validNumber(firstValue(searchParams.pageSize));

  return {
    domain,
    departmentId: validNumber(firstValue(searchParams.departmentId)),
    serviceId: validNumber(firstValue(searchParams.serviceId)),
    // `SUCCESS` is the persisted payment status. Preserve compatibility with
    // older report URLs that used the presentation label's former `CLEARED` value.
    status: status === 'CLEARED' ? 'SUCCESS' : status || undefined,
    mode: firstValue(searchParams.mode) || undefined,
    bankId: firstValue(searchParams.bankId) || undefined,
    sla: firstValue(searchParams.sla) || undefined,
    search: firstValue(searchParams.search) || undefined,
    datePreset: firstValue(searchParams.datePreset) || undefined,
    fromDate: firstValue(searchParams.fromDate) || undefined,
    toDate: firstValue(searchParams.toDate) || undefined,
    pageNumber: validNumber(firstValue(searchParams.pageNumber)) ?? DEFAULT_QUERY.pageNumber,
    pageSize: pageSize && [10, 25, 50, 100].includes(pageSize) ? pageSize : DEFAULT_QUERY.pageSize,
  };
}

export default async function RtsReportsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const query = parseQuery(await searchParams);
  const initialData = await getRtsReportsPageDataAction(query);

  return (
    <div className="w-full">
      <RtsReportsCenterDashboard locale={locale} initialQuery={query} initialData={initialData} />
    </div>
  );
}
