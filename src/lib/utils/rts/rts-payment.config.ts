/**
 * Payment modes which must not be offered at a municipal counter.
 *
 * Add an active `RTS.PaymentModeMaster.ModeCode` here when it is intended for
 * an online gateway or another collection channel instead of counter staff.
 */
export const COUNTER_PAYMENT_EXCLUDED_MODE_CODES = [
  'UPI',
  'NETBANKING',
] as const;

const counterPaymentExcludedModeCodes = new Set(
  COUNTER_PAYMENT_EXCLUDED_MODE_CODES.map((modeCode) => modeCode.toUpperCase())
);

export function isCounterPaymentModeAllowed(modeCode: string | null | undefined): boolean {
  return !counterPaymentExcludedModeCodes.has((modeCode ?? '').trim().toUpperCase());
}
