import type {
  CreateRtsApplicationPayload,
  RtsApplicationResubmitContext,
  UpdateRtsApplicationPayload,
} from "@/types/rts/rts-application.types";

export interface BuildRtsApplicationPayloadParams {
  formData: Record<string, unknown>;
  steps: Array<{ fields?: Array<Record<string, unknown>> }>;
  departmentId?: number | string | null;
  serviceId?: number | string | null;
  sessionId: string;
  ownerId?: number;
  userId?: number;
  createdBy?: number;
  applicationStatus?: string;
  documentGuidByFieldDefinitionId?: Record<string, string>;
  textValueByFieldDefinitionId?: Record<string, string>;
  tdToken?: string | null;
}

export interface BuildRtsApplicationUpdatePayloadParams {
  formData: Record<string, unknown>;
  steps: Array<{ fields?: Array<Record<string, unknown>> }>;
  resubmitContext: RtsApplicationResubmitContext;
  updatedBy?: number;
  remark?: string | null;
  documentGuidByFieldDefinitionId?: Record<string, string>;
  textValueByFieldDefinitionId?: Record<string, string>;
}

export type ApplicantContactResolution = {
  applicantName: string;
  applicantMobileNo: string;
  missing: Array<'applicantName' | 'applicantMobileNo'>;
};

function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function toTextValue(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value.trim() === "" ? null : value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof File) return value.name || null;
  if (Array.isArray(value)) return value.length ? JSON.stringify(value) : null;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function toLabelText(label: unknown): string | null {
  if (!label) return null;
  if (typeof label === "string") return label.trim() || null;
  if (typeof label === "object") {
    const record = label as Record<string, unknown>;
    const candidates = [record.en, record.hi, record.mr];
    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    }
  }
  return null;
}

