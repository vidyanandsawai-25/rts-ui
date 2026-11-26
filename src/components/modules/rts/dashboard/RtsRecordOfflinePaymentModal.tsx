'use client';

import React, { useState, useEffect } from 'react';
import { IndianRupee, Receipt, AlertCircle, CreditCard, Lock } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Modal, Button, Input, Select, TextArea, Label } from '@/components/common';
import { SearchSelect } from '@/components/common/SearchSelect';
import { recordOfflinePaymentAction, getBanksAction, getPaymentModesAction } from '@/app/[locale]/service/payment/actions';
import type { PaymentReceiptResult, RTSBankLookup, RTSPaymentModeLookup } from '@/lib/api/rts/rtspayment.service';
import { resolveIcon } from '@/lib/utils/icon-mapping';
import { isCounterPaymentModeAllowed } from '@/lib/utils/rts/rts-payment.config';

interface RtsRecordOfflinePaymentModalProps {
  open: boolean;
  onClose: () => void;
  applicationId: number;
  applicationNo: string;
  serviceName?: string;
  payableFee?: number | null;
  applicantName?: string;
  onSuccess: (receipt: PaymentReceiptResult) => void;
}

export const RtsRecordOfflinePaymentModal: React.FC<RtsRecordOfflinePaymentModalProps> = ({
  open,
  onClose,
  applicationId,
  applicationNo,
  serviceName,
  payableFee,
  applicantName,
  onSuccess,
}) => {
  const t = useTranslations('rts.applicationDashboard.processDrawer.offlinePayment');
  const locale = useLocale();
  const isFeeFixed = typeof payableFee === 'number' && payableFee > 0;
  const defaultAmount = typeof payableFee === 'number' && payableFee >= 0 ? payableFee : 0;
  const [paymentMode, setPaymentMode] = useState<string>('Cash');
  const [amount, setAmount] = useState<number>(defaultAmount);
  const [instrumentNo, setInstrumentNo] = useState<string>('');
  const [instrumentDate, setInstrumentDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [banks, setBanks] = useState<RTSBankLookup[]>([]);
  const [paymentModes, setPaymentModes] = useState<RTSPaymentModeLookup[]>([]);
  const [isLoadingPaymentModes, setIsLoadingPaymentModes] = useState(false);
  const [paymentModesError, setPaymentModesError] = useState<string | null>(null);
  const [selectedBankId, setSelectedBankId] = useState<number | undefined>(undefined);
  const [bankName, setBankName] = useState<string>('');
  const [isOtherBank, setIsOtherBank] = useState<boolean>(false);
  const [remarks, setRemarks] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof payableFee === 'number' && payableFee >= 0) {
      setAmount(payableFee);
    }
  }, [payableFee, open]);

  useEffect(() => {
    let isMounted = true;
    getBanksAction().then((res) => {
      if (isMounted && res.success && res.data && res.data.length > 0) {
        setBanks(res.data);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    let isMounted = true;
    setIsLoadingPaymentModes(true);
    setPaymentModesError(null);

    void getPaymentModesAction()
      .then((res) => {
        if (!isMounted) return;

        const activeModes = ((res.success ? res.data : undefined) ?? [])
          .filter((mode) => isCounterPaymentModeAllowed(mode.modeCode));
        if (activeModes.length === 0) {
          setPaymentModes([]);
          setPaymentModesError(res.error || t('errors.paymentModesUnavailable'));
          return;
        }

        setPaymentModes(activeModes);
        setPaymentMode((currentMode) => {
          if (activeModes.some((mode) => mode.modeCode === currentMode)) return currentMode;
          return activeModes.find((mode) => mode.modeCode === 'CASH')?.modeCode ?? activeModes[0].modeCode;
        });
      })
      .catch(() => {
        if (isMounted) {
          setPaymentModes([]);
          setPaymentModesError(t('errors.paymentModesLoadFailed'));
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingPaymentModes(false);
      });

    return () => {
      isMounted = false;
    };
  }, [open, t]);

  if (!open) return null;

  const selectedPaymentMode = paymentModes.find((mode) => mode.modeCode === paymentMode);
  const getPaymentModeLabel = (mode: RTSPaymentModeLookup) =>
    locale === 'mr' && mode.modeNameMr ? mode.modeNameMr : mode.modeNameEn || mode.modeCode;
  const selectedPaymentModeLabel = selectedPaymentMode
    ? getPaymentModeLabel(selectedPaymentMode)
    : paymentMode;
  const isCashPayment = paymentMode === 'CASH';
  const paymentModeOptions = paymentModes.map((mode) => {
    const PaymentModeIcon = resolveIcon(mode.iconName, mode.modeNameEn);

    return {
      value: mode.modeCode,
      label: getPaymentModeLabel(mode),
      icon: <PaymentModeIcon className="h-4 w-4 text-emerald-700" aria-hidden="true" />,
    };
  });
  const bankOptions = [
    ...banks.map((bank) => ({
      value: String(bank.id),
      label: `${bank.bankName}${bank.bankCode ? ` (${bank.bankCode})` : ''}`,
    })),
    { value: 'OTHER', label: t('otherBank') },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);

    if (amount <= 0) {
      setErrorMessage(t('errors.validAmountRequired'));
      return;
    }

    if (paymentModes.length === 0) {
      setErrorMessage(t('errors.paymentModesUnavailable'));
      return;
    }

    if (!selectedPaymentMode) {
      setErrorMessage(t('errors.paymentModeInvalid'));
      return;
    }

    if (!isCashPayment && !instrumentNo.trim()) {
      setErrorMessage(t('errors.instrumentNumberRequired', { mode: selectedPaymentModeLabel }));
      return;
    }

    if (!isCashPayment && !instrumentDate) {
      setErrorMessage(t('errors.instrumentDateRequired'));
      return;
    }

    if (!isCashPayment && !bankName.trim()) {
      setErrorMessage(t('errors.bankNameRequired'));
      return;
    }

    if (!remarks.trim()) {
      setErrorMessage(t('errors.counterRemarkRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await recordOfflinePaymentAction({
        applicationId,
        paymentMode,
        paymentModeId: selectedPaymentMode.id,
        amount,
        instrumentNo: instrumentNo.trim() || undefined,
        instrumentDate: !isCashPayment ? instrumentDate : undefined,
        bankId: selectedBankId,
        bankName: bankName.trim() || undefined,
        remarks: remarks.trim() || undefined,
      });

      if (res.success && res.data) {
        onClose();
        onSuccess(res.data);
      } else {
        setErrorMessage(res.error || t('errors.recordFailed'));
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('errors.recordFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="lg"
      contentClassName="max-h-[calc(100dvh-1rem)] sm:max-h-[85vh]"
      headerClassName="px-4 py-3 sm:px-6 sm:py-4"
      bodyClassName="min-h-0 p-4 sm:min-h-[500px] sm:p-6"
      footerClassName="px-4 py-3 sm:px-6 sm:py-4"
      title={
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-sm">
            <IndianRupee className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-sm font-bold text-slate-900 sm:text-base">{t('title')}</span>
            <span className="block text-[11px] font-medium leading-4 text-slate-500 sm:text-xs">{t('subtitle')}</span>
          </div>
        </div>
      }
      footer={
        <div className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-3 text-xs sm:px-4 sm:text-sm"
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSubmit}
            disabled={isSubmitting || isLoadingPaymentModes || paymentModes.length === 0}
            icon={Receipt}
            className="min-w-0 whitespace-normal bg-emerald-700 px-3 text-xs font-bold leading-4 hover:bg-emerald-800 sm:px-4 sm:text-sm"
          >
            {isSubmitting ? t('submitting') : t('submit')}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 py-0.5 sm:py-1">
        {/* Application Info Card */}
        <div className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50/80 to-slate-50 p-3.5 text-xs text-slate-700">
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-3">
            <div>
              <span className="text-slate-500 font-medium block">{t('applicationNo')}</span>
              <span className="font-extrabold text-blue-900">{applicationNo}</span>
            </div>
            {serviceName && (
              <div className="min-w-0">
                <span className="text-slate-500 font-medium block">{t('service')}</span>
                <span className="font-bold text-slate-800 truncate block" title={serviceName}>{serviceName}</span>
              </div>
            )}
            {applicantName && (
              <div className="col-span-2 sm:col-span-1">
                <span className="text-slate-500 font-medium block">{t('applicant')}</span>
                <span className="font-bold text-slate-800">{applicantName}</span>
              </div>
            )}
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Payment Mode */}
          <div>
            <Label className="mb-2.5 block text-xs font-bold text-slate-700">
              {t('paymentMode')} <span className="text-rose-500">*</span>
            </Label>
            <Select
              value={paymentMode}
              onChange={(_, value) => setPaymentMode(value)}
              options={paymentModeOptions}
              placeholder={isLoadingPaymentModes ? t('paymentModesLoading') : t('selectPaymentMode')}
              disabled={isLoadingPaymentModes || paymentModes.length === 0}
              selectSize="sm"
              ariaLabel={t('paymentMode')}
            />
            {paymentModesError && (
              <p className="mt-1 text-[11px] font-medium text-rose-600">{paymentModesError}</p>
            )}
          </div>

          {/* Amount */}
          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
              <Label className="block text-xs font-bold text-slate-700">
                {t('amount')} <span className="text-rose-500">*</span>
              </Label>
              {isFeeFixed && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                  <Lock className="w-2.5 h-2.5 text-amber-600" />
                  {t('locked')}
                </span>
              )}
            </div>
            <Input
              type="number"
              min={1}
              step={1}
              value={amount > 0 ? amount.toString() : ''}
              onChange={(e) => {
                if (!isFeeFixed) {
                  setAmount(Number(e.target.value));
                }
              }}
              readOnly={isFeeFixed}
              aria-readonly={isFeeFixed}
              title={isFeeFixed ? t('amountLockedTitle') : undefined}
              placeholder={t('enterAmount')}
              className={`text-xs font-bold ${
                isFeeFixed
                  ? 'bg-slate-100 text-emerald-900 border-slate-300 cursor-not-allowed select-none'
                  : 'text-emerald-800'
              }`}
            />
            {isFeeFixed ? (
              <p className="mt-1 text-[11px] font-medium text-slate-500 flex items-center gap-1">
                <span>🔒</span>
                <span>{t('lockedFeeDescription')}</span>
              </p>
            ) : (
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                {t('applicableFeeDescription')}
              </p>
            )}
          </div>
        </div>

        {/* Conditional Instrument Fields */}
        {!isCashPayment && paymentModes.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-blue-600" />
              <span>{t('instrumentDetails', { mode: selectedPaymentModeLabel })}</span>
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  {paymentMode === 'CHEQUE'
                    ? t('chequeNumber')
                    : paymentMode === 'DD'
                      ? t('ddNumber')
                      : t('instrumentNumber')}{' '}
                  <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={instrumentNo}
                  onChange={(e) => setInstrumentNo(e.target.value)}
                  placeholder={t('instrumentNumberPlaceholder')}
                  className="text-xs"
                />
              </div>

              <div>
                <Label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  {t('instrumentDate')} <span className="text-rose-500">*</span>
                </Label>
                <Input
                  type="date"
                  value={instrumentDate}
                  onChange={(e) => setInstrumentDate(e.target.value)}
                  className="text-xs"
                  required
                />
              </div>

              <div>
                <Label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  {t('bankName')} <span className="text-rose-500">*</span>
                </Label>
                {banks.length > 0 ? (
                  <div className="space-y-1.5">
                    <SearchSelect
                      id="offline-payment-bank"
                      name="offline-payment-bank"
                      menuPlacement="top"
                      value={isOtherBank ? 'OTHER' : (selectedBankId ? String(selectedBankId) : '')}
                      onChange={(_, value) => {
                        const val = value;
                        if (val === 'OTHER') {
                          setIsOtherBank(true);
                          setSelectedBankId(undefined);
                          setBankName('');
                        } else if (!val) {
                          setIsOtherBank(false);
                          setSelectedBankId(undefined);
                          setBankName('');
                        } else {
                          setIsOtherBank(false);
                          const bId = Number(val);
                          setSelectedBankId(bId);
                          const found = banks.find((b) => b.id === bId);
                          setBankName(found?.bankName || '');
                        }
                      }}
                      options={bankOptions}
                      placeholder={t('searchOrSelectBank')}
                      required
                      inputMode="search"
                      openOnFocus
                      className="text-xs"
                    />
                    {isOtherBank && (
                      <Input
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder={t('typeBankName')}
                        className="text-xs"
                        required
                        autoFocus
                      />
                    )}
                  </div>
                ) : (
                  <Input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder={t('bankNamePlaceholder')}
                    className="text-xs"
                    required
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Remarks */}
        <div>
          <Label className="mb-1 block text-xs font-bold text-slate-700">
            {t('counterOfficerRemark')} <span className="text-rose-500">*</span>
          </Label>
          <TextArea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={t('counterOfficerRemarkPlaceholder')}
            className="text-xs"
            required
          />
        </div>
      </form>
    </Modal>
  );
};
