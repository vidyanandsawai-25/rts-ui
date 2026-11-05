export type RtsApplicationStatusBadgeVariant =
  | 'success'
  | 'destructive'
  | 'warning'
  | 'secondary';

export interface RtsApplicationStatusBadgeProps {
  variant: RtsApplicationStatusBadgeVariant;
  className?: string;
}

/** Resolves overall application status styling for dashboard badges. */
export function getRtsApplicationStatusBadgeProps(
  status?: string | null
): RtsApplicationStatusBadgeProps {
  const normalized = status?.trim().toLowerCase() ?? '';

  if (
    normalized === 'approved' ||
    normalized === 'approve' ||
    normalized === 'application verified'
  ) {
    return {
      variant: 'success',
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    };
  }

  if (normalized === 'rejected') {
    return {
      variant: 'destructive',
      className: 'border-rose-200 bg-rose-50 text-rose-700',
    };
  }
  if (normalized === 'reverted') {
    return {
      variant: 'secondary',
      className: 'border-orange-200 bg-orange-100 text-orange-800',
    };
  }
  if (
    normalized === 'pending' ||
    normalized === 'document verified' ||
    normalized === 'payment pending' ||
    normalized === 'payment clearance' ||
    normalized === 'pending clearance' ||
    normalized === 'pending_clearance'
  ) {
    return {
      variant: 'warning',
      className: 'border-amber-200 bg-amber-50 text-amber-700',
    };
  }

  return {
    variant: 'secondary',
    className: 'border-slate-200 bg-slate-50 text-slate-700',
  };
}
