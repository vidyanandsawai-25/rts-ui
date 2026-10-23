import "server-only";

import { apiClient } from "@/services/api.service";
import type {
  CertificateAvailableTag,
  CertificatePreviewRequest,
  CertificatePreviewResponse,
  CertificateVerificationResponse,
  CreateRTSCertificateLibraryTemplateInput,
  CreateRTSCertificateTemplateInput,
  IssueCertificateRequest,
  RTSCertificateTemplate,
  RTSCertificateLibraryTemplate,
  RTSIssuedCertificate,
  RTSIssuedCertificateAvailability,
  UpdateRTSCertificateTemplateInput,
  UpdateRTSCertificateLibraryTemplateInput,
  DigitalSignatureMetadata,
} from "@/types/rts/certificate.types";

function extractItems<T>(data: unknown): T {
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if ("items" in obj && obj.items !== undefined && obj.items !== null) {
      return obj.items as T;
    }
    if ("data" in obj && obj.data !== undefined && obj.data !== null) {
      return obj.data as T;
    }
  }
  return data as T;
}

export async function getAllCertificateTemplates(): Promise<RTSCertificateTemplate[]> {
  const response = await apiClient.get<unknown>("/rts-certificate/service-configurations", {
    cache: "no-store",
  }, false);

  if (!response.success || !response.data) {
    return [];
  }

  return extractItems<RTSCertificateTemplate[]>(response.data) ?? [];
}

export async function getCertificateTemplateById(id: number): Promise<RTSCertificateTemplate | null> {
  const response = await apiClient.get<unknown>(`/rts-certificate/service-configurations/${id}`, {
    cache: "no-store",
  }, false);

  return response.success && response.data ? extractItems<RTSCertificateTemplate>(response.data) : null;
}

export async function getCertificateTemplateByServiceId(serviceId: number): Promise<RTSCertificateTemplate | null> {
  const response = await apiClient.get<unknown>(`/rts-certificate/service-configurations/by-service/${serviceId}`, {
    cache: "no-store",
  }, false);

  return response.success && response.data ? extractItems<RTSCertificateTemplate>(response.data) : null;
}

export async function getAvailableTagsForService(serviceId: number): Promise<CertificateAvailableTag[]> {
  const response = await apiClient.get<unknown>(`/rts-certificate/service-configurations/available-tags/${serviceId}`, {
    cache: "no-store",
  }, false);

  return response.success && response.data ? extractItems<CertificateAvailableTag[]>(response.data) : [];
}

export async function createCertificateTemplate(
  payload: CreateRTSCertificateTemplateInput
): Promise<RTSCertificateTemplate> {
  const response = await apiClient.post<unknown>("/rts-certificate/service-configurations", payload, undefined, false);

  if (!response.success || !response.data) {
    throw new Error(response.error || "Failed to create certificate template");
  }

  return extractItems<RTSCertificateTemplate>(response.data);
}

export async function updateCertificateTemplate(
  id: number,
  payload: UpdateRTSCertificateTemplateInput
): Promise<RTSCertificateTemplate> {
  const response = await apiClient.put<unknown>(`/rts-certificate/service-configurations/${id}`, payload, undefined, false);

  if (!response.success || !response.data) {
    throw new Error(response.error || "Failed to update certificate template");
  }

  return extractItems<RTSCertificateTemplate>(response.data);
}

export async function deleteCertificateTemplate(id: number): Promise<boolean> {
  const response = await apiClient.delete<unknown>(`/rts-certificate/service-configurations/${id}`, undefined, false);
  return response.success && !!response.data;
}

export async function getAllCertificateLibraryTemplates(): Promise<RTSCertificateLibraryTemplate[]> {
  const response = await apiClient.get<unknown>("/rts-certificate-templates", {
    cache: "no-store",
  }, false);
  return response.success && response.data
    ? extractItems<RTSCertificateLibraryTemplate[]>(response.data) ?? []
    : [];
}

export async function getCertificateLibraryTemplateById(
  id: number
): Promise<RTSCertificateLibraryTemplate | null> {
  const response = await apiClient.get<unknown>(`/rts-certificate-templates/${id}`, {
    cache: "no-store",
  }, false);
  return response.success && response.data
    ? extractItems<RTSCertificateLibraryTemplate>(response.data)
    : null;
}

export async function createCertificateLibraryTemplate(
  payload: CreateRTSCertificateLibraryTemplateInput
): Promise<RTSCertificateLibraryTemplate> {
  const response = await apiClient.post<unknown>("/rts-certificate-templates", payload, undefined, false);
  if (!response.success || !response.data) {
    throw new Error(response.error || "Failed to create reusable certificate template");
  }
  return extractItems<RTSCertificateLibraryTemplate>(response.data);
}

