'use client';

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { GitMerge, ListOrdered, Trash2, UserRoundCog } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AddButton, Button, CancelButton, Card, Drawer, Input, SaveButton, Select, StatusBadge, TextArea, ToggleSwitch } from '@/components/common';
import type { StageConfigItem, WorkflowItem, RtsWorkflowsConfigProps } from './RtsWorkflowsConfig';

const actionPermissions = [
  { field: 'canVerifyDocument', label: 'verifyDocs' },
  { field: 'canEdit', label: 'canEdit' },
  { field: 'canPay', label: 'canPay' },
  { field: 'canApprove', label: 'approve' },
  { field: 'canReturn', label: 'canReturn' },
  { field: 'canReject', label: 'reject' },
  { field: 'canUploadDocument', label: 'uploadDocs' },
] as const;

const viewPermissions = [
  { field: 'canViewNoteSheet', label: 'canViewNoteSheet' },
  { field: 'canIssueCertificate', label: 'canIssueCertificate' },
] as const;

function StageConfigCard({
  stage,
  onChange,
  onRemove,
  onManageUsers,
  onSaveStage,
  canSaveStage,
  savingStage,
}: {
  stage: StageConfigItem;
  onChange: (stage: StageConfigItem) => void;
  onRemove: () => void;
  onManageUsers: () => void;
  onSaveStage: () => void;
  canSaveStage: boolean;
  savingStage: boolean;
}) {
  const t = useTranslations('rts.workflowMaster');
  return (
    <Card padding="sm" className="rounded-xl border-slate-200 shadow-sm">
      <div className="mb-3 flex flex-col gap-2 border-b border-slate-100 pb-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-1">
          <h4 className="text-xs font-bold text-blue-950">
            {t('stageNumber', { order: stage.stageOrder })}
          </h4>
          <StatusBadge
            variant="info"
            label={t('assignedUsers', { count: stage.userAllocationCount ?? 0 })}
            className="whitespace-nowrap px-2 py-0.5 text-[11px] shadow-none"
          />
        </div>
        <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto">
          {!stage.id && canSaveStage && (
            <Button
              type="button"
              onClick={onSaveStage}
              disabled={savingStage}
              className="rounded-md border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-40"
            >
              {t('saveStage')}
            </Button>
          )}
          <Button
            onClick={onManageUsers}
            disabled={!stage.id || savingStage}
            title={stage.id ? t('manageStageUsers') : t('saveStageBeforeUsers')}
            icon={UserRoundCog}
            size="xs"
            variant="secondary"
            aria-label={t('manageStageUsers')}
            className="flex items-center gap-1 whitespace-nowrap rounded-md border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
            // className="flex items-center gap-1 whitespace-nowrap rounded-md border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {/* <UserRoundCog className="h-3.5 w-3.5" aria-hidden="true" /> */}
            {t('manageStageUsers')}
          </Button>
          <Button
            onClick={onRemove}
            disabled={savingStage}
            aria-label={t('removeStage')}
            title={t('removeStage')}
            size="xs"
            icon={Trash2}
            variant="outline"
            className="flex items-center gap-1 whitespace-nowrap border-red-400 mb-1 px-2 text-xs font-semibold text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
          />
        </div>
      </div>
      {!stage.id && <p className="mb-3 text-[11px] text-slate-500">{t('saveStageBeforeUsers')}</p>}
      {!stage.id && canSaveStage && <p className="mb-3 text-[11px] text-amber-700">{t('stageSaveNotice')}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          label={t('stageNameLabel')}
          value={stage.stageName}
          onChange={(event) => onChange({ ...stage, stageName: event.target.value })}
          fullWidth
          className="h-9 text-xs"
        />
        <Input
          label={t('slaDaysLabel')}
          type="number"
          min={1}
          value={stage.slaDays}
          onChange={(event) => onChange({ ...stage, slaDays: Number(event.target.value) })}
          fullWidth
          className="h-9 text-xs"
        />
      </div>
      <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/40 p-2 [&>div]:justify-between [&_span]:!text-xs">
        <ToggleSwitch
          checked={stage.isFinalStage}
          onChange={(checked) => onChange({ ...stage, isFinalStage: checked })}
          label={t('finalStage')}
          showPopup={false}
        />
      </div>
      <div className="mt-4">
        <h5 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-600">
          {t('approvalActionConfig')}
        </h5>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {actionPermissions.map((permission) => (
            <div
              key={permission.field}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 [&>div]:justify-between [&_span]:!text-[11px]"
            >
              <ToggleSwitch
                checked={Boolean(stage[permission.field])}
                onChange={(checked) => onChange({ ...stage, [permission.field]: checked })}
                label={t(permission.label)}
                showPopup={false}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4">
        <h5 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-600">
          {t('viewIssueConfig')}
        </h5>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {viewPermissions.map((permission) => (
            <div
              key={permission.field}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 [&>div]:justify-between [&_span]:!text-[11px]"
            >
              <ToggleSwitch
                checked={stage[permission.field]}
                onChange={(checked) => onChange({ ...stage, [permission.field]: checked })}
                label={t(permission.label)}
                showPopup={false}
              />
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

interface Props {
  isDrawerOpen: boolean; closeDrawer: () => void;
  editingWorkflow: WorkflowItem | null; isPending: boolean; savingStage: boolean; hasChanges: boolean;
  stagesLoading: boolean; stagesError: string; handleSubmit: (event: React.FormEvent) => void;
  data: RtsWorkflowsConfigProps['data']; locale: string;
  formDepartmentId: string; formServices: RtsWorkflowsConfigProps['data']['services'];
  formServiceId: string; formFlowName: string; formIsActive: boolean;
  setFormDepartmentId: React.Dispatch<React.SetStateAction<string>>;
  setFormServiceId: React.Dispatch<React.SetStateAction<string>>;
  setFormFlowName: React.Dispatch<React.SetStateAction<string>>;
  setFormIsActive: React.Dispatch<React.SetStateAction<boolean>>;
  openOrderDrawer: () => void; handleAddStage: (name: string, sla: number) => Promise<boolean>; stages: StageConfigItem[];
  requestRemoveStage: (index: number) => void; openStageUsersDrawer: (stage: StageConfigItem) => void;
  handleSaveStage: (stage: StageConfigItem, index: number) => Promise<void>;
  setStages: React.Dispatch<React.SetStateAction<StageConfigItem[]>>;
}

export default function WorkflowStageDrawer({
  isDrawerOpen,
  closeDrawer,
  editingWorkflow,
  isPending,
  hasChanges,
  savingStage,
  stagesLoading,
  stagesError,
  handleSubmit,
  data,
  locale,
  formDepartmentId,
  formServices,
  formServiceId,
  formFlowName,
  formIsActive,
  setFormDepartmentId,
  setFormServiceId,
  setFormFlowName,
  setFormIsActive,
  openOrderDrawer,
  handleAddStage,
  stages,
  requestRemoveStage,
  openStageUsersDrawer,
  handleSaveStage,
  setStages
}: Props) {
  const t = useTranslations('rts');
  const [addOpen, setAddOpen] = useState(false);
  const [stageName, setStageName] = useState('');
  const [slaDays, setSlaDays] = useState('3');
  const [newStageIndex, setNewStageIndex] = useState<number | null>(null);
  const newStageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (newStageIndex === null || stages.length <= newStageIndex || !newStageRef.current) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    newStageRef.current.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    const timer = window.setTimeout(() => setNewStageIndex(null), 3000);
    return () => window.clearTimeout(timer);
  }, [newStageIndex, stages.length]);
  return (
      <Drawer
        open={isDrawerOpen}
        onClose={closeDrawer}
        title={editingWorkflow ? t('workflowMaster.editTitle') : t('workflowMaster.createTitle')}
        width="md"
        className="max-w-[96vw]"
        hideHeader
        bodyClassName="relative overflow-hidden"
        footer={
          <>
            <CancelButton type="button" size="sm" onClick={closeDrawer} label={t('workflowMaster.cancel')} />
            <SaveButton
              type="submit"
              form="rts-workflow-form"
              size="sm"
              disabled={isPending || savingStage || stagesLoading || Boolean(stagesError) || !hasChanges}
              isLoading={isPending}
              label={editingWorkflow ? t('workflowMaster.update') : t('workflowMaster.save')}
            />
          </>
        }
      >
        <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-slate-50/60">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-blue-200 bg-[#143d7d] px-5 py-3 text-white shadow-sm">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/30 bg-white/10">
                <GitMerge className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold tracking-tight">
                  {editingWorkflow
                    ? t('workflowMaster.editTitle')
                    : t('workflowMaster.createTitle')}
                </h2>
                <p className="truncate text-[11px] font-medium text-blue-100">
                  {t('workflowMaster.drawerSubtitle')}
                </p>
              </div>
            </div>
          </header>

          <form
            id="rts-workflow-form"
            onSubmit={handleSubmit}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto p-2"
          >
            <Card padding="sm" className="rounded-2xl border-slate-200 p-4 shadow-sm">
              <h3 className="mb-4 border-b border-slate-100 pb-3 text-sm font-extrabold text-blue-950">
                {t('workflowMaster.workflowDetails')}
              </h3>
              <div className="grid gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    {t('workflowMaster.departmentLabel')}
                  </label>
                  <Select
                    value={formDepartmentId}
                    selectSize="sm"
                    ariaLabel={t('workflowMaster.departmentLabel')}
                    options={[
                      { label: t('workflowMaster.chooseDepartment'), value: '' },
                      ...data.departments.map((department) => ({
                        label:
                          locale === 'mr'
                            ? department.nameLocal || department.name
                            : department.name,
                        value: department.id,
                      })),
                    ]}
                    onChange={(_, value) => {
                      setFormDepartmentId(value);
                      setFormServiceId('');
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    {t('workflowMaster.rtsServiceLabel')}
                  </label>
                  <Select
                    value={formServiceId}
                    selectSize="sm"
                    disabled={!formDepartmentId}
                    ariaLabel={t('workflowMaster.rtsServiceLabel')}
                    options={[
                      { label: t('workflowMaster.chooseService'), value: '' },
                      ...formServices.map((service) => ({
                        label: locale === 'mr' ? service.nameLocal || service.name : service.name,
                        value: service.id,
                      })),
                    ]}
                    onChange={(_, value) => {
                      setFormServiceId(value);
                    }}
                  />
                </div>
                <TextArea
                  label={t('workflowMaster.flowNameLabel')}
                  rows={2}
                  maxLength={200}
                  placeholder={t('workflowMaster.flowNamePh')}
                  value={formFlowName}
                  onChange={(event) => setFormFlowName(event.target.value)}
                  className="min-h-20 resize-none text-sm"
                  required
                />
                <div className="flex items-center rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-3 [&>div]:w-full [&>div]:justify-between">
                  <ToggleSwitch
                    checked={formIsActive}
                    onChange={setFormIsActive}
                    label={t('workflowMaster.isActiveLabel')}
                    activeLabel={t('workflowMaster.active')}
                    inactiveLabel={t('workflowMaster.inactive')}
                    showPopup={false}
                  />
                </div>
              </div>
            </Card>

            <Card
              padding="sm"
              className="min-w-0 space-y-3 rounded-2xl border-slate-200 bg-slate-50/70 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <h3 className="text-sm font-extrabold text-blue-950">
                  {t('workflowMaster.pipelineTitle')}
                </h3>
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={openOrderDrawer} disabled={savingStage || stagesLoading || Boolean(stagesError) || stages.length < 2}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-40">
                    <ListOrdered className="h-4 w-4" aria-hidden="true" />
                    {t('workflowMaster.changeStageOrder')}
                  </button>
                  <div className="relative">
                  <AddButton
                    type="button"
                    onClick={() => { setStageName(''); setSlaDays('3'); setAddOpen(true); }}
                    disabled={savingStage || stagesLoading || Boolean(stagesError) || isPending}
                    size="xs"
                    label={t('workflowMaster.addStage')}
                  />
                  {addOpen && (
                    <div role="dialog" aria-label={t('workflowMaster.addStage')} className="absolute right-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-3rem))] space-y-3 rounded-xl border border-blue-200 bg-white p-4 shadow-xl" onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); if (event.key === 'Escape' && !savingStage) setAddOpen(false); }}>
                      <h4 className="text-sm font-bold text-blue-950">{t('workflowMaster.addStage')}</h4>
                      <Input label={t('workflowMaster.stageNameLabel')} value={stageName} maxLength={100} onChange={(event) => setStageName(event.target.value)} disabled={savingStage} fullWidth />
                      <Input label={t('workflowMaster.slaDaysLabel')} type="number" min={1} value={slaDays} onChange={(event) => setSlaDays(event.target.value)} disabled={savingStage} fullWidth />
                      {editingWorkflow && <p className="text-xs text-amber-700">{t('workflowMaster.stageSaveNotice')}</p>}
                      <div className="flex justify-end gap-2">
                        <CancelButton type="button" onClick={() => setAddOpen(false)} disabled={savingStage} label={t('workflowMaster.cancel')} />
                        <AddButton type="button" disabled={savingStage || !stageName.trim() || !Number.isInteger(Number(slaDays)) || Number(slaDays) < 1} onClick={() => { const nextIndex = stages.length; void handleAddStage(stageName, Number(slaDays)).then((success) => { if (success) { setAddOpen(false); setNewStageIndex(nextIndex); } }); }} label={t('workflowMaster.addStage')} />
                      </div>
                    </div>
                  )}
                  </div>
                </div>
              </div>
              {stagesError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                >
                  {stagesError}
                </p>
              )}
              {stagesLoading && (
                <p className="text-xs text-slate-500">{t('workflowMaster.loadingStages')}</p>
              )}
              {!stagesLoading &&
                stages.map((stage, index) => (
                  <div key={stage.id ?? `new-${index}`} ref={index === newStageIndex ? newStageRef : undefined} className={`relative rounded-xl pl-9 transition-shadow duration-300 ${index === newStageIndex ? 'ring-2 ring-blue-400 ring-offset-2' : ''}`}>
                    {index < stages.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-[-0.75rem] left-[0.72rem] -mt-4 mb-[-0.4rem] top-7 w-px bg-blue-200"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-4 z-10 flex size-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white ring-4 ring-slate-50"
                    >
                      {stage.stageOrder}
                    </span>
                    <StageConfigCard
                      stage={stage}
                      onRemove={() => requestRemoveStage(index)}
                      onManageUsers={() => openStageUsersDrawer(stage)}
                      onSaveStage={() => void handleSaveStage(stage, index)}
                      canSaveStage={Boolean(editingWorkflow)}
                      savingStage={savingStage}
                      onChange={(updated) =>
                        setStages((previous) =>
                          previous.map((item, itemIndex) => (itemIndex === index ? updated : item))
                        )
                      }
                    />
                  </div>
                ))}
            </Card>
          </form>
        </div>
      </Drawer>

  );
}
