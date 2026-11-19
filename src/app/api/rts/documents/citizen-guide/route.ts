import { NextResponse } from 'next/server';
import { getCitizenGuidePdf } from '@/lib/api/rts/citizen-guide.service';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const pdf = await getCitizenGuidePdf();
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="akola-rts-portal-steps-guide.pdf"',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
      },
    });
  } catch (error) {
    console.error('Unable to load the citizen guide PDF:', error);
    return NextResponse.json({ message: 'The citizen guide is unavailable.' }, { status: 500 });
  }
}
