'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import {
  Clock,
  Download,
  Eye,
  FileText,
  ImageIcon,
  LoaderCircle,
  MapPin,
  Paperclip,
  Upload,
  User,
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { toast } from 'sonner';

import { Button, Input, Label, Modal, TextArea } from '@/components/common';
import {
  getRtsStageDocumentsAction,
  uploadRtsStageDocumentAction,
} from '@/app/[locale]/rts/dashboard/rts-applications/actions';
import {
  getAdminRtsDocumentDownloadUrl,
  getAdminRtsDocumentViewUrl,
} from '@/lib/api/rts/rtsdocument.client';
import type {
  RtsApplicationApprovalStage,
  RtsStageDocumentItem,
} from '@/types/rts/application-approval.types';
import RtsApplicationDocumentView from './RtsApplicationDocumentView';

interface RtsApplicationStageDocumentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  applicationId: number;
  applicationNo: string;
  applicantName?: string;
  canUpload: boolean;
  currentStage?: { id?: number | null; order?: number | null; name?: string | null } | null;
  stages?: RtsApplicationApprovalStage[];
  onDocumentUploaded?: () => void;
  onDocumentsChange?: (documents: RtsStageDocumentItem[]) => void;
}

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
const ACCEPTED_FILE_EXTENSIONS = '.pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx';

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(isoString: string | null | undefined, locale: string): string {
  if (!isoString) return '-';
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat(locale === 'mr' ? 'mr-IN' : 'en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return isoString;
  }
}

function isSitePhoto(document: RtsStageDocumentItem): boolean {
  if (document.evidenceType?.toLowerCase().includes('photo')) return true;
  return /\.(jpe?g|png|webp|heic)$/i.test(document.originalFileName || document.fileName || '');
}

function getDocumentStageKey(document: RtsStageDocumentItem): string {
  const stageId = document.approvalFlowStageId ?? document.stageId;
  return stageId ? `stage-${stageId}` : 'unassigned';
}

