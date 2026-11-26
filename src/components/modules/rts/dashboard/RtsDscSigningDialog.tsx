"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Modal } from "@/components/common";
import { fetchDscMetadataAction } from "@/app/[locale]/rts/dashboard/rts-applications/actions";
import type { DigitalSignatureMetadata } from "@/types/rts/certificate.types";

interface RtsDscSigningDialogProps {
  isOpen: boolean;
  applicationNo: string;
  isSigning: boolean;
  onClose: () => void;
  onSignAndIssue: () => void;
}

type DscStatus = "loading" | "ready" | "unavailable" | "error";

const formatDateTime = (value?: string) => {
  if (!value) return "—";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

export default function RtsDscSigningDialog({
  isOpen,
  applicationNo,
  isSigning,
  onClose,
  onSignAndIssue,
}: RtsDscSigningDialogProps) {
  const t = useTranslations("rts.applicationDashboard.processDrawer.certificateApproval");
  const [status, setStatus] = useState<DscStatus>("loading");
  const [metadata, setMetadata] = useState<DigitalSignatureMetadata | null>(null);
  const [isConfirmed, setIsConfirmed] = useState(false);

  const isExpired = useMemo(() => {
    if (!metadata?.validTo) return false;
    const validTo = new Date(metadata.validTo);
    return !Number.isNaN(validTo.getTime()) && validTo.getTime() <= Date.now();
  }, [metadata?.validTo]);

  const isReady = Boolean(
    status === "ready" && metadata?.isAvailable && metadata.hasPrivateKey && !isExpired
  );

  const checkSigningService = useCallback(async () => {
    setStatus("loading");
    setMetadata(null);
    setIsConfirmed(false);

    try {
      const response = await fetchDscMetadataAction();
      if (!response.success || !response.data) {
        setStatus("unavailable");
        return;
      }

      setMetadata(response.data);
      setStatus(
        response.data.isAvailable && response.data.hasPrivateKey ? "ready" : "unavailable"
      );
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void checkSigningService();
  }, [isOpen, checkSigningService]);

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      maxWidth="md"
      title={
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
            <KeyRound className="h-4.5 w-4.5" />
          </span>
          <span className="text-base font-bold text-slate-900">{t("dscDialogTitle")}</span>
        </div>
      }
      subtitle={t("dscDialogDescription", { applicationNo })}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSigning}>
            {t("cancel")}
          </Button>
          <Button
            type="button"
            variant="success"
            icon={ShieldCheck}
            isLoading={isSigning}
            disabled={!isReady || !isConfirmed || isSigning}
            onClick={onSignAndIssue}
          >
            {t("dscSignAndIssue")}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {status === "loading" && (
          <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-blue-700" />
            <p className="mt-3 text-sm font-semibold text-slate-700">{t("dscChecking")}</p>
          </div>
        )}

        {status === "ready" && metadata && (
          <>
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-bold text-emerald-900">{t("dscReady")}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-emerald-800">{t("dscReadyDescription")}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-900">{t("dscTokenPrompt")}</p>
              </div>
            </div>

            <dl className="grid grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white text-xs sm:grid-cols-2">
              <div className="border-b border-slate-100 p-3 sm:border-r">
                <dt className="font-medium text-slate-500">{t("dscSigner")}</dt>
                <dd className="mt-1 break-words font-bold text-slate-900">{metadata.signerName || "—"}</dd>
              </div>
              <div className="border-b border-slate-100 p-3">
                <dt className="font-medium text-slate-500">{t("dscIssuer")}</dt>
                <dd className="mt-1 break-words font-semibold text-slate-800">{metadata.issuer || "—"}</dd>
              </div>
              <div className="border-b border-slate-100 p-3 sm:border-b-0 sm:border-r">
                <dt className="font-medium text-slate-500">{t("dscSerialNumber")}</dt>
                <dd className="mt-1 break-all font-mono text-[11px] font-semibold text-slate-800">{metadata.serialNumber || "—"}</dd>
              </div>
              <div className="p-3">
                <dt className="font-medium text-slate-500">{t("dscValidUntil")}</dt>
                <dd className="mt-1 font-semibold text-slate-800">{formatDateTime(metadata.validTo)}</dd>
              </div>
            </dl>

            {isExpired ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t("dscExpired")}</span>
              </div>
            ) : (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900">
                <input
                  type="checkbox"
                  checked={isConfirmed}
                  onChange={(event) => setIsConfirmed(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-blue-300 text-blue-700 focus:ring-blue-600"
                />
                <span>{t("dscConfirmation")}</span>
              </label>
            )}
          </>
        )}

        {(status === "unavailable" || status === "error") && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
            <AlertCircle className="mx-auto h-6 w-6 text-amber-600" />
            <p className="mt-2 text-sm font-bold text-amber-950">{t("dscUnavailable")}</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-amber-800">{t("dscUnavailableDescription")}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={() => void checkSigningService()}
              className="mt-3"
            >
              {t("dscRetry")}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
