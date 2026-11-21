export interface PaymentModeBadgeSource {
  modeCode: string;
  modeNameEn: string;
  modeNameMr?: string | null;
  iconName?: string | null;
}

export type PaymentModeBadgeVariant = 'default' | 'success' | 'warning' | 'info';

export interface PaymentModeBadgeDetails {
  modeCode: string;
  label: string;
  iconName?: string | null;
  variant: PaymentModeBadgeVariant;
  className: string;
}

const ONLINE_PAYMENT_MODE_CODES = new Set([
  'ONLINE',
  'UPI',
  'NETBANKING',
  'CREDIT_CARD',
  'DEBIT_CARD',
  'WALLET',
]);

function inferPaymentModeCode(mode: string): string {
  const normalizedMode = mode.trim().toUpperCase();

  if (normalizedMode.includes('UPI') || normalizedMode.includes('QR')) return 'UPI';
  if (normalizedMode.includes('NETBANK') || normalizedMode.includes('INTERNET BANK')) return 'NETBANKING';
  if (normalizedMode.includes('CREDIT')) return 'CREDIT_CARD';
  if (normalizedMode.includes('DEBIT')) return 'DEBIT_CARD';
  if (normalizedMode.includes('WALLET')) return 'WALLET';
  if (normalizedMode.includes('OFFLINE CHALLAN')) return 'OFFLINE_CHALLAN';
  if (normalizedMode.includes('CASH')) return 'CASH';
  if (normalizedMode.includes('CHEQUE')) return 'CHEQUE';
  if (normalizedMode === 'DD' || normalizedMode.includes('DEMAND DRAFT')) return 'DD';
  if (normalizedMode.includes('ONLINE') || normalizedMode.includes('GATEWAY')) return 'ONLINE';

  return normalizedMode;
}

/**
 * Resolves a payment mode consistently across settlement, reports, and export
 * views. It accepts either a mode code or a persisted display name because
 * older transaction responses can contain either value.
 */
export function getPaymentModeBadgeDetails(
  paymentMode: string | null | undefined,
  paymentModes: readonly PaymentModeBadgeSource[],
  preferMarathi = false,
): PaymentModeBadgeDetails {
  const rawMode = paymentMode?.trim() || '';
  const normalizedMode = rawMode.toUpperCase();
  const configuredMode = paymentModes.find((mode) =>
    [mode.modeCode, mode.modeNameEn, mode.modeNameMr]
      .filter((value): value is string => Boolean(value?.trim()))
      .some((value) => value.trim().toUpperCase() === normalizedMode),
  );
  const modeCode = (configuredMode?.modeCode || inferPaymentModeCode(rawMode)).toUpperCase();
  const label = configuredMode
    ? (preferMarathi ? configuredMode.modeNameMr || configuredMode.modeNameEn : configuredMode.modeNameEn)
    : rawMode || '—';

  if (modeCode === 'CHEQUE') {
    return {
      modeCode,
      label,
      iconName: configuredMode?.iconName,
      variant: 'warning',
      className: 'border-amber-200 bg-amber-50 text-amber-700',
    };
  }

  if (modeCode === 'DD' || modeCode === 'DEMAND_DRAFT') {
    return {
      modeCode,
      label,
      iconName: configuredMode?.iconName,
      variant: 'info',
      className: 'border-purple-200 bg-purple-50 text-purple-700',
    };
  }

  if (ONLINE_PAYMENT_MODE_CODES.has(modeCode)) {
    return {
      modeCode,
      label,
      iconName: configuredMode?.iconName,
      variant: 'default',
      className: 'border-blue-200 bg-blue-50 text-blue-700',
    };
  }

  return {
    modeCode,
    label,
    iconName: configuredMode?.iconName,
    variant: 'success',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  };
}
