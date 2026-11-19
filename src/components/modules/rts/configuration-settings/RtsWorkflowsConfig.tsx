'use client';

import { useEffect, useState, useTransition } from 'react';
import { GitMerge, Search } from 'lucide-react';
import WorkflowStageDrawer from './WorkflowStageDrawer';
import WorkflowStageOrderDrawer from './WorkflowStageOrderDrawer';
import WorkflowStageOfficerEditor from './WorkflowStageOfficerEditor';
import { createWorkflowStageAction } from '@/app/[locale]/rts/configuration-settings/rts-workflows/actions';
import {
  AddButton,
  Card,
  EditButton,
  Input,
  MasterTable,
  Select,
  StatusBadge,
} from '@/components/common';
import { useConfirm } from '@/components/common/ConfirmProvider';
import type { Column } from '@/components/common/MasterTable';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  RTS_DASHBOARD_TABLE_CLASS,
  RTS_DASHBOARD_TABLE_CONTAINER_CLASS,
  RTS_DASHBOARD_TABLE_HEAD_CLASS,
} from '@/lib/utils/rts/dashboard-table-styles';
export interface WorkflowItem {
  id: number;
  serviceId: number;
  flowName: string;
  isActive: boolean;
  stagesCount?: number;
  [key: string]: unknown;
}

export interface StageConfigItem {
  id?: number;
  stageOrder: number;
  stageName: string;
  slaDays: number;
  canVerifyDocument: boolean;
  canEdit: boolean;
  canViewNoteSheet: boolean;
  canIssueCertificate: boolean;
  canViewCertificate: boolean;
  canApprove: boolean;
  canReject: boolean;
  canReturn: boolean;
  canPay: boolean;
  canUploadDocument?: boolean;
  isFinalStage: boolean;
  userAllocationCount?: number;
}

export interface RtsWorkflowsConfigProps {
  data: {
    workflows: WorkflowItem[];
    departments: { id: string; name: string; nameLocal?: string | null }[];
    services: { id: string; name: string; nameLocal?: string | null; departmentId: string }[];
  };
  locale: string;
  getStagesByApprovalFlowId?: (approvalFlowId: number) => Promise<StageConfigItem[]>;
  saveWorkflow?: (data: {
    workflowId?: number;
    originalStageIds?: number[];
    serviceId: number;
    flowName: string;
    isActive: boolean;
    stages: StageConfigItem[];
  }) => Promise<{ success: boolean; workflow?: WorkflowItem; error?: string }>;
  setWorkflowActive?: (
    id: number,
    isActive: boolean
  ) => Promise<{ success: boolean; isActive?: boolean; error?: string }>;
}

type WorkflowTableRow = Record<string, unknown> & WorkflowItem;

function stageValues(stages: StageConfigItem[]) {
  return stages.map(({ id, stageOrder, stageName, slaDays, canVerifyDocument, canEdit,
    canViewNoteSheet, canIssueCertificate, canViewCertificate, canApprove, canReject,
    canReturn, canPay, canUploadDocument, isFinalStage }) => ({
    id, stageOrder, stageName, slaDays, canVerifyDocument, canEdit, canViewNoteSheet,
    canIssueCertificate, canViewCertificate, canApprove, canReject, canReturn, canPay,
    canUploadDocument: Boolean(canUploadDocument), isFinalStage,
  }));
}

