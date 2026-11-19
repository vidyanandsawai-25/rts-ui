'use client';

import { ArrowDown, ArrowUp, ListOrdered, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { CancelButton, Card, Drawer, SaveButton } from '@/components/common';
import type { StageConfigItem } from './RtsWorkflowsConfig';

interface Props {
  open: boolean;
  stages: StageConfigItem[];
  onMove: (index: number, direction: -1 | 1) => void;
  onClose: () => void;
  onApply: () => void;
}

export default function WorkflowStageOrderDrawer({ open, stages, onMove, onClose, onApply }: Props) {
  const t = useTranslations('rts.workflowMaster');

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="md"
      className="max-w-[94vw]"
      hideHeader
      zIndex={150}
      bodyClassName="relative overflow-hidden"
      footer={
        <>
          <CancelButton type="button" onClick={onClose} label={t('cancel')} />
          <SaveButton type="button" onClick={onApply} label={t('applyStageOrder')} />
        </>
      }
    >
      <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-slate-50/70">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-blue-200 bg-[#143d7d] px-5 py-3 text-white shadow-sm">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/30 bg-white/10">
              <ListOrdered className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="drawer-title" className="text-sm font-extrabold tracking-tight">{t('changeStageOrder')}</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={t('close')} className="rounded-lg p-2 text-blue-100 transition hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <Card padding="sm" className="rounded-2xl border-slate-200 p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-blue-950">{t('pipelineTitle')}</h3>
                <p className="mt-1 text-[11px] text-slate-500">{t('stageOrderHelp')}</p>
              </div>
              <span className="shrink-0 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">
                {t('stageCount', { count: stages.length })}
              </span>
            </div>
            <ol className="mt-3 space-y-2">
              {stages.map((stage, index) => {
                const name = stage.stageName.trim() || t('stageNumber', { order: index + 1 });
                return (
                  <li key={stage.id ?? `new-${stage.stageOrder}`} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
                    <span className="w-6 shrink-0 text-center text-xs font-bold text-blue-700">{index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold text-slate-800">{name}</p>
                      {stage.isFinalStage && <span className="text-[11px] font-medium text-amber-700">{t('finalStage')}</span>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="inline-flex overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
                        <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label={t('moveStageUp', { stage: name })} className="border-r border-slate-200 p-2 text-slate-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-300">
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => onMove(index, 1)} disabled={index === stages.length - 1} aria-label={t('moveStageDown', { stage: name })} className="p-2 text-slate-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-300">
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <span className="whitespace-nowrap rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-700">{t('stageNumber', { order: index + 1 })}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      </div>
    </Drawer>
  );
}
