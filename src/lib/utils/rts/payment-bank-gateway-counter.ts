export interface PaymentBankGatewayCounterLabels {
  cashCounter: string;
  onlinePayment: string;
  unavailable?: string;
}

const ONLINE_PAYMENT_MODE_TERMS = [
  'ONLINE',
  'UPI',
  'QR',
  'NET BANK',
  'INTERNET BANK',
  'CREDIT',
  'DEBIT',
  'CARD',
  'WALLET',
  'GATEWAY',
];

/**
 * Gives payment references a citizen-readable display value. Gateway payment
 * IDs are deliberately excluded: they are transaction references, not bank or
 * gateway names.
 */
export function getPaymentBankGatewayCounter(
  paymentMode: string | undefined | null,
  bankName: string | undefined | null,
  labels: PaymentBankGatewayCounterLabels,
): string {
  const normalizedMode = (paymentMode || '').trim().toUpperCase();
  const normalizedBankName = bankName?.trim();

  if (normalizedMode.includes('CASH')) return labels.cashCounter;
  if (normalizedBankName) return normalizedBankName;

  const isOnlinePayment = ONLINE_PAYMENT_MODE_TERMS.some((term) =>
    normalizedMode.includes(term),
  );

  return isOnlinePayment ? labels.onlinePayment : labels.unavailable || '—';
}
