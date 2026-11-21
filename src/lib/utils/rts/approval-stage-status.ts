import {
  Banknote,
  CheckCircle2,
  Clock,
  ClockFading,
  Certificate,
  XCircle,
  type LucideIcon,
  RotateCcwClock,
} from 'lucide-react';

export type ApprovalStageVisualState = 'completed' | 'current' | 'rejected' | 'returned' | 'pending';

export type ApprovalStageTone = 'success' | 'warning' | 'danger' | 'returned' | 'neutral';

export type ApprovalStageIconIntent =
  | 'pending-clearance'
  | 'current'
  | 'certificate-completed'
  | 'payment-completed'
  | 'completed'
  | 'rejected'
  | 'returned'
  | 'order';

export interface ApprovalStagePresentationSource {
  status?: string | null;
  isCurrentStage?: boolean | null;
  stageName?: string | null;
}

export interface ApprovalStagePresentation {
  visualState: ApprovalStageVisualState;
  tone: ApprovalStageTone;
  iconIntent: ApprovalStageIconIntent;
  normalizedStatus: string;
  statusText: string | null;
  isPendingClearance: boolean;
  isCompletedPayment: boolean;
  isCompletedCertificate: boolean;
}

export type ApprovalStageBadgeVariant = 'secondary' | 'success' | 'warning' | 'destructive';

export interface ApprovalStageColorClasses {
  marker: string;
  markerRing: string;
  connector: string;
  card: string;
  badge: string;
}

export interface ApprovalStageUiPresentation extends ApprovalStagePresentation {
  Icon: LucideIcon | null;
  badgeVariant: ApprovalStageBadgeVariant;
  colors: ApprovalStageColorClasses;
}

export function normalizeApprovalStageStatus(status: string | null | undefined): string {
  return (status ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

export function getApprovalStageVisualState(status: string | null | undefined, isCurrentStage?: boolean): ApprovalStageVisualState {
  if (isCurrentStage) return 'current';

  const normalized = normalizeApprovalStageStatus(status);
  if (normalized.includes('reject') || normalized === 'failed') return 'rejected';
  if (normalized.includes('return') || normalized.includes('revert')) return 'returned';
  if (['approved', 'application verified', 'document verified', 'payment done', 'payment cleared', 'payment approved', 'completed', 'passed'].includes(normalized)) return 'completed';
  return 'pending';
}

/**
 * Resolves stage-state semantics shared by the officer timeline and citizen tracking views.
 * Presentation components decide their own markup and CSS from these framework-independent values.
 */
export function getApprovalStagePresentation(
  stage: ApprovalStagePresentationSource,
): ApprovalStagePresentation {
  const normalizedStatus = normalizeApprovalStageStatus(stage.status);
  const visualState = getApprovalStageVisualState(stage.status, Boolean(stage.isCurrentStage));
  const isPendingClearance = normalizedStatus === 'pending clearance';
  const isCompletedPayment =
    visualState === 'completed' &&
    ['payment done', 'payment cleared', 'payment approved'].some((status) =>
      normalizedStatus.includes(status),
    );
  const isCompletedCertificate =
    visualState === 'completed' && (stage.stageName ?? '').toLowerCase().includes('certificate');

  const iconIntent: ApprovalStageIconIntent = isPendingClearance
    ? 'pending-clearance'
    : visualState === 'current'
      ? 'current'
      : isCompletedCertificate
        ? 'certificate-completed'
        : isCompletedPayment
          ? 'payment-completed'
          : visualState === 'completed'
            ? 'completed'
            : visualState === 'rejected'
              ? 'rejected'
              : visualState === 'returned'
                ? 'returned'
                : 'order';

  const tone: ApprovalStageTone =
    isPendingClearance || visualState === 'current'
      ? 'warning'
      : visualState === 'completed'
        ? 'success'
        : visualState === 'rejected'
          ? 'danger'
          : visualState === 'returned'
            ? 'returned'
            : 'neutral';

  return {
    visualState,
    tone,
    iconIntent,
    normalizedStatus,
    statusText: stage.status?.trim() || null,
    isPendingClearance,
    isCompletedPayment,
    isCompletedCertificate,
  };
}

const COLORS_BY_TONE: Record<ApprovalStageTone, ApprovalStageColorClasses> = {
  success: {
    marker: 'bg-emerald-500 text-white',
    markerRing: 'ring-emerald-100',
    connector: 'bg-emerald-400',
    card: 'border-emerald-300 bg-emerald-50/40',
    badge: 'bg-emerald-100 text-emerald-700',
  },
  warning: {
    marker: 'bg-amber-500 text-white',
    markerRing: 'ring-amber-100',
    connector: 'bg-amber-400',
    card: 'border-amber-300 bg-amber-50/40',
    badge: 'bg-amber-100 text-amber-800',
  },
  danger: {
    marker: 'bg-rose-500 text-white',
    markerRing: 'ring-rose-100',
    connector: 'bg-rose-300',
    card: 'border-rose-300 bg-rose-50/40',
    badge: 'bg-rose-100 text-rose-700',
  },
  returned: {
    marker: 'bg-orange-500 text-white',
    markerRing: 'ring-orange-100',
    connector: 'bg-orange-300',
    card: 'border-orange-300 bg-orange-50/40',
    badge: 'bg-orange-100 text-orange-800',
  },
  neutral: {
    marker: 'border border-slate-200 bg-slate-100 text-slate-500',
    markerRing: 'ring-slate-100',
    connector: 'bg-slate-200',
    card: 'border-slate-200 bg-white',
    badge: 'bg-slate-100 text-slate-600',
  },
};

const ICON_BY_INTENT: Record<Exclude<ApprovalStageIconIntent, 'order'>, LucideIcon> = {
  'pending-clearance': ClockFading,
  current: Clock,
  'certificate-completed': Certificate,
  'payment-completed': Banknote,
  completed: CheckCircle2,
  rejected: XCircle,
  returned: RotateCcwClock,
};

/** Shared UI tokens for workflow stage cards; layout remains the caller's responsibility. */
export function getApprovalStageUiPresentation(
  stage: ApprovalStagePresentationSource,
): ApprovalStageUiPresentation {
  const presentation = getApprovalStagePresentation(stage);

  return {
    ...presentation,
    Icon: presentation.iconIntent === 'order' ? null : ICON_BY_INTENT[presentation.iconIntent],
    badgeVariant:
      presentation.tone === 'success'
        ? 'success'
        : presentation.tone === 'warning' || presentation.tone === 'returned'
          ? 'warning'
          : presentation.tone === 'danger'
            ? 'destructive'
            : 'secondary',
    colors: COLORS_BY_TONE[presentation.tone],
  };
}