export default function RtsApplicationStageDocumentsModal({
  isOpen,
  onClose,
  applicationId,
  applicationNo,
  applicantName,
  canUpload,
  currentStage,
  stages = [],
  onDocumentUploaded,
  onDocumentsChange,
}: RtsApplicationStageDocumentsModalProps) {
  const locale = useLocale();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [documents, setDocuments] = useState<RtsStageDocumentItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, startTransition] = useTransition();

  // Upload form state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentTitle, setDocumentTitle] = useState('');
  const [remarks, setRemarks] = useState('');

  // Active preview state
  const [previewDoc, setPreviewDoc] = useState<{
    guid: string;
    name: string;
    title?: string;
  } | null>(null);

  const fetchDocuments = async () => {
    if (!applicationId || applicationId <= 0) return;
    setIsLoading(true);
    try {
      const res = await getRtsStageDocumentsAction(applicationId);
      if (res.success && res.data) {
        setDocuments(res.data);
        onDocumentsChange?.(res.data);
      }
    } catch {
      // silently fail or leave empty
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void fetchDocuments();
      setSelectedFile(null);
      setDocumentTitle('');
      setRemarks('');
      setPreviewDoc(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, applicationId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error(
        locale === 'mr'
          ? 'निवडलेली फाईल 20 MB पेक्षा कमी आकाराची असावी.'
          : 'Selected file must be 20 MB or smaller.'
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
    if (!documentTitle.trim()) {
      // Auto-populate title with filename without extension
      const nameWithoutExt = file.name.replace(/\.[^/.]+$/, '');
      setDocumentTitle(nameWithoutExt);
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error(locale === 'mr' ? 'कृपया कागदपत्र फाईल निवडा.' : 'Please select a document file.');
      return;
    }

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append('applicationId', String(applicationId));
        formData.append('file', selectedFile);
        formData.append('documentTitle', documentTitle.trim() || selectedFile.name);
        formData.append('remarks', remarks.trim());
        if (currentStage?.id) formData.append('approvalFlowStageId', String(currentStage.id));
        if (currentStage?.order) formData.append('stageOrder', String(currentStage.order));
        if (currentStage?.name) formData.append('stageName', currentStage.name);
        formData.append(
          'evidenceType',
          /\.(jpe?g|png|webp|heic)$/i.test(selectedFile.name) ? 'SitePhoto' : 'InspectionDocument'
        );

        const res = await uploadRtsStageDocumentAction(formData);

        if (!res.success || !res.document) {
          toast.error(
            res.error ||
              (locale === 'mr' ? 'कागदपत्र अपलोड अयशस्वी.' : 'Failed to upload document.')
          );
          return;
        }

        toast.success(
          locale === 'mr'
            ? 'कागदपत्र यशस्वीरीत्या अपलोड झाले.'
            : 'Document uploaded successfully.'
        );

        // Reset form
        setSelectedFile(null);
        setDocumentTitle('');
        setRemarks('');
        if (fileInputRef.current) fileInputRef.current.value = '';

        // Add newly uploaded doc to list
        setDocuments((prev) => {
          const next = [res.document!, ...prev];
          onDocumentsChange?.(next);
          return next;
        });

        onDocumentUploaded?.();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Error uploading document');
      }
    });
  };

  const evidenceGroups = documents.reduce<Record<string, RtsStageDocumentItem[]>>(
    (groups, document) => {
      const key = getDocumentStageKey(document);
      (groups[key] ??= []).push(document);
      return groups;
    },
    {}
  );

  if (!isOpen) return null;

  return (
    <>
      <Modal
        open={isOpen}
        onClose={onClose}
        title={
          locale === 'mr'
            ? 'टप्पानिहाय तपासणी कागदपत्रे व स्थल छायाचित्रे'
            : 'Inspection Documents & Site Photos'
        }
        maxWidth="lg"
      >
        <div className="space-y-5">
          {/* Top Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-indigo-50/50 to-slate-50 px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                {locale === 'mr' ? 'अर्ज क्रमांक' : 'Application No'}:
              </p>
              <p className="text-sm font-extrabold text-blue-950">{applicationNo}</p>
            </div>
            {applicantName && (
              <div className="text-right">
                <p className="text-xs font-semibold text-slate-500">
                  {locale === 'mr' ? 'अर्जदार' : 'Applicant'}:
                </p>
                <p className="text-sm font-bold text-slate-800">{applicantName}</p>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
            <p>
              {locale === 'mr'
                ? 'टप्प्याची माहिती व फोटोचे तपशील उपलब्ध झाल्यावर पुरावे आपोआप टप्प्यानुसार गटबद्ध केले जातील. जुन्या नोंदी सध्या एकत्र दाखवल्या आहेत.'
                : 'Evidence will group by workflow stage automatically when the API provides stage metadata. Existing records are shown together until then.'}
            </p>
          </div>

          {/* Upload Form Section (If current officer stage has permission) */}
          {canUpload && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 shadow-sm">
              <div className="mb-3 flex items-center gap-2 border-b border-indigo-200 pb-2">
                <Upload className="h-4 w-4 text-indigo-700" />
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-indigo-950">
                  {locale === 'mr' ? 'नवीन तपासणी पुरावा अपलोड करा' : 'Upload Inspection Evidence'}
                </h3>
              </div>

              <form onSubmit={handleUploadSubmit} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="stageDocFile" className="text-xs font-bold text-slate-800">
                      {locale === 'mr' ? 'फाईल निवडा' : 'Select File'}{' '}
                      <span className="text-rose-500">*</span>
                    </Label>
                    <input
                      ref={fileInputRef}
                      id="stageDocFile"
                      type="file"
                      accept={ACCEPTED_FILE_EXTENSIONS}
                      onChange={handleFileChange}
                      disabled={isUploading}
                      className="mt-1 block w-full text-xs font-medium text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-indigo-700 focus:outline-none"
                    />
                    <p className="mt-1 text-[10px] font-semibold text-slate-500">
                      PDF, JPG, PNG, DOCX (maximum: 20 MB)
                    </p>
                  </div>

                  <div>
                    <Label htmlFor="stageDocTitle" className="text-xs font-bold text-slate-800">
                      {locale === 'mr' ? 'कागदपत्राचे नाव / शीर्षक' : 'Document Title / Name'}{' '}
                      <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="stageDocTitle"
                      fullWidth
                      placeholder={
                        locale === 'mr'
                          ? 'उदा. स्थल पाहणी अहवाल, तांत्रिक शेरा'
                          : 'e.g. Site Inspection Report, NOC'
                      }
                      value={documentTitle}
                      onChange={(e) => setDocumentTitle(e.target.value)}
                      disabled={isUploading}
                      className="mt-1 text-xs font-semibold"
                      required
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="stageDocRemarks" className="text-xs font-bold text-slate-800">
                    {locale === 'mr' ? 'शेरा / टिप्पणी (पर्यायी)' : 'Remarks / Notes (Optional)'}
                  </Label>
                  <TextArea
                    id="stageDocRemarks"
                    rows={2}
                    placeholder={
                      locale === 'mr'
                        ? 'कागदपत्राबाबत आवश्यक शेरा किंवा टिप्पणी लिहा...'
                        : 'Enter any remarks or observations regarding this document...'
                    }
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    disabled={isUploading}
                    className="mt-1 text-xs"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    disabled={!selectedFile || isUploading}
                    icon={isUploading ? LoaderCircle : Upload}
                    className="rounded-lg bg-indigo-600 px-5 text-xs font-bold text-white hover:bg-indigo-700 shadow-sm"
                  >
                    {isUploading
                      ? locale === 'mr'
                        ? 'अपलोड होत आहे...'
                        : 'Uploading...'
                      : locale === 'mr'
                        ? 'कागदपत्र अपलोड करा'
                        : 'Upload Document'}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* Uploaded Documents List Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-blue-600" />
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                  {locale === 'mr'
                    ? 'टप्पानिहाय तपासणी पुरावे'
                    : 'Stage-wise inspection evidence'}
                </h3>
                <span className="inline-flex h-5 items-center justify-center rounded-full bg-blue-100 px-2 text-[10px] font-extrabold text-blue-800">
                  {documents.length}
                </span>
              </div>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-10 text-xs font-bold text-slate-500">
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin text-blue-600" />
                {locale === 'mr' ? 'कागदपत्रे लोड होत आहेत...' : 'Loading documents...'}
              </div>
            ) : documents.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/50 py-10 text-center">
                <FileText className="mb-2 h-8 w-8 text-slate-400" />
                <p className="text-xs font-bold text-slate-600">
                  {locale === 'mr'
                    ? 'कोणतीही तपासणी कागदपत्रे उपलब्ध नाहीत.'
                    : 'No scrutiny documents uploaded yet.'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {canUpload
                    ? locale === 'mr'
                      ? 'नवीन कागदपत्र जोडण्यासाठी वरील फॉर्म वापरा.'
                      : 'Use the form above to upload scrutiny documents.'
                    : locale === 'mr'
                      ? 'तपासणी अधिकाऱ्याने अद्याप कागदपत्रे जोडलेली नाहीत.'
                      : 'The scrutiny officer has not attached any documents yet.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {Object.entries(evidenceGroups).map(([stageKey, evidence]) => {
                  const firstDocument = evidence[0];
                  const stageId = firstDocument.approvalFlowStageId ?? firstDocument.stageId;
                  const configuredStage = stages.find((stage) => stage.approvalFlowStageId === stageId);
                  const stageName = firstDocument.stageName || configuredStage?.stageName ||
                    (stageKey === 'unassigned'
                      ? (locale === 'mr' ? 'टप्प्याची माहिती प्रलंबित' : 'Stage metadata pending')
                      : (locale === 'mr' ? 'कार्यप्रवाह टप्पा' : 'Workflow stage'));
                  const stageOrder = firstDocument.stageOrder ?? configuredStage?.stageOrder;

                  return (
                    <section key={stageKey} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-extrabold uppercase tracking-wide text-indigo-700">
                            {stageOrder ? `${locale === 'mr' ? 'टप्पा' : 'Stage'} ${stageOrder}` : (locale === 'mr' ? 'तपासणी पुरावे' : 'Inspection evidence')}
                          </p>
                          <p className="truncate text-xs font-extrabold text-slate-900">{stageName}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800">
                          {evidence.length}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100">
                {evidence.map((doc, idx) => (
                  <div
                    key={doc.bindingId || doc.documentGuid || idx}
                    className="flex flex-col gap-2 p-3 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-700 shadow-xs">
                        {isSitePhoto(doc) ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-xs font-extrabold text-slate-900">
                            {doc.documentTitle || doc.originalFileName || doc.fileName}
                          </p>
                          <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                            ({formatFileSize(doc.fileSizeBytes)})
                          </span>
                          {isSitePhoto(doc) && (
                            <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                              {locale === 'mr' ? 'स्थल छायाचित्र' : 'Site photo'}
                            </span>
                          )}
                        </div>

                        {doc.originalFileName && doc.originalFileName !== doc.documentTitle && (
                          <p className="truncate text-[11px] font-medium text-slate-500">
                            {doc.originalFileName}
                          </p>
                        )}

                        {/* Officer Info & Timestamp */}
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[10px] font-semibold text-slate-500">
                          <span className="flex items-center gap-1 text-slate-700 font-bold">
                            <User className="h-3 w-3 text-indigo-600" />
                            {doc.uploadedByFullName || doc.uploadedByUserName || 'Officer'}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3 text-slate-400" />
                            {formatDateTime(doc.uploadedDate, locale)}
                          </span>
                        </div>

                        {/* Remarks if any */}
                        {doc.remarks && (
                          <div className="mt-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700">
                            <span className="font-bold text-slate-800">
                              {locale === 'mr' ? 'शेरा:' : 'Remarks:'}
                            </span>{' '}
                            {doc.remarks}
                          </div>
                        )}
                        {(doc.caption || (doc.latitude != null && doc.longitude != null)) && (
                          <p className="mt-1 text-[10px] font-medium text-slate-500">
                            {doc.caption}
                            {doc.caption && doc.latitude != null && doc.longitude != null ? ' · ' : ''}
                            {doc.latitude != null && doc.longitude != null ? `${doc.latitude}, ${doc.longitude}` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 items-center gap-2 sm:self-center">
                      <Button
                        type="button"
                        size="xs"
                        variant="secondary"
                        icon={Eye}
                        onClick={() =>
                          setPreviewDoc({
                            guid: doc.documentGuid,
                            name: doc.originalFileName || doc.fileName || 'Document',
                            title: doc.documentTitle || undefined,
                          })
                        }
                        className="rounded-lg px-2.5 text-[11px] font-bold text-blue-700 hover:bg-blue-50 border-blue-200"
                      >
                        {locale === 'mr' ? 'पहा' : 'View'}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="secondary"
                        icon={Download}
                        onClick={() =>
                          window.open(
                            getAdminRtsDocumentDownloadUrl(doc.documentGuid),
                            '_blank'
                          )
                        }
                        className="rounded-lg px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        {locale === 'mr' ? 'डाउनलोड' : 'Download'}
                      </Button>
                    </div>
                  </div>
                ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex justify-end border-t border-slate-200 pt-3">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              className="rounded-lg px-5 text-xs font-bold"
            >
              {locale === 'mr' ? 'बंद करा' : 'Close'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Document Preview Drawer/Modal if an officer clicks "पहा / View" */}
      {previewDoc && (
        <RtsApplicationDocumentView
          open={Boolean(previewDoc)}
          fileUrl={getAdminRtsDocumentViewUrl(previewDoc.guid)}
          downloadUrl={getAdminRtsDocumentDownloadUrl(previewDoc.guid)}
          fileName={previewDoc.name}
          label={previewDoc.title || previewDoc.name}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </>
  );
}
