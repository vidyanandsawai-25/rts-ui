import { Ban, CheckCircle2, Clock, type LucideIcon, XCircle } from 'lucide-react';

export interface PaymentStatusBadgeSource {
  statusCode: string;
  statusNameEn: string;
  statusNameMr?: string | null;
  badgeColor?: string | null;
}

export type PaymentStatusBadgeVariant = 'default' | 'success' | 'warning' | 'info' | 'secondary' | 'destructive';

export interface PaymentStatusBadgeDetails {
  statusCode: string;
  label: string;
  variant: PaymentStatusBadgeVariant;
  icon: LucideIcon;
  className: string;
}

function humanizeStatus(statusCode: string): string {
  return statusCode
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ') || 'Pending';
}

/**
 * Resolves master-backed payment status presentation for every RTS payment
 * screen. Receipt cancellation always wins over the underlying transaction
 * status, so a cancelled successful receipt never appears as paid.
 */
export function getPaymentStatusBadgeDetails(
  paymentStatus: string | null | undefined,
  paymentStatuses: readonly PaymentStatusBadgeSource[],
  isReceiptCancelled = false,
  preferMarathi = false,
  statusBadgeColor?: string | null,
): PaymentStatusBadgeDetails {
  const persistedStatus = paymentStatus?.trim().toUpperCase() || 'PENDING';
  const statusCode = isReceiptCancelled ? 'CANCELLED' : persistedStatus;
  const configuredStatus = paymentStatuses.find(
    (status) => status.statusCode.trim().toUpperCase() === statusCode,
  );
  const label = configuredStatus
    ? (preferMarathi && configuredStatus.statusNameMr ? configuredStatus.statusNameMr : configuredStatus.statusNameEn)
    : humanizeStatus(statusCode);
  const serverColor = (statusBadgeColor || configuredStatus?.badgeColor || '').toLowerCase();

  if (statusCode === 'CANCELLED') {
    return {
      statusCode,
      label,
      variant: 'destructive',
      icon: Ban,
      className: 'border-rose-300 bg-rose-50 text-rose-800',
    };
  }

  if (serverColor.includes('emerald') || statusCode === 'SUCCESS') {
    return {
      statusCode,
      label,
      variant: 'success',
      icon: CheckCircle2,
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    };
  }

  if (serverColor.includes('rose') || statusCode === 'BOUNCED' || statusCode === 'FAILED') {
    return {
      statusCode,
      label,
      variant: 'destructive',
      icon: XCircle,
      className: 'border-rose-200 bg-rose-50 text-rose-700',
    };
  }

  if (serverColor.includes('blue')) {
    return {
      statusCode,
      label,
      variant: 'info',
      icon: Clock,
      className: 'border-blue-200 bg-blue-50 text-blue-700',
    };
  }

  if (serverColor.includes('purple') || serverColor.includes('violet')) {
    return {
      statusCode,
      label,
      variant: 'secondary',
      icon: Clock,
      className: 'border-violet-200 bg-violet-50 text-violet-700',
    };
  }

  if (serverColor.includes('slate') || serverColor.includes('gray')) {
    return {
      statusCode,
      label,
      variant: 'secondary',
      icon: Clock,
      className: 'border-slate-200 bg-slate-50 text-slate-700',
    };
  }

  return {
    statusCode,
    label,
    variant: 'warning',
    icon: Clock,
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  };
}
