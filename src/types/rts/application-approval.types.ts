/**
 * Types for RTS Application Approval API endpoints.
 * Backed by:
 * 1. GET /api/RTSApplicationApproval/dashboard-cards
 * 2. GET /api/RTSApplicationApproval
 * 3. GET /api/RTSApplicationApproval/{applicationId}/details
 * 4. GET /api/RTSApplicationApproval/{applicationId}/approval-stages
 * 5. GET /api/RTSApplicationApproval/{applicationId}/approval-officer
 * 6. PUT /api/RTSApplicationApproval/{applicationId}/verify-documents
 * 7. PUT /api/RTSApplicationApproval/{applicationId}/process-approval
 * 8. PUT /api/RTSApplicationApproval/{applicationId}/verify-and-correct
 * 9. PUT /api/RTSApplicationApproval/{applicationId}/Rejected-Application
 */

export interface RtsApplicationApprovalSuccessResponse<T> {
  success?: boolean;
  status?: boolean;
  message: string;
  items?: T;
  item?: T;
  errors?: string[] | null;
  correlationId?: string | null;
}

export interface RtsApplicationDashboardCardsItem {
  totalApplications: number;
  pending: number;
  approved: number;
  rejected: number;
  reverted: number;
  todayApplications: number;
  overdueApplications: number;
  dueToday: number;
  pendingPercentage: number;
  approvedPercentage: number;
  rejectedPercentage: number;
  revertedPercentage: number;
  todayPercentage: number;
  dueTodayPercentage: number;
  overduePercentage: number;
}

export type RtsApplicationDashboardCardsApiResponse =
  RtsApplicationApprovalSuccessResponse<RtsApplicationDashboardCardsItem>;

export interface RtsApprovalApplicantDetail {
  fieldLabel: string;
  fieldValue: string | null;
}

export interface RtsApprovalApplicationListItem {
  id: number;
  departmentId: number;
  serviceId: number;
  applicationNo: string;
  applicationStatus: string;
  applicantName: string | null;
  applicantMobileNo: string | null;
  propertyNo: string | null;
  upicId: string | null;
  remark: string | null;
  createdDate: string;
  updatedDate: string | null;
  userId: number | null;
  userName: string | null;
  officerFirstName: string | null;
  officerLastName: string | null;
  action?: number;
  sessionId: string | null;
  ownerId: number | null;
  departmentName: string;
  departmentNameLocal: string | null;
  citizenName: string | null;
  serviceName: string;
  serviceNameLocal: string | null;
  sla: string | null;
  remainingDays: number | null;
  dueDays: number | null;
  overdueDays: number | null;
  applicantDetails: RtsApprovalApplicantDetail[];
}

