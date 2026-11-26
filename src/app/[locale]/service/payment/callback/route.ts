import { NextRequest, NextResponse } from 'next/server';

import { recordPaymentFailure } from '@/lib/api/rts/rtspayment.service';

type GatewayFailureCallback = {
  applicationId?: unknown;
  gatewayOrderId?: unknown;
  gatewayPaymentId?: unknown;
  failureReason?: unknown;
  gatewayResponseJson?: unknown;
  outcome?: unknown;
};

const asOptionalString = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

/**
 * Records a Razorpay failure or dismissal before the citizen starts a retry.
 * This is intentionally separate from verification: a verified payment must
 * never be marked failed by a late checkout event.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: GatewayFailureCallback;

  try {
    body = await request.json() as GatewayFailureCallback;
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid payment callback payload.' }, { status: 400 });
  }

  const applicationId = Number(body.applicationId);
  const gatewayOrderId = asOptionalString(body.gatewayOrderId);
  const outcome = asOptionalString(body.outcome)?.toLowerCase();

  if (!Number.isInteger(applicationId) || applicationId <= 0 || !gatewayOrderId) {
    return NextResponse.json({ success: false, message: 'Application and gateway order are required.' }, { status: 400 });
  }

  if (outcome !== 'failed' && outcome !== 'dismissed') {
    return NextResponse.json({ success: false, message: 'Unsupported payment callback outcome.' }, { status: 400 });
  }

  try {
    await recordPaymentFailure({
      applicationId,
      gatewayOrderId,
      gatewayPaymentId: asOptionalString(body.gatewayPaymentId),
      failureReason:
        asOptionalString(body.failureReason) ||
        (outcome === 'dismissed'
          ? 'Payment checkout was closed before payment completion.'
          : 'Payment could not be completed.'),
      gatewayResponseJson: asOptionalString(body.gatewayResponseJson),
    });

    return NextResponse.json({ success: true });
  } catch {
    // Do not expose backend details to the public checkout callback.
    return NextResponse.json(
      { success: false, message: 'Unable to record the payment outcome.' },
      { status: 502 }
    );
  }
}
