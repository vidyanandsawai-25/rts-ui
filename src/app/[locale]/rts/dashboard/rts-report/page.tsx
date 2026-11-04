import { redirect } from 'next/navigation';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export default async function RtsReportPage({ params }: PageProps) {
  const { locale } = await params;
  redirect(`/${locale}/rts/dashboard/rts-reports`);
}
