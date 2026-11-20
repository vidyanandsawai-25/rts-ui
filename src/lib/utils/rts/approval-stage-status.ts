export type ApprovalStageVisualState = 'completed' | 'current' | 'rejected' | 'returned' | 'pending';

export function getApprovalStageVisualState(status: string | null | undefined, isCurrentStage?: boolean): ApprovalStageVisualState {
  if (isCurrentStage) return 'current';

  const normalized = (status ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (normalized.includes('reject') || normalized === 'failed') return 'rejected';
  if (normalized.includes('return') || normalized.includes('revert')) return 'returned';
  if (['approved', 'application verified', 'document verified', 'payment done', 'payment cleared', 'payment approved', 'completed', 'passed'].includes(normalized)) return 'completed';
  return 'pending';
}