export async function updateCertificateLibraryTemplate(
  id: number,
  payload: UpdateRTSCertificateLibraryTemplateInput
): Promise<RTSCertificateLibraryTemplate> {
  const response = await apiClient.put<unknown>(`/rts-certificate-templates/${id}`, payload, undefined, false);
  if (!response.success || !response.data) {
    throw new Error(response.error || "Failed to update reusable certificate template");
  }
  return extractItems<RTSCertificateLibraryTemplate>(response.data);
}

export async function deleteCertificateLibraryTemplate(id: number): Promise<boolean> {
  const response = await apiClient.delete<unknown>(`/rts-certificate-templates/${id}`, undefined, false);
  return response.success && response.data
    ? Boolean(extractItems<boolean>(response.data))
    : false;
}

export async function getCertificatePreview(
  payload: CertificatePreviewRequest
): Promise<CertificatePreviewResponse> {
  const response = await apiClient.post<unknown>("/rts-certificate/preview", payload, undefined, false);

  if (!response.success || !response.data) {
    throw new Error(response.error || "Failed to generate certificate preview");
  }

  return extractItems<CertificatePreviewResponse>(response.data);
}

export async function issueCertificate(
  payload: IssueCertificateRequest
): Promise<RTSIssuedCertificate> {
  const response = await apiClient.post<unknown>("/rts-certificate/issue", payload, undefined, false);

  if (!response.success || !response.data) {
    throw new Error(response.error || "Failed to issue certificate");
  }

  return extractItems<RTSIssuedCertificate>(response.data);
}

export async function getIssuedCertificateAvailabilityByApplicationNo(
  applicationNo: string
): Promise<RTSIssuedCertificateAvailability> {
  const normalizedApplicationNo = applicationNo.trim();
  if (!normalizedApplicationNo) {
    return { status: "unavailable", error: "Application number is required." };
  }

  try {
    const response = await apiClient.get<unknown>(
      `/rts-certificate/by-application/${encodeURIComponent(normalizedApplicationNo)}`,
      { cache: "no-store" },
      false
    );

    if (response.success && response.data) {
      return {
        status: "issued",
        certificate: extractItems<RTSIssuedCertificate>(response.data),
      };
    }

    if (response.statusCode === 404) {
      return { status: "not-issued" };
    }

    return {
      status: "unavailable",
      error: response.error || "Unable to check certificate availability.",
    };
  } catch (error) {
    return {
      status: "unavailable",
      error: error instanceof Error ? error.message : "Unable to check certificate availability.",
    };
  }
}

/**
 * Legacy convenience helper retained for existing callers that only need the
 * issued record. New citizen-facing code should use the availability result.
 */
export async function getIssuedCertificateByApplicationNo(
  applicationNo: string
): Promise<RTSIssuedCertificate | null> {
  const availability = await getIssuedCertificateAvailabilityByApplicationNo(applicationNo);
  return availability.status === "issued" ? availability.certificate : null;
}

export async function getIssuedCertificateByGuid(
  certificateGuid: string
): Promise<RTSIssuedCertificate | null> {
  const response = await apiClient.get<unknown>(`/rts-certificate/by-guid/${encodeURIComponent(certificateGuid)}`, {
    cache: "no-store",
  }, false);

  return response.success && response.data ? extractItems<RTSIssuedCertificate>(response.data) : null;
}

export async function verifyCertificatePublic(
  certificateGuid: string
): Promise<CertificateVerificationResponse> {
  const response = await apiClient.get<unknown>(`/rts-certificate-verification/verify/${encodeURIComponent(certificateGuid)}`, {
    cache: "no-store",
  }, false);

  if (!response.success || !response.data) {
    return {
      isValid: false,
      certificateGuid,
      message: response.error || "सदर प्रमाणपत्र पडताळणी अयशस्वी ठरली आहे.",
      isDigitallySigned: false,
    };
  }

  return extractItems<CertificateVerificationResponse>(response.data);
}

export async function getDscMetadata(): Promise<DigitalSignatureMetadata | null> {
  try {
    const response = await apiClient.get<unknown>('/rts-certificate/dsc-metadata', {
      cache: 'no-store',
    }, false);
    return response.success && response.data ? extractItems<DigitalSignatureMetadata>(response.data) : null;
  } catch {
    return null;
  }
}