function normalizeApplicantFieldLabel(label: unknown): string {
  return (toLabelText(label) ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function readTrimmedFieldValue(
  field: Record<string, unknown>,
  formData: Record<string, unknown>
): string {
  const fieldId = String(field.id ?? '');
  const value = fieldId ? formData[fieldId] : undefined;
  return typeof value === 'string' ? value.trim() : '';
}

/** Resolves API applicant fields from configured field labels, never field codes. */
export function resolveApplicantContact(
  formData: Record<string, unknown>,
  steps: Array<{ fields?: Array<Record<string, unknown>> }>
): ApplicantContactResolution {
  const fields = (steps ?? []).flatMap(
    (step) => step.fields ?? []
  ) as Array<Record<string, unknown>>;

  const firstValue = (labels: string[]) => {
    for (const field of fields) {
      const label = normalizeApplicantFieldLabel(field.label);
      if (label.includes('alternate') || !labels.includes(label)) continue;
      const value = readTrimmedFieldValue(field, formData);
      if (value) return value;
    }
    return '';
  };

  const fullName = firstValue(['full name', 'applicant full name']);
  const applicantName = fullName || [
    firstValue(['first name']),
    firstValue(['middle name']),
    firstValue(['last name']),
  ].filter(Boolean).join(' ');
  const applicantMobileNo = firstValue(['mobile number', 'applicant mobile number']);
  const missing: ApplicantContactResolution['missing'] = [];

  if (!applicantName) missing.push('applicantName');
  if (!applicantMobileNo) missing.push('applicantMobileNo');

  return { applicantName, applicantMobileNo, missing };
}

function toNumberValue(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toDateValue(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "string" && value.trim()) {
    const normalized = value.trim();
    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? normalized : parsed.toISOString();
  }
  return null;
}

// readFieldName removed — fieldName no longer sent in API payload


function readFieldDefinitionId(field: Record<string, unknown>): number {
  const rawApi = field.rawApi as Record<string, unknown> | undefined;
  const value = field.fieldDefinitionId ?? rawApi?.id ?? rawApi?.fieldDefinitionId;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function buildRtsApplicationPayload({
  formData,
  steps,
  departmentId,
  serviceId,
  sessionId,
  ownerId,
  userId,
  createdBy = 0,
  applicationStatus = "pending",
  documentGuidByFieldDefinitionId = {},
  textValueByFieldDefinitionId = {},
  tdToken,
}: BuildRtsApplicationPayloadParams): CreateRtsApplicationPayload {
  const applicantContact = resolveApplicantContact(formData, steps);
  if (applicantContact.missing.length) {
    const missingLabels = applicantContact.missing
      .map((field) => field === 'applicantName' ? 'name' : 'mobile number')
      .join(' and ');
    throw new Error(`Unable to resolve required applicant ${missingLabels} from the configured form fields.`);
  }

  const fieldValues = (steps || [])
    .flatMap((step) => (step.fields || []) as Array<Record<string, unknown>>)
    .map((field) => {
      const fieldType = String(field.type || "").toLowerCase();
      const fieldDefinitionId = readFieldDefinitionId(field);
      // Presentation-only and unmapped fields must never enter the application
      // payload: allocation and fee rules can only evaluate persisted service
      // field definitions.
      if (fieldType === "label" || fieldType === "hidden" || fieldDefinitionId <= 0) {
        return null;
      }

      const fieldId = String(field.id || "");
      const value = fieldId ? formData[fieldId] : undefined;

      if (isEmptyValue(value)) return null;

      const fieldValue: CreateRtsApplicationPayload["fieldValues"][number] = {
        isActive: true,
        createdBy,
        fieldDefinitionId,
        // fieldName removed — API identifies fields via fieldDefinitionId only
        textValue: null,
        numberValue: null,
        dateValue: null,
        booleanValue: null,
        documentGuid: null,
      };

      if (fieldType === "checkbox") {
        if (Array.isArray(value)) {
          // Rule expected values are stored from the field option's `value`.
          // Persist the same values, rather than the display labels, so a
          // predicate matches equally on submit, resubmit, and fee preview.
          const values = value.map((item) => toTextValue(item)).filter(Boolean);
          fieldValue.textValue = values.length ? JSON.stringify(values) : null;
        } else {
          fieldValue.booleanValue = Boolean(value);
        }
      } else if (fieldType === "file") {
        fieldValue.documentGuid = documentGuidByFieldDefinitionId[String(fieldDefinitionId)] ?? null;
      } else if (fieldType === "filelatlog") {
        fieldValue.documentGuid = documentGuidByFieldDefinitionId[String(fieldDefinitionId)] ?? null;
        fieldValue.textValue = textValueByFieldDefinitionId[String(fieldDefinitionId)] ?? null;
      } else if (fieldType === "number" || fieldType === "decimal" || fieldType === "year") {
        const numeric = toNumberValue(value);
        fieldValue.numberValue = numeric;
        fieldValue.textValue = numeric == null ? toTextValue(value) : null;
      } else if (
        fieldType === "date" ||
        fieldType === "time" ||
        fieldType === "datetime" ||
        fieldType === "datetime-local" ||
        fieldType === "month"
      ) {
        fieldValue.dateValue = toDateValue(value);
        fieldValue.textValue = fieldValue.dateValue ? null : toTextValue(value);
      } else if (fieldType === "radio") {
        fieldValue.textValue = toTextValue(value);
      } else {
        fieldValue.textValue = toTextValue(value);
      }

      return fieldValue;
    })
    .filter(Boolean) as CreateRtsApplicationPayload["fieldValues"];

  return {
    isActive: true,
    createdBy,
    departmentId: departmentId == null || departmentId === "" ? undefined : Number(departmentId),
    serviceId: serviceId == null || serviceId === "" ? undefined : Number(serviceId),
    applicantName: applicantContact.applicantName,
    applicantMobileNo: applicantContact.applicantMobileNo,
    // New applications always enter the workflow before any stage has been assigned.
    approvalFlowId: 0,
    currentApprovalFlowStageId: 0,
    currentStageOrder: 0,
    userId,
    sessionId,
    ownerId,
    applicationStatus,
    remark: "",
    fieldValues,
    tdToken,
  };
}

/**
 * Builds a resubmit payload from populated dynamic fields. Empty optional
 * values are omitted so an unrelated correction does not erase a value that
 * was already saved on the application. Explicit removal needs its own action.
 */
export function buildRtsApplicationUpdatePayload({
  formData,
  steps,
  resubmitContext,
  updatedBy = 0,
  remark = null,
  documentGuidByFieldDefinitionId = {},
  textValueByFieldDefinitionId = {},
}: BuildRtsApplicationUpdatePayloadParams): UpdateRtsApplicationPayload {
  const applicantContact = resolveApplicantContact(formData, steps);
  if (applicantContact.missing.length) {
    const missingLabels = applicantContact.missing
      .map((field) => (field === 'applicantName' ? 'name' : 'mobile number'))
      .join(' and ');
    throw new Error(`Unable to resolve required applicant ${missingLabels} from the configured form fields.`);
  }

  const fieldValues = (steps || [])
    .flatMap((step) => (step.fields || []) as Array<Record<string, unknown>>)
    .map((field) => {
      const fieldType = String(field.type || '').toLowerCase();
      if (fieldType === 'label' || fieldType === 'hidden') return null;

      const fieldDefinitionId = readFieldDefinitionId(field);
      if (fieldDefinitionId <= 0) return null;

      const fieldId = String(field.id || '');
      const value = fieldId ? formData[fieldId] : undefined;
      const documentGuid = documentGuidByFieldDefinitionId[String(fieldDefinitionId)]?.trim() || null;
      const captureMetadata = textValueByFieldDefinitionId[String(fieldDefinitionId)]?.trim() || null;
      const isAttachmentField = fieldType === 'file' || fieldType === 'filelatlog';

      // For attachments, the resolved document GUID is the source of truth,
      // because the form value may only be an upload placeholder. For all
      // other fields, omit blank optional values rather than clearing data the
      // citizen did not intend to change during resubmission.
      if (
        (isAttachmentField && !documentGuid && !captureMetadata) ||
        (!isAttachmentField && isEmptyValue(value))
      ) {
        return null;
      }

      const fieldValue: UpdateRtsApplicationPayload['fieldValues'][number] = {
        isActive: true,
        updatedBy,
        fieldDefinitionId,
        textValue: null,
        numberValue: null,
        dateValue: null,
        booleanValue: null,
        documentGuid: null,
      };

      if (fieldType === 'checkbox') {
        if (Array.isArray(value)) {
          // Keep option values aligned with the value saved by the rule editor.
          const values = value.map((item) => toTextValue(item)).filter(Boolean);
          fieldValue.textValue = values.length ? JSON.stringify(values) : null;
        } else if (value !== undefined && value !== null && value !== '') {
          fieldValue.booleanValue = Boolean(value);
        }
      } else if (fieldType === 'file') {
        fieldValue.documentGuid = documentGuid;
      } else if (fieldType === 'filelatlog') {
        fieldValue.documentGuid = documentGuid;
        fieldValue.textValue = captureMetadata;
      } else if (fieldType === 'number' || fieldType === 'decimal' || fieldType === 'year') {
        const numeric = toNumberValue(value);
        fieldValue.numberValue = numeric;
        fieldValue.textValue = numeric == null ? toTextValue(value) : null;
      } else if (
        fieldType === 'date' ||
        fieldType === 'time' ||
        fieldType === 'datetime' ||
        fieldType === 'datetime-local' ||
        fieldType === 'month'
      ) {
        fieldValue.dateValue = toDateValue(value);
        fieldValue.textValue = fieldValue.dateValue ? null : toTextValue(value);
      } else if (fieldType === 'radio') {
        fieldValue.textValue = toTextValue(value);
      } else {
        fieldValue.textValue = toTextValue(value);
      }

      return fieldValue;
    })
    .filter(Boolean) as UpdateRtsApplicationPayload['fieldValues'];

  return {
    isActive: true,
    updatedBy,
    serviceId: resubmitContext.serviceId,
    approvalFlowId: resubmitContext.approvalFlowId,
    currentApprovalFlowStageId: resubmitContext.currentApprovalFlowStageId,
    currentStageOrder: resubmitContext.currentStageOrder,
    applicantName: applicantContact.applicantName,
    applicantMobileNo: applicantContact.applicantMobileNo,
    userId: resubmitContext.userId ?? null,
    sessionId: resubmitContext.sessionId ?? null,
    applicationStatus: resubmitContext.applicationStatus,
    remark,
    fieldValues,
  };
}