export default function RtsWorkflowsConfig({
  data,
  locale,
  getStagesByApprovalFlowId,
  saveWorkflow,
  setWorkflowActive,
}: RtsWorkflowsConfigProps) {
  const t = useTranslations('rts');
  const { confirm } = useConfirm();
  const [isPending, startTransition] = useTransition();
  const [savingStage, setSavingStage] = useState(false);
  const [orderDrawerOpen, setOrderDrawerOpen] = useState(false);
  const [orderedStages, setOrderedStages] = useState<StageConfigItem[]>([]);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [workflowsList, setWorkflowsList] = useState<WorkflowItem[]>(data.workflows);
  const [selectedDeptId, setSelectedDeptId] = useState<string>('All');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Drawer states
  const [editingWorkflow, setEditingWorkflow] = useState<WorkflowItem | null>(null);

  // Form states
  const [formDepartmentId, setFormDepartmentId] = useState<string>('');
  const [formServiceId, setFormServiceId] = useState<string>('');
  const [formFlowName, setFormFlowName] = useState<string>('');
  const [formIsActive, setFormIsActive] = useState<boolean>(false);
  const [stagesLoading, setStagesLoading] = useState(false);
  const [stagesError, setStagesError] = useState('');
  const [originalStageIds, setOriginalStageIds] = useState<number[]>([]);
  const [savedStages, setSavedStages] = useState<StageConfigItem[]>([]);

  // Stages for the active form
  const [stages, setStages] = useState<StageConfigItem[]>([
    {
      stageOrder: 1,
      stageName: 'Document Verification (Clerk)',
      slaDays: 2,
      canVerifyDocument: true,
      canEdit: false,
      canViewNoteSheet: false,
      canIssueCertificate: false,
      canViewCertificate: false,
      canApprove: false,
      canReject: false,
      canReturn: true,
      canPay: false,
      canUploadDocument: false,
      isFinalStage: false,
    },
    {
      stageOrder: 2,
      stageName: 'Final Approval (Senior Officer)',
      slaDays: 3,
      canVerifyDocument: false,
      canEdit: false,
      canViewNoteSheet: false,
      canIssueCertificate: false,
      canViewCertificate: false,
      canApprove: true,
      canReject: true,
      canReturn: true,
      canPay: false,
      canUploadDocument: false,
      isFinalStage: true,
    },
  ]);

  const filteredServicesForFilter = data.services.filter(
    (s) => selectedDeptId === 'All' || s.departmentId === selectedDeptId
  );
  const formServices = data.services.filter((service) => service.departmentId === formDepartmentId);

  const filteredWorkflows = workflowsList.filter((w) => {
    const serviceObj = data.services.find((s) => String(s.id) === String(w.serviceId));
    const deptMatch =
      selectedDeptId === 'All' || (serviceObj && serviceObj.departmentId === selectedDeptId);
    const serviceMatch = selectedServiceId === 'All' || String(w.serviceId) === selectedServiceId;
    const searchMatch = !searchTerm || w.flowName.toLowerCase().includes(searchTerm.toLowerCase());
    const statusMatch = selectedStatus === 'All' || w.isActive === (selectedStatus === 'Active');
    return deptMatch && serviceMatch && searchMatch && statusMatch;
  });

  const totalPages = Math.ceil(filteredWorkflows.length / pageSize) || 1;
  const paginatedWorkflows = filteredWorkflows.slice(
    (pageNumber - 1) * pageSize,
    pageNumber * pageSize
  );

  const drawerName = searchParams.get('drawer');
  const drawerMode = searchParams.get('mode');
  const workflowIdParam = searchParams.get('workflowId');
  const subDrawerName = searchParams.get('subDrawer');
  const stageIdParam = searchParams.get('stageId');
  const isDrawerOpen = drawerName === 'workflow-editor';
  const selectedStageId = Number(stageIdParam);
  const isStageUsersDrawerOpen =
    isDrawerOpen && subDrawerName === 'stage-users' && Number.isSafeInteger(selectedStageId);
  const updateDrawerRoute = (next: { mode?: 'create'; workflowId?: number } | null) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('drawer');
    params.delete('mode');
    params.delete('workflowId');
    params.delete('subDrawer');
    params.delete('stageId');

    if (next) {
      params.set('drawer', 'workflow-editor');
      if (next.mode) params.set('mode', next.mode);
      if (next.workflowId) params.set('workflowId', String(next.workflowId));
    }

    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  const closeDrawer = () => {
    if (savingStage) return;
    setOrderDrawerOpen(false);
    updateDrawerRoute(null);
  };

  const openOrderDrawer = () => {
    setOrderedStages([...stages]);
    setOrderDrawerOpen(true);
  };

  const moveStage = (index: number, direction: -1 | 1) => {
    setOrderedStages((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const openStageUsersDrawer = (stage: StageConfigItem) => {
    if (!editingWorkflow || !stage.id) {
      toast.error(t('workflowMaster.saveStageBeforeUsers'));
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    params.set('drawer', 'workflow-editor');
    params.set('workflowId', String(editingWorkflow.id));
    params.set('subDrawer', 'stage-users');
    params.set('stageId', String(stage.id));
    params.delete('mode');
    router.push(`${pathname}?${params.toString()}`);
  };

  const closeStageUsersDrawer = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('subDrawer');
    params.delete('stageId');
    router.push(`${pathname}?${params.toString()}`);
  };

  useEffect(() => {
    if (drawerName !== 'workflow-editor') {
      return;
    }

    if (drawerMode === 'create' && !workflowIdParam) {
      queueMicrotask(() => {
        setEditingWorkflow(null);
        setFormDepartmentId('');
        setFormServiceId('');
        setFormFlowName('');
        setFormIsActive(false);
        setStagesError('');
        setOriginalStageIds([]);
        setSavedStages([]);
        setStagesLoading(false);
        setStages([
          {
            stageOrder: 1,
            stageName: locale === 'mr' ? 'कागदपत्र पडताळणी' : 'Document Verification',
            slaDays: 2,
            canVerifyDocument: true,
            canEdit: false,
            canViewNoteSheet: false,
            canIssueCertificate: false,
            canViewCertificate: false,
            canApprove: false,
            canReject: false,
            canReturn: true,
            canPay: false,
            isFinalStage: false,
          },
          {
            stageOrder: 2,
            stageName: locale === 'mr' ? 'अंतिम मंजुरी' : 'Final Approval',
            slaDays: 3,
            canVerifyDocument: false,
            canEdit: false,
            canViewNoteSheet: false,
            canIssueCertificate: false,
            canViewCertificate: false,
            canApprove: true,
            canReject: true,
            canReturn: true,
            canPay: false,
            isFinalStage: true,
          },
        ]);
      });
      return;
    }

    const workflowId = Number(workflowIdParam);
    const workflow = workflowsList.find((item) => item.id === workflowId);
    if (!Number.isInteger(workflowId) || !workflow) {
      return;
    }

    queueMicrotask(() => {
      setEditingWorkflow(workflow);
      setFormDepartmentId(
        data.services.find((service) => Number(service.id) === workflow.serviceId)?.departmentId ||
          ''
      );
      setFormServiceId(String(workflow.serviceId));
      setFormFlowName(workflow.flowName);
      setFormIsActive(workflow.isActive);
    });

    if (!getStagesByApprovalFlowId) return;
    let current = true;
    queueMicrotask(() => {
      if (current) {
        setStagesLoading(true);
        setStagesError('');
      }
    });
    void getStagesByApprovalFlowId(workflow.id)
      .then((loadedStages) => {
        if (!current) return;
        setStages(loadedStages);
        setSavedStages(loadedStages);
        setOriginalStageIds(loadedStages.flatMap((stage) => stage.id ? [stage.id] : []));
        setStagesError('');
      })
      .catch((error) => {
        if (current)
          setStagesError(
            error instanceof Error ? error.message : 'Failed to load workflow stages.'
          );
      })
      .finally(() => {
        if (current) setStagesLoading(false);
      });
    return () => {
      current = false;
    };
  }, [
    data.services,
    drawerName,
    drawerMode,
    getStagesByApprovalFlowId,
    locale,
    workflowIdParam,
    workflowsList,
  ]);

  const handleOpenAddDrawer = () => {
    updateDrawerRoute({ mode: 'create' });
  };

  const handleOpenEditDrawer = (item: WorkflowItem) => {
    updateDrawerRoute({ workflowId: item.id });
  };

  const handleStatusChange = (item: WorkflowItem) => {
    if (!setWorkflowActive) return;
    startTransition(async () => {
      const result = await setWorkflowActive(item.id, !item.isActive);
      if (!result.success || result.isActive === undefined) {
        toast.error(result.error || t('workflowMaster.statusChangeFailed'));
        return;
      }
      setWorkflowsList((previous) =>
        previous.map((workflow) =>
          workflow.id === item.id ? { ...workflow, isActive: result.isActive! } : workflow
        )
      );
      toast.success(
        result.isActive ? t('workflowMaster.activated') : t('workflowMaster.deactivated')
      );
    });
  };

  const handleAddStage = async (stageName: string, slaDays: number): Promise<boolean> => {
    const stage: StageConfigItem = {
        stageOrder: stages.length + 1,
        stageName: stageName.trim(),
        slaDays,
        canVerifyDocument: false,
        canEdit: false,
        canViewNoteSheet: false,
        canIssueCertificate: false,
        canViewCertificate: false,
        canApprove: false,
        canReject: false,
        canReturn: false,
        canPay: false,
        canUploadDocument: false,
        isFinalStage: false,
    };
    if (!stage.stageName || !Number.isSafeInteger(slaDays) || slaDays < 1) {
      toast.error(t('workflowMaster.invalidStage'));
      return false;
    }
    if (!editingWorkflow) {
      setStages((previous) => [...previous, stage]);
      return true;
    }
    setSavingStage(true);
    try {
      const result = await createWorkflowStageAction(editingWorkflow.id, stage);
      if (!result.success || !result.stageId) {
        toast.error(result.error || t('workflowMaster.stageSaveFailed'));
        return false;
      }
      setStages((previous) => [...previous, { ...stage, id: result.stageId, userAllocationCount: 0 }]);
      setSavedStages((previous) => [...previous, { ...stage, id: result.stageId, userAllocationCount: 0 }]);
      setOriginalStageIds((previous) => [...previous, result.stageId!]);
      toast.success(t('workflowMaster.stageSaved'));
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('workflowMaster.stageSaveFailed'));
      return false;
    } finally {
      setSavingStage(false);
    }
  };

  const handleSaveStage = async (stage: StageConfigItem, index: number) => {
    if (!editingWorkflow || savingStage) return;
    if (!stage.stageName.trim() || !Number.isSafeInteger(stage.slaDays) || stage.slaDays < 1) {
      toast.error(t('workflowMaster.invalidStage'));
      return;
    }
    setSavingStage(true);
    try {
      const result = await createWorkflowStageAction(editingWorkflow.id, stage);
      if (!result.success || !result.stageId) {
        toast.error(result.error || t('workflowMaster.stageSaveFailed'));
        return;
      }
      setStages((previous) =>
        previous.map((item, itemIndex) =>
          itemIndex === index && !item.id ? { ...item, id: result.stageId, userAllocationCount: 0 } : item
        )
      );
      setSavedStages((previous) => [...previous, { ...stage, id: result.stageId }]);
      setOriginalStageIds((previous) => [...previous, result.stageId!]);
      toast.success(t('workflowMaster.stageSaved'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('workflowMaster.stageSaveFailed'));
    } finally {
      setSavingStage(false);
    }
  };

  const handleRemoveStage = (index: number) => {
    if (stages.length <= 1) {
      toast.error(t('workflowMaster.atLeastOneStageRequired'));
      return;
    }
    setStages((prev) =>
      prev.filter((_, i) => i !== index).map((s, idx) => ({ ...s, stageOrder: idx + 1 }))
    );
  };

  const requestRemoveStage = (index: number) => {
    const stage = stages[index];
    if (!stage) return;

    if (stages.length <= 1) {
      toast.error(t('workflowMaster.atLeastOneStageRequired'));
      return;
    }

    confirm({
      variant: 'delete',
      title: t('workflowMaster.removeStageConfirmationTitle'),
      description: t('workflowMaster.removeStageConfirmationDescription', {
        stage: stage.stageName || t('workflowMaster.stageNumber', { order: stage.stageOrder }),
      }),
      confirmText: t('workflowMaster.removeStage'),
      meta: { id: stage.id, name: stage.stageName },
      onConfirm: () => handleRemoveStage(index),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !formDepartmentId ||
      !formServiceId ||
      !formServices.some((service) => service.id === formServiceId)
    ) {
      toast.error(t('workflowMaster.chooseDepartmentAndService'));
      return;
    }
    if (!formFlowName.trim()) {
      toast.error(locale === 'mr' ? 'कार्यप्रवाहाचे नाव आवश्यक आहे.' : 'Flow name is required.');
      return;
    }
    if (stagesLoading || stagesError) {
      toast.error(stagesError || t('workflowMaster.loadStagesFailed'));
      return;
    }

    startTransition(async () => {
      try {
        if (saveWorkflow) {
          const res = await saveWorkflow({
            workflowId: editingWorkflow?.id,
            originalStageIds: editingWorkflow ? originalStageIds : undefined,
            serviceId: Number(formServiceId),
            flowName: formFlowName.trim(),
            isActive: formIsActive,
            stages,
          });
          if (res.success && res.workflow) {
            setWorkflowsList((prev) => [
              res.workflow!,
              ...prev.filter((w) => w.id !== res.workflow!.id),
            ]);
            toast.success(
              locale === 'mr'
                ? 'कार्यप्रवाह यशस्वीरित्या जतन केला.'
                : 'Workflow saved successfully.'
            );
            closeDrawer();
            return;
          } else if (!res.success) {
            toast.error(
              res.error ||
                (locale === 'mr'
                  ? 'कार्यप्रवाह जतन करण्यात त्रुटी आली.'
                  : 'Failed to save workflow.')
            );
            return;
          }
        }
        closeDrawer();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Error saving workflow');
      }
    });
  };

  const columns: Column<WorkflowTableRow>[] = [
    {
      key: 'id',
      label: t('workflowMaster.colSrNo'),
      width: '80px',
      align: 'center',
      render: (_, __, index) => (pageNumber - 1) * pageSize + index + 1,
    },
    {
      key: 'flowName',
      label: t('workflowMaster.colFlowName'),
      render: (_, row) => (
        <div>
          <div className="font-bold text-slate-800">{row.flowName}</div>
          <div className="text-[11px] font-medium text-slate-400">
            {t('workflowMaster.flowId', { id: row.id })}
          </div>
        </div>
      ),
    },
    {
      key: 'serviceId',
      label: t('workflowMaster.colService'),
      render: (_, row) => {
        const serviceObj = data.services.find((s) => String(s.id) === String(row.serviceId));
        const serviceName = serviceObj
          ? locale === 'mr'
            ? serviceObj.nameLocal || serviceObj.name
            : serviceObj.name
          : `Service #${row.serviceId}`;
        return (
          <span className="font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md text-xs">
            {serviceName}
          </span>
        );
      },
    },
    {
      key: 'isActive',
      label: t('workflowMaster.colStatus'),
      align: 'center',
      render: (_, row) => (
        <StatusBadge
          value={row.isActive}
          activeLabel={t('workflowMaster.active')}
          inactiveLabel={t('workflowMaster.inactive')}
          className="justify-center"
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Card className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
            <GitMerge className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">
              {t('workflowMaster.title')}
            </h1>
            <p className="text-xs text-slate-500">{t('workflowMaster.subtitle')}</p>
          </div>
        </div>
        <AddButton type="button" onClick={handleOpenAddDrawer} label={t('workflowMaster.addBtn')} />
      </Card>

      {/* Filter Bar */}
      <Card className="border border-slate-200 bg-white p-3 shadow-sm">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[#3d3d3d]">
              {t('workflowMaster.filterDept')}
            </label>
            <Select
              value={selectedDeptId}
              selectSize="sm"
              ariaLabel={t('workflowMaster.filterDept')}
              options={[
                { label: t('workflowMaster.allDepts'), value: 'All' },
                ...data.departments.map((department) => ({
                  label:
                    locale === 'mr' ? department.nameLocal || department.name : department.name,
                  value: department.id,
                })),
              ]}
              onChange={(_, value) => {
                setSelectedDeptId(value);
                setSelectedServiceId('All');
                setPageNumber(1);
              }}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[#3d3d3d]">
              {t('workflowMaster.filterStatus')}
            </label>
            <Select
              value={selectedStatus}
              selectSize="sm"
              ariaLabel={t('workflowMaster.filterStatus')}
              options={[
                { label: t('workflowMaster.allStatuses'), value: 'All' },
                { label: t('workflowMaster.active'), value: 'Active' },
                { label: t('workflowMaster.inactive'), value: 'Inactive' },
              ]}
              onChange={(_, value) => {
                setSelectedStatus(value as 'All' | 'Active' | 'Inactive');
                setPageNumber(1);
              }}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[#3d3d3d]">
              {t('workflowMaster.filterService')}
            </label>
            <Select
              value={selectedServiceId}
              selectSize="sm"
              ariaLabel={t('workflowMaster.filterService')}
              options={[
                { label: t('workflowMaster.allServices'), value: 'All' },
                ...filteredServicesForFilter.map((service) => ({
                  label: locale === 'mr' ? service.nameLocal || service.name : service.name,
                  value: service.id,
                })),
              ]}
              onChange={(_, value) => {
                setSelectedServiceId(value);
                setPageNumber(1);
              }}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[#3d3d3d]">
              {t('workflowMaster.searchLabel')}
            </label>
            <div className="relative">
              <Input
                type="text"
                placeholder={t('workflowMaster.searchPh')}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPageNumber(1);
                }}
                fullWidth
                className="h-8 py-1.5 pl-8 text-xs"
              />
              <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
            </div>
          </div>
        </div>
      </Card>

      {/* Workflows Table */}
      <MasterTable<WorkflowTableRow>
        columns={columns}
        data={paginatedWorkflows}
        loading={isPending}
        emptyText={t('workflowMaster.empty')}
        getRowKey={(row) => String(row.id)}
        renderActions={(row) => (
          <div className="flex items-center justify-center gap-2">
            <EditButton
              type="button"
              onClick={() => handleOpenEditDrawer(row)}
              title="Edit Workflow"
              aria-label="Edit Workflow"
            />
            <button
              type="button"
              onClick={() => handleStatusChange(row)}
              disabled={isPending}
              className="rounded-md border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
              title={row.isActive ? t('workflowMaster.deactivate') : t('workflowMaster.activate')}
            >
              {row.isActive ? t('workflowMaster.deactivate') : t('workflowMaster.activate')}
            </button>
          </div>
        )}
        actionLabel={t('workflowMaster.colActions')}
        pageNumber={pageNumber}
        pageSize={pageSize}
        totalCount={filteredWorkflows.length}
        totalPages={totalPages}
        onPageChange={setPageNumber}
        onPageSizeChange={setPageSize}
        paginationConfig={{
          enabled: true,
          showPageSizeSelector: true,
        }}
        pageSizeOptions={[5, 10, 20, 50]}
        maxBodyHeightClassName="min-h-[200px] max-h-auto"
        theadClassName={RTS_DASHBOARD_TABLE_HEAD_CLASS}
        tableClassName={RTS_DASHBOARD_TABLE_CLASS}
        containerClassName={RTS_DASHBOARD_TABLE_CONTAINER_CLASS}
        rowClassName={() => 'hover:bg-blue-50'}
      />

      {isDrawerOpen && <WorkflowStageDrawer
        isDrawerOpen={isDrawerOpen}
        closeDrawer={closeDrawer}
        editingWorkflow={editingWorkflow}
        isPending={isPending}
        hasChanges={!editingWorkflow ||
          formDepartmentId !== (data.services.find((service) => Number(service.id) === editingWorkflow.serviceId)?.departmentId || '') ||
          formServiceId !== String(editingWorkflow.serviceId) ||
          formFlowName !== editingWorkflow.flowName ||
          formIsActive !== editingWorkflow.isActive ||
          JSON.stringify(stageValues(stages)) !== JSON.stringify(stageValues(savedStages))}
        savingStage={savingStage}
        stagesLoading={stagesLoading}
        stagesError={stagesError}
        handleSubmit={handleSubmit}
        data={data}
        locale={locale}
        formDepartmentId={formDepartmentId}
        formServices={formServices}
        formServiceId={formServiceId}
        formFlowName={formFlowName}
        formIsActive={formIsActive}
        setFormDepartmentId={setFormDepartmentId}
        setFormServiceId={setFormServiceId}
        setFormFlowName={setFormFlowName}
        setFormIsActive={setFormIsActive}
        openOrderDrawer={openOrderDrawer}
        handleAddStage={handleAddStage}
        stages={stages}
        requestRemoveStage={requestRemoveStage}
        openStageUsersDrawer={openStageUsersDrawer}
        handleSaveStage={handleSaveStage}
        setStages={setStages}
      />}

      <WorkflowStageOrderDrawer
        open={isDrawerOpen && orderDrawerOpen}
        stages={orderedStages}
        onMove={moveStage}
        onClose={() => setOrderDrawerOpen(false)}
        onApply={() => {
          setStages(orderedStages.map((stage, index) => ({ ...stage, stageOrder: index + 1 })));
          setOrderDrawerOpen(false);
        }}
      />

      <WorkflowStageOfficerEditor
        open={isStageUsersDrawerOpen}
        workflowId={editingWorkflow?.id ?? null}
        stageId={isStageUsersDrawerOpen ? selectedStageId : null}
        onClose={closeStageUsersDrawer}
        onSaved={(stageId, userAllocationCount) =>
          setStages((previous) =>
            previous.map((stage) =>
              stage.id === stageId ? { ...stage, userAllocationCount } : stage
            )
          )
        }
      />
    </div>
  );
}
