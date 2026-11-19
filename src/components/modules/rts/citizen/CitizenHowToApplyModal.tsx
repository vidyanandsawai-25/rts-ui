'use client';

import { BookOpen, ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, Modal } from '@/components/common';

interface Props {
  open: boolean;
  onClose: () => void;
}

const guideUrl = '/api/rts/documents/citizen-guide';

export function CitizenHowToApplyModal({ open, onClose }: Props) {
  const t = useTranslations('rts');
  const common = useTranslations('common');

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="2xl"
      title={
        <span className="flex items-center gap-3 text-slate-900">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          {t('citizenHeader.howToApply')}
        </span>
      }
      footer={
        <>
          <a href={guideUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            {t('citizenGuide.openPdf')}
          </a>
          <Button type="button" variant="secondary" onClick={onClose}>{common('buttons.close')}</Button>
        </>
      }
      bodyClassName="min-h-0 overflow-hidden bg-slate-100 p-2 sm:p-2"
    >
      <iframe src={guideUrl} title={t('citizenHeader.howToApply')} className="h-[65vh] w-full rounded-lg border border-slate-200 bg-white" />
    </Modal>
  );
}
