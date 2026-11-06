'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Scale,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  AlertTriangle,
  Gavel,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  RTSAppealDashboardCardsCountDto,
  RTSAppealDashboardDetailsDto,
  RTSAppealProcessDetailsDto,
} from '@/types/rts/appeal.types';
import {
  getAppealProcessDetailsAction,
} from '@/app/[locale]/rts/appeals/actions';
import {
  Badge,
  Button,
  Card,
  MasterTable,
  SearchInput,
  Select,
  ViewButton,
} from '@/components/common';
import type { Column } from '@/components/common/MasterTable';
import RtsAppealProcessDrawer from './RtsAppealProcessDrawer';

interface RtsAppealsDashboardProps {
  locale: string;
  cards: RTSAppealDashboardCardsCountDto;
  grid: {
    items: RTSAppealDashboardDetailsDto[];
    totalCount: number;
    pageNumber: number;
    pageSize: number;
    totalPages?: number;
  };
  filters: {
    search: string;
    status: string;
    tier: string;
  };
}

type AppealGridRow = RTSAppealDashboardDetailsDto & Record<string, unknown>;

export default function RtsAppealsDashboard({
  locale,
  cards,
  grid,
  filters,
}: RtsAppealsDashboardProps) {
  const isMr = locale === 'mr';
  const isHi = locale === 'hi';
  const pathname = usePathname();
  const router = useRouter();

  // Search is kept local only while typing. Every applied filter is URL-backed.
  const [searchTerm, setSearchTerm] = useState(filters.search);

  // Drawer states
  const [appealDetails, setAppealDetails] = useState<RTSAppealProcessDetailsDto | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const statusFilter = filters.status;
  const levelFilter = filters.tier ? Number(filters.tier) : undefined;
  const { items: gridItems, totalCount, pageNumber, pageSize } = grid;

  // ── Translations ───────────────────────────────────────────────────────────
  const t = useMemo(() => ({
    title: isMr ? 'अपील व्यवस्थापन केंद्र' : isHi ? 'अपील प्रबंधन केंद्र' : 'Appeals Management Center',
    subtitle: isMr
      ? 'महाराष्ट्र लोकसेवा हक्क अधिनियम २०१५ (MRTSA) अंतर्गत प्रथम व द्वितीय अपीलीय सुनावणी'
      : isHi
      ? 'महाराष्ट्र लोक सेवा अधिकार अधिनियम २०१५ अंतर्गत प्रथम व द्वितीय अपीलीय सुनवाई'
      : 'First & Second Appellate Adjudication under Maharashtra Right to Public Services Act (MRTSA 2015)',
    refresh: isMr ? 'ताजे करा' : isHi ? 'ताजा करें' : 'Refresh',
    searchPlaceholder: isMr
      ? 'अपील क्र., अर्ज क्र., नाव किंवा मोबाईलने शोधा...'
      : isHi
      ? 'अपील क्र., आवेदन क्र., नाम या मोबाइल से खोजें...'
      : 'Search by Appeal No, Application No, Name, or Mobile...',
    allStatuses: isMr ? 'सर्व स्थिती' : isHi ? 'सभी स्थितियाँ' : 'All Statuses',
    pending: isMr ? 'प्रलंबित' : isHi ? 'लंबित' : 'Pending',
    approved: isMr ? 'मंजूर' : isHi ? 'स्वीकृत' : 'Approved',
    rejected: isMr ? 'नामंजूर' : isHi ? 'खारिज' : 'Rejected',
    returned: isMr ? 'परत पाठवले' : isHi ? 'वापस भेजा गया' : 'Returned',
    allLevels: isMr ? 'सर्व अपीले (स्तर)' : isHi ? 'सभी स्तर' : 'All Tiers',
    firstLevel: isMr ? '१ ली अपील (प्रथम स्तर)' : isHi ? '१ ली अपील (प्रथम स्तर)' : '1st Appeal Tier',
    secondLevel: isMr ? '२ री अपील (द्वितीय स्तर)' : isHi ? '२ री अपील (द्वितीय स्तर)' : '2nd Appeal Tier',
    colAppealNo: isMr ? 'अपील क्रमांक' : isHi ? 'अपील क्रमांक' : 'Appeal No',
    colAppNo: isMr ? 'मूळ अर्ज क्रमांक' : isHi ? 'मूल आवेदन क्र.' : 'Original App No',
    colApplicant: isMr ? 'अर्जदाराचे नाव' : isHi ? 'आवेदक का नाम' : 'Applicant Name',
    colService: isMr ? 'लोकसेवा' : isHi ? 'लोक सेवा' : 'RTS Service',
    colLevel: isMr ? 'अपील स्तर' : isHi ? 'अपील स्तर' : 'Tier',
    colGround: isMr ? 'तक्रार प्रकार' : isHi ? 'शिकायत का आधार' : 'Statutory Ground',
    colDate: isMr ? 'दाखल दिनांक' : isHi ? 'दाखिल तिथि' : 'Filing Date',
    colStatus: isMr ? 'स्थिती' : isHi ? 'स्थिति' : 'Status',
    colActions: isMr ? 'कार्यवाही' : isHi ? 'कार्यवाही' : 'Action',
    reviewBtn: isMr ? 'तपासा व निर्णय घ्या' : isHi ? 'जांच व निर्णय' : 'Review & Adjudicate',
    noRecords: isMr ? 'कोणतेही अपील आढळले नाही' : isHi ? 'कोई अपील नहीं मिली' : 'No appeal records found',
    showing: isMr ? 'दर्शवित आहे' : isHi ? 'दिखा रहा है' : 'Showing',
    of: isMr ? 'पैकी' : isHi ? 'में से' : 'of',
  }), [isHi, isMr]);

  const updateUrl = useCallback((changes: Partial<{
    search: string;
    status: string;
    tier: string;
    pageNumber: string;
  }>) => {
    const next = {
      search: filters.search,
      status: filters.status,
      tier: filters.tier,
      pageNumber: String(grid.pageNumber),
      ...changes,
    };
    const params = new URLSearchParams(window.location.search);
    ['search', 'status', 'tier', 'pageNumber'].forEach((key) => params.delete(key));

    if (next.search.trim()) params.set('search', next.search.trim());
    if (next.status !== 'All') params.set('status', next.status);
    if (next.tier) params.set('tier', next.tier);
    if (next.pageNumber !== '1') params.set('pageNumber', next.pageNumber);

    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  }, [filters, grid.pageNumber, pathname, router]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setSearchTerm(filters.search);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [filters.search]);

  useEffect(() => {
    if (searchTerm === filters.search) return;
    const timeoutId = window.setTimeout(() => {
      updateUrl({ search: searchTerm, pageNumber: '1' });
    }, 400);
    return () => window.clearTimeout(timeoutId);
  }, [filters.search, searchTerm, updateUrl]);

  const handleRefresh = useCallback(() => {
    router.refresh();
    toast.success(isMr ? 'डेटा ताजा केला गेला' : 'Data refreshed');
  }, [isMr, router]);

  // ── Open Drawer ────────────────────────────────────────────────────────────
  const handleOpenAppealDetails = async (appealId: number) => {
    setIsDrawerOpen(true);
    setIsLoadingDetails(true);
    try {
      const details = await getAppealProcessDetailsAction(appealId);
      setAppealDetails(details);
    } catch {
      toast.error(isMr ? 'तपशील लोड करण्यात त्रुटी आली' : 'Failed to load appeal details');
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleCardFilterClick = (statusKey: string, levelVal?: number) => {
    updateUrl({
      status: statusKey,
      tier: levelVal ? String(levelVal) : '',
      pageNumber: '1',
    });
  };

  // ── Metric Cards Config ────────────────────────────────────────────────────
  const getPercentage = (value: number) =>
    cards.totalAppeals > 0 ? Math.round((value / cards.totalAppeals) * 100) : 0;

  const metricCards = [
    {
      id: 'total',
      label: isMr ? 'एकूण अपीले' : isHi ? 'कुल अपीलें' : 'Total Appeals',
      count: cards.totalAppeals,
      icon: <Scale className="size-5" strokeWidth={2.5} />,
      borderClassName: 'border-l-[#2563EB]',
      valueClassName: 'text-slate-900',
      iconClassName: 'border-blue-100 bg-blue-50 text-[#2563EB]',
      activeBorder: 'border-blue-600 ring-2 ring-blue-500/20',
      onClick: () => handleCardFilterClick('All', undefined),
      isActive: statusFilter === 'All' && levelFilter === undefined,
    },
    {
      id: 'pending',
      label: isMr ? 'सुनावणी प्रलंबित' : isHi ? 'सुनवाई लंबित' : 'Pending Adjudication',
      count: cards.pendingAppeals,
      percentage: getPercentage(cards.pendingAppeals),
      icon: <Clock className="size-5" strokeWidth={2.5} />,
      borderClassName: 'border-l-[#F59E0B]',
      valueClassName: 'text-[#F59E0B]',
      iconClassName: 'border-amber-100 bg-amber-50 text-[#F59E0B]',
      activeBorder: 'border-amber-600 ring-2 ring-amber-500/20',
      onClick: () => handleCardFilterClick('Pending', undefined),
      isActive: statusFilter === 'Pending',
    },
    {
      id: 'approved',
      label: isMr ? 'मंजूर अपीले' : isHi ? 'स्वीकृत अपीलें' : 'Allowed / Relief',
      count: cards.approvedAppeals,
      percentage: getPercentage(cards.approvedAppeals),
      icon: <CheckCircle2 className="size-5" strokeWidth={2.5} />,
      borderClassName: 'border-l-[#10B981]',
      valueClassName: 'text-[#10B981]',
      iconClassName: 'border-emerald-100 bg-emerald-50 text-[#10B981]',
      activeBorder: 'border-emerald-600 ring-2 ring-emerald-500/20',
      onClick: () => handleCardFilterClick('Approved', undefined),
      isActive: statusFilter === 'Approved',
    },
    {
      id: 'rejected',
      label: isMr ? 'नामंजूर अपीले' : isHi ? 'खारिज अपीलें' : 'Dismissed / Rejected',
      count: cards.rejectedAppeals,
      percentage: getPercentage(cards.rejectedAppeals),
      icon: <XCircle className="size-5" strokeWidth={2.5} />,
      borderClassName: 'border-l-[#EF4444]',
      valueClassName: 'text-[#EF4444]',
      iconClassName: 'border-rose-100 bg-rose-50 text-[#EF4444]',
      activeBorder: 'border-rose-600 ring-2 ring-rose-500/20',
      onClick: () => handleCardFilterClick('Rejected', undefined),
      isActive: statusFilter === 'Rejected',
    },
    {
      id: 'returned',
      label: isMr ? 'पुनर्तपासणीस परत' : isHi ? 'पुनर्विचार हेतु वापस' : 'Returned for Re-check',
      count: cards.returnedAppeals,
      percentage: getPercentage(cards.returnedAppeals),
      icon: <RotateCcw className="size-5" strokeWidth={2.5} />,
      borderClassName: 'border-l-violet-500',
      valueClassName: 'text-violet-600',
      iconClassName: 'border-violet-100 bg-violet-50 text-violet-600',
      activeBorder: 'border-indigo-600 ring-2 ring-indigo-500/20',
      onClick: () => handleCardFilterClick('Returned', undefined),
      isActive: statusFilter === 'Returned',
    },
    {
      id: 'first',
      label: isMr ? '१ ली अपीले' : isHi ? '१ ली अपीलें' : '1st Appeals',
      count: cards.firstAppeals,
      percentage: getPercentage(cards.firstAppeals),
      icon: <Layers className="size-5" strokeWidth={2.5} />,
      borderClassName: 'border-l-cyan-500',
      valueClassName: 'text-cyan-600',
      iconClassName: 'border-cyan-100 bg-cyan-50 text-cyan-600',
      activeBorder: 'border-cyan-600 ring-2 ring-cyan-500/20',
      onClick: () => handleCardFilterClick('All', 1),
      isActive: levelFilter === 1,
    },
    {
      id: 'second',
      label: isMr ? '२ री अपीले' : isHi ? '२ री अपीलें' : '2nd Appeals',
      count: cards.secondAppeals,
      percentage: getPercentage(cards.secondAppeals),
      icon: <Gavel className="size-5" strokeWidth={2.5} />,
      borderClassName: 'border-l-purple-500',
      valueClassName: 'text-purple-600',
      iconClassName: 'border-purple-100 bg-purple-50 text-purple-600',
      activeBorder: 'border-purple-600 ring-2 ring-purple-500/20',
      onClick: () => handleCardFilterClick('All', 2),
      isActive: levelFilter === 2,
    },
    {
      id: 'delayed',
      label: isMr ? 'विलंब माफी अर्ज' : isHi ? 'विलंब माफी आवेदन' : 'Delayed / Condonation',
      count: cards.delayedAppeals,
      percentage: getPercentage(cards.delayedAppeals),
      icon: <AlertTriangle className="size-5" strokeWidth={2.5} />,
      borderClassName: 'border-l-orange-500',
      valueClassName: 'text-orange-600',
      iconClassName: 'border-orange-100 bg-orange-50 text-orange-600',
      activeBorder: 'border-orange-600 ring-2 ring-orange-500/20',
      onClick: () => handleCardFilterClick('Delayed', undefined),
      isActive: statusFilter === 'Delayed',
    },
  ];

  const totalPages = grid.totalPages ?? Math.max(1, Math.ceil(totalCount / pageSize));
  const statusOptions = [
    { value: 'All', label: t.allStatuses },
    { value: 'Pending', label: t.pending },
    { value: 'Approved', label: t.approved },
    { value: 'Rejected', label: t.rejected },
    { value: 'Returned', label: t.returned },
  ];
  const tierOptions = [
    { value: '', label: t.allLevels },
    { value: '1', label: t.firstLevel },
    { value: '2', label: t.secondLevel },
  ];

  const renderAppealStatus = useCallback((status?: string) => {
    switch (status?.toLowerCase()) {
      case 'approved':
      case 'allowed':
        return <Badge variant="success" size="sm" icon={CheckCircle2} className="border border-emerald-200">{t.approved}</Badge>;
      case 'rejected':
      case 'dismissed':
        return <Badge variant="destructive" size="sm" icon={XCircle} className="border border-rose-200">{t.rejected}</Badge>;
      case 'returned':
        return <Badge variant="info" size="sm" icon={RotateCcw} className="border border-blue-200 bg-blue-50 text-blue-800">{t.returned}</Badge>;
      default:
        return <Badge variant="warning" size="sm" icon={Clock} className="border border-amber-200">{t.pending}</Badge>;
    }
  }, [t]);

  const columns = useMemo<Column<AppealGridRow>[]>(() => [
    {
      key: 'appealNo',
      label: t.colAppealNo,
      width: '145px',
      render: (_value, item) => (
        <span className="font-mono text-xs font-bold text-[#0f3b78]">{item.appealNo || '-'}</span>
      ),
    },
    {
      key: 'applicationNo',
      label: t.colAppNo,
      width: '145px',
      render: (_value, item) => <span className="font-mono text-xs text-slate-700">{item.applicationNo || '-'}</span>,
    },
    {
      key: 'applicantName',
      label: t.colApplicant,
      width: '180px',
      render: (_value, item) => (
        <div className="min-w-0">
          <span className="block font-semibold text-slate-800">{item.applicantName || '-'}</span>
          {(item.mobileNumber || (item as { applicantMobile?: string }).applicantMobile || (item as { applicantMobileNo?: string }).applicantMobileNo) && (
            <span className="block text-[10px] text-slate-400">
              {item.mobileNumber || (item as { applicantMobile?: string }).applicantMobile || (item as { applicantMobileNo?: string }).applicantMobileNo}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'serviceName',
      label: t.colService,
      width: '210px',
      render: (_value, item) => (
        <div className="min-w-0 max-w-[200px]">
          <span className="block truncate font-medium text-slate-800" title={item.serviceName}>{item.serviceName || '-'}</span>
          {item.departmentName && <span className="block truncate text-[10px] text-slate-400">{item.departmentName}</span>}
        </div>
      ),
    },
    {
      key: 'appealLevel',
      label: t.colLevel,
      width: '115px',
      align: 'center',
      render: (_value, item) => (
        <Badge
          variant={item.appealLevel === 2 ? 'info' : 'default'}
          size="sm"
          className={item.appealLevel === 2 ? 'border border-purple-200 bg-purple-50 text-purple-800' : 'border border-cyan-200 bg-cyan-50 text-cyan-800'}
        >
          {(item as { appealLevelLabel?: string }).appealLevelLabel || item.appealLevelDisplay || (item.appealLevel === 2 ? '2nd' : '1st')}
        </Badge>
      ),
    },
    {
      key: 'appealTypeName',
      label: t.colGround,
      width: '170px',
      render: (_value, item) => (
        <div className="flex flex-wrap items-center gap-1">
          <span>{item.appealTypeName || '-'}</span>
          {(item.isDelayed || (item as { filingCategory?: string }).filingCategory === 'Delayed') && (
            <Badge variant="warning" size="sm" className="border border-orange-200 bg-orange-50 text-orange-800">
              {isMr ? 'विलंबित' : 'Delayed'}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'filingDate',
      label: t.colDate,
      width: '120px',
      render: (_value, item) => <span className="text-xs text-slate-600">{item.filingDate ? new Date(item.filingDate).toLocaleDateString(locale === 'mr' ? 'mr-IN' : locale === 'hi' ? 'hi-IN' : 'en-IN') : '-'}</span>,
    },
    {
      key: 'appealStatus',
      label: t.colStatus,
      width: '130px',
      align: 'center',
      render: (_value, item) => renderAppealStatus(item.appealStatus),
    },
  ], [isMr, locale, renderAppealStatus, t]);

  return (
    <div className="w-full space-y-4">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <Card padding="sm" className="rounded-2xl border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-800">{t.title}</h1>
              <p className="mt-0.5 text-[13px] text-slate-500">{t.subtitle}</p>
            </div>
          </div>

        </div>
      </Card>

      {/* ── KPI Metric Cards Grid ───────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8">
        {metricCards.map((card) => (
          <Card
            key={card.id}
            padding="none"
            className={`relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md border-l-[4px] ${card.borderClassName} ${card.isActive ? card.activeBorder : ''}`}
          >
            <button
              type="button"
              onClick={card.onClick}
              className="flex w-full items-center justify-between px-3.5 py-4 text-left"
            >
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-500" title={card.label}>{card.label}</span>
                <div className="mt-2.5 flex items-baseline gap-1">
                  <span className={`text-xl font-extrabold leading-none ${card.valueClassName}`}>{card.count}</span>
                  {card.percentage !== undefined && (
                    <span className="text-[13px] font-bold text-slate-400">({card.percentage}%)</span>
                  )}
                </div>
              </div>
              <div className={`flex size-9 shrink-0 items-center justify-center rounded-xl border ${card.iconClassName}`}>{card.icon}</div>
            </button>
          </Card>
        ))}
      </div>

      {/* ── Appeals Data Grid ───────────────────────────────────────────────── */}
      <Card padding="none" className="overflow-hidden rounded-2xl border-slate-200 bg-white shadow-sm">
        <div className="flex min-w-0 flex-col gap-4 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="shrink-0">
            <h2 className="flex items-center gap-2 text-md font-bold text-[#183B6B]">
              <Scale className="h-4.5 w-4.5 text-[#183B6B]" />
              {isMr ? 'अपील सूची' : isHi ? 'अपील सूची' : 'Appeals List'}
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#183B6B]">
                {totalCount}
              </span>
            </h2>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
              {isMr ? 'स्थिती, स्तर किंवा अपील तपशीलानुसार सूची तपासा.' : isHi ? 'स्थिति, स्तर या अपील विवरण के अनुसार सूची देखें।' : 'Review appeals by status, tier, or appeal details.'}
            </p>
          </div>

          <div className="flex min-w-0 flex-1 flex-wrap items-end justify-start gap-2 lg:justify-end">
            <div className="w-full sm:w-44 lg:w-52">
              <SearchInput
                value={searchTerm}
                onChange={(value) => {
                  setSearchTerm(value);
                }}
                placeholder={t.searchPlaceholder}
                className="mb-0 w-full"
                inputClassName="h-9 text-xs font-medium"
                ariaLabel={t.searchPlaceholder}
              />
            </div>
            <div className="w-full sm:w-36 lg:w-40">
              <Select
                selectSize="sm"
                options={statusOptions}
                value={statusFilter}
                ariaLabel={t.allStatuses}
                onChange={(_, value) => updateUrl({ status: value, pageNumber: '1' })}
              />
            </div>
            <div className="w-full sm:w-36 lg:w-40">
              <Select
                selectSize="sm"
                options={tierOptions}
                value={levelFilter === undefined ? '' : String(levelFilter)}
                ariaLabel={t.allLevels}
                onChange={(_, value) => updateUrl({ tier: value, pageNumber: '1' })}
              />
            </div>
            {(searchTerm || statusFilter !== 'All' || levelFilter !== undefined) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchTerm('');
                  updateUrl({ search: '', status: 'All', tier: '', pageNumber: '1' });
                }}
              >
                {isMr ? 'पुसा' : isHi ? 'रीसेट' : 'Clear filters'}
              </Button>
            )}
          </div>
        </div>
        <MasterTable<AppealGridRow>
          columns={columns}
          data={gridItems as AppealGridRow[]}
          loading={false}
          loadingText={isMr ? 'डेटा लोड होत आहे...' : isHi ? 'अपील लोड हो रही हैं...' : 'Loading appeals...'}
          emptyText={t.noRecords}
          getRowKey={(row) => row.id}
          renderActions={(row) => (
            <div className="flex justify-center">
              <ViewButton
                size="xs"
                className="rounded-full px-3 text-xs font-semibold"
                onClick={() => handleOpenAppealDetails(row.id)}
                aria-label={`${t.reviewBtn}: ${row.appealNo}`}
                title={t.reviewBtn}
              >
                {t.reviewBtn}
              </ViewButton>
            </div>
          )}
          actionLabel={t.colActions}
          actionHeaderAlign="center"
          actionCellAlign="center"
          pageNumber={pageNumber}
          pageSize={pageSize}
          totalCount={totalCount}
          totalPages={totalPages}
          onPageChange={(nextPageNumber) => updateUrl({ pageNumber: String(nextPageNumber) })}
          paginationConfig={{ enabled: true, showPageSizeSelector: false }}
          maxBodyHeightClassName="min-h-[220px] max-h-auto"
          containerClassName="gap-0 [&>div]:!border-0 [&>div]:!shadow-none [&>div]:!rounded-none"
          theadClassName="!bg-[#143D7D] [&_tr]:!bg-[#143D7D] [&_th]:!bg-[#143D7D] [&_th]:!text-white [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-xs [&_th]:border-none"
          tableClassName="[&_tbody_tr]:hover:bg-blue-50 [&_tbody_tr]:h-[64px] [&_tbody_td]:py-3 [&_tbody_td]:text-sm [&_tbody_td]:align-middle [&_tbody_td[colspan]]:h-[160px] [&_tbody_td[colspan]]:align-middle [&_thead_tr]:border-none [&_tbody_tr]:border-b [&_tbody_tr]:border-slate-100"
          footerLeftContent={<span className="text-[12px] text-slate-400">{t.showing} {gridItems.length} {t.of} {totalCount}</span>}
          footerClassName="!border-slate-100 !bg-white !shadow-none"
        />
      </Card>

      {/* ── Adjudication Drawer ─────────────────────────────────────────────── */}
      <RtsAppealProcessDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        appealDetails={appealDetails}
        isLoading={isLoadingDetails}
        onActionSuccess={handleRefresh}
        locale={locale}
      />
    </div>
  );
}