export interface RtsApprovalApplicationListPagedItem {
  items: RtsApprovalApplicationListItem[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  hasPrevious?: boolean;
  hasNext?: boolean;
}

export interface RtsApprovalApplicationListApiResponse {
  success?: boolean;
  status?: boolean;
  message: string;
  item?: RtsApprovalApplicationListPagedItem;
  // New approval-list responses place the paginated payload in `items`.
  // Keep the legacy array shape during the API rollout.
  items?: RtsApprovalApplicationListPagedItem | RtsApprovalApplicationListItem[];
  totalCount?: number;
  pageNumber?: number;
  pageSize?: number;
  totalPages?: number;
  hasPrevious?: boolean;
  hasNext?: boolean;
  errors?: unknown;
  correlationId?: string | null;
}

export interface RtsApplicationViewDetailField {
  fieldDefinitionId: number;
  fieldCode: string;
  fieldLabel: string;
  fieldLabelLocal: string | null;
  fieldType: string;
  fieldGroup: string;
  value: string | null;
  displayOrder: number;
  isRequired: boolean;
}

export interface RtsApplicationDocumentItem {
  fieldDefinitionId?: number;
  documentId?: number;
  documentName?: string;
  documentNameLocal?: string | null;
  local?: string | null;
  documentGuid?: string;
  /** Serialized field metadata, including fileLatLog location details when available. */
  value?: string | null;
  documentUrl?: string | null;
  storagePath?: string | null;
  fileSizeBytes?: number;
  isRequired?: boolean;
  isUploaded?: boolean;
}

export interface RtsApplicationViewDetailsItem {
  applicationId?: number;
  applicationNo?: string;
  serviceId?: number;
  serviceName?: string;
  departmentId?: number;
  departmentName?: string;
  applicationStatus?: string;
  remark?: string | null;
  isCertificateRequired?: boolean;
  certificateType?: number;
  issuedCertificateGuid?: string | null;
  documents: RtsApplicationDocumentItem[];
  applicationDetails: RtsApplicationViewDetailField[];
}

export type RtsApplicationViewDetailsApiResponse =
  RtsApplicationApprovalSuccessResponse<RtsApplicationViewDetailsItem>;

export interface RtsApplicationApprovalStage {
  approvalFlowStageId: number;
  stageOrder: number;
  stageName: string;
  status: string;
  remark: string | null;
  userName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  createdDate?: string | null;
  isCurrentStage: boolean;
  isFinalStage?: boolean;
  assignedToName?: string | null;
  assignedToRole?: string | null;
  completedDate?: string | null;
}

export interface RtsApplicationApprovalStagesItem {
  totalApprovalStages: number;
  completedStages: number;
  isRevertedToCitizen: boolean;
  approvalStages: RtsApplicationApprovalStage[];
}

export type RtsApplicationApprovalStagesApiResponse =
  RtsApplicationApprovalSuccessResponse<RtsApplicationApprovalStagesItem>;

export interface RtsApplicationVerificationItem {
  applicationId: number;
  applicationNo: string;
  applicationStatus: string;
  approvalFlowId: number;
  stageId: number;
  stageName: string;
  stageOrder: number;
  slaDays: number;
  isFinalStage: boolean;
  officerId: number | null;
  officerName: string | null;
  firstName: string | null;
  lastName: string | null;
  officerEmail: string | null;
  isAssignedOfficer: boolean;
  canVerifyDocument: boolean;
  canApprove: boolean;
  canReject: boolean;
  canReturn: boolean;
  canPay: boolean;
  canEdit: boolean;
  canViewNoteSheet: boolean;
  canIssueCertificate: boolean;
  isManualCertificate: boolean;
  canViewCertificate: boolean;
  canUploadDocument?: boolean;
  isPaymentAfterApproval?: boolean;
  certificateType?: number;
  isCertificateRequired?: boolean;
  /**
   * Resolved post-approval officers that may collect a deferred payment.
   * An empty list means no officer has this permission for the application.
   */
  collectPaymentByUserIds?: number[];
  /** Resolved post-approval officers that may issue the certificate. */
  issueCertificateByUserIds?: number[];
  serviceId?: number | null;
  serviceName?: string | null;
  serviceFees?: number | null;
  feesRequired?: boolean;
  paymentTransactionId?: number | null;
  payableFee?: number | null;
  hasPaymentTransaction?: boolean;
  isPaid?: boolean;
  paymentStatus?: string | null;
  receiptNo?: string | null;
}

export type RtsApplicationVerificationApiResponse =
  RtsApplicationApprovalSuccessResponse<RtsApplicationVerificationItem>;

export interface RtsStageDocumentItem {
  bindingId: number;
  documentId: number;
  documentGuid: string;
  documentTitle?: string | null;
  fileName?: string | null;
  originalFileName?: string | null;
  fileSizeBytes: number;
  remarks?: string | null;
  uploadedByUserId: number;
  uploadedByUserName?: string | null;
  uploadedByFullName?: string | null;
  uploadedDate?: string | null;
  /** Optional evidence metadata. The current endpoint may omit these fields;
   * the UI keeps a compatible all-documents view until the stage-evidence
   * contract is deployed. */
  approvalFlowStageId?: number | null;
  stageId?: number | null;
  stageOrder?: number | null;
  stageName?: string | null;
  evidenceType?: 'InspectionDocument' | 'SitePhoto' | string | null;
  caption?: string | null;
  capturedAt?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface RtsApplicationApprovalFieldValuePayload {
  isActive: boolean;
  updatedBy: number;
  fieldDefinitionId: number;
  textValue: string | null;
  numberValue: number | null;
  dateValue: string | null;
  booleanValue: boolean | null;
  documentGuid: string | null;
}

/**
 * Request body for workflow actions handled by UpdateRTSApplicationProcessDto.
 * The backend determines the resulting workflow status from the current stage.
 */
export interface RtsApplicationApprovalProcessPayload {
  isActive: boolean;
  updatedBy: number;
  applicationId: number;
  remark: string;
  issuedCertificateGuid?: string | null;
}

/** Request body for PUT /{applicationId}/verify-and-correct. */
export interface RtsApplicationApprovalFieldUpdatePayload {
  isActive: boolean;
  updatedBy: number;
  remark: string;
  fieldValue: RtsApplicationApprovalFieldValuePayload[];
}

export interface RtsApplicationApprovalDecisionItem {
  status: string;
  remark: string | null;
  applicationId: number;
  applicationNo: string;
}

export type RtsApplicationApprovalDecisionResponse =
  RtsApplicationApprovalSuccessResponse<RtsApplicationApprovalDecisionItem>;
