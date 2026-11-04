'use client';

import React, { useState, useEffect } from 'react';
import { IndianRupee, Receipt, AlertCircle, CreditCard, Lock } from 'lucide-react';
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
          setPaymentModesError(res.error || 'पेमेंट प्रकार उपलब्ध नाहीत. कृपया पुन्हा प्रयत्न करा.');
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
          setPaymentModesError('पेमेंट प्रकार लोड करता आले नाहीत. कृपया पुन्हा प्रयत्न करा.');
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingPaymentModes(false);
      });

    return () => {
      isMounted = false;
    };
  }, [open]);

  if (!open) return null;

  const selectedPaymentMode = paymentModes.find((mode) => mode.modeCode === paymentMode);
  const selectedPaymentModeLabel = selectedPaymentMode
    ? `${selectedPaymentMode.modeNameMr} (${selectedPaymentMode.modeNameEn})`
    : paymentMode;
  const isCashPayment = paymentMode === 'CASH';
  const paymentModeOptions = paymentModes.map((mode) => {
    const PaymentModeIcon = resolveIcon(mode.iconName, mode.modeNameEn);

    return {
      value: mode.modeCode,
      label: `${mode.modeNameMr} (${mode.modeNameEn})`,
      icon: <PaymentModeIcon className="h-4 w-4 text-emerald-700" aria-hidden="true" />,
    };
  });
  const bankOptions = [
    ...banks.map((bank) => ({
      value: String(bank.id),
      label: `${bank.bankName}${bank.bankCode ? ` (${bank.bankCode})` : ''}`,
    })),
    { value: 'OTHER', label: 'इतर बँक (Other Bank - Type manually)' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);

    if (amount <= 0) {
      setErrorMessage('कृपया वैध शुल्क रक्कम टाका.');
      return;
    }

    if (paymentModes.length === 0) {
      setErrorMessage('पेमेंट प्रकार उपलब्ध नसल्यामुळे शुल्क नोंदवता येत नाही.');
      return;
    }

    if (!selectedPaymentMode) {
      setErrorMessage('निवडलेला पेमेंट प्रकार वैध नाही. कृपया पुन्हा निवडा.');
      return;
    }

    if (!isCashPayment && !instrumentNo.trim()) {
      setErrorMessage(`${selectedPaymentModeLabel} साठी क्रमांक (Cheque / DD / Slip No) आवश्यक आहे.`);
      return;
    }

    if (!isCashPayment && !instrumentDate) {
      setErrorMessage('इन्स्ट्रुमेंटचा दिनांक (Instrument Date) आवश्यक आहे.');
      return;
    }

    if (!isCashPayment && !bankName.trim()) {
      setErrorMessage('बँकेचे नाव (Bank Name) आवश्यक आहे.');
      return;
    }

    if (!remarks.trim()) {
      setErrorMessage('काऊंटर अधिकारी शेरा (Counter Officer Remark) आवश्यक आहे.');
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
        setErrorMessage(res.error || 'ऑफलाइन शुल्क नोंदणी अयशस्वी झाली.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'ऑफलाइन शुल्क नोंदणी अयशस्वी झाली.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="md"
      bodyClassName="transition-[padding] duration-200 [&:has([role=combobox][aria-expanded='true'])]:pb-22"
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-sm">
            <IndianRupee className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Record Counter Payment / ऑफलाइन शुल्क नोंदणी</h3>
            <p className="text-xs text-slate-500 font-medium">नागरी सुविधा केंद्र (CFC) / काऊंटर शुल्क स्वीकृती</p>
          </div>
        </div>
      }
      footer={
        <div className="flex items-center justify-between w-full">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            रद्द करा (Cancel)
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSubmit}
            disabled={isSubmitting || isLoadingPaymentModes || paymentModes.length === 0}
            icon={Receipt}
            className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
          >
            {isSubmitting ? 'नोंद होत आहे...' : 'शुल्क स्वीकारा व पावती द्या'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 py-1">
        {/* Application Info Card */}
        <div className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50/80 to-slate-50 p-3.5 text-xs text-slate-700">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div>
              <span className="text-slate-500 font-medium block">अर्ज क्रमांक (App No)</span>
              <span className="font-extrabold text-blue-900">{applicationNo}</span>
            </div>
            {serviceName && (
              <div>
                <span className="text-slate-500 font-medium block">सेवा (Service)</span>
                <span className="font-bold text-slate-800 truncate block" title={serviceName}>{serviceName}</span>
              </div>
            )}
            {applicantName && (
              <div>
                <span className="text-slate-500 font-medium block">अर्जदार (Applicant)</span>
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
            <Label className="mb-1 block text-xs font-bold text-slate-700">
              पेमेंट प्रकार (Payment Mode) <span className="text-rose-500">*</span>
            </Label>
            <Select
              value={paymentMode}
              onChange={(_, value) => setPaymentMode(value)}
              options={paymentModeOptions}
              placeholder={isLoadingPaymentModes ? 'पेमेंट प्रकार लोड होत आहेत...' : 'पेमेंट प्रकार निवडा'}
              disabled={isLoadingPaymentModes || paymentModes.length === 0}
              selectSize="sm"
              ariaLabel="पेमेंट प्रकार (Payment Mode)"
            />
            {paymentModesError && (
              <p className="mt-1 text-[11px] font-medium text-rose-600">{paymentModesError}</p>
            )}
          </div>

          {/* Amount */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <Label className="block text-xs font-bold text-slate-700">
                शुल्क रक्कम (Amount ₹) <span className="text-rose-500">*</span>
              </Label>
              {isFeeFixed && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                  <Lock className="w-2.5 h-2.5 text-amber-600" />
                  शासकीय निश्चित शुल्क (Locked)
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
              title={isFeeFixed ? "Amount is locked to the official government fee." : undefined}
              placeholder="रक्कम टाका"
              className={`text-xs font-bold ${
                isFeeFixed
                  ? 'bg-slate-100 text-emerald-900 border-slate-300 cursor-not-allowed select-none'
                  : 'text-emerald-800'
              }`}
            />
            {isFeeFixed ? (
              <p className="mt-1 text-[11px] font-medium text-slate-500 flex items-center gap-1">
                <span>🔒</span>
                <span>या सेवेचे शुल्क शासकीय नियमांनुसार निश्चित आहे, बदलता येणार नाही.</span>
              </p>
            ) : (
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                लागू असलेले शुल्क रक्कम टाका.
              </p>
            )}
          </div>
        </div>

        {/* Conditional Instrument Fields */}
        {!isCashPayment && paymentModes.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-blue-600" />
              <span>{selectedPaymentModeLabel} तपशील (Instrument Details)</span>
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  {paymentMode === 'CHEQUE' ? 'धनादेश क्र. (Cheque No.)' : paymentMode === 'DD' ? 'डीडी क्र. (DD No.)' : 'चलन / ट्रान्झॅक्शन क्र.'} <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={instrumentNo}
                  onChange={(e) => setInstrumentNo(e.target.value)}
                  placeholder="उदा. 482910"
                  className="text-xs"
                />
              </div>

              <div>
                <Label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  दिनांक (Date) <span className="text-rose-500">*</span>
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
                  बँकेचे नाव (Bank Name) <span className="text-rose-500">*</span>
                </Label>
                {banks.length > 0 ? (
                  <div className="space-y-1.5">
                    <SearchSelect
                      id="offline-payment-bank"
                      name="offline-payment-bank"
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
                      placeholder="बँक शोधा किंवा निवडा (Search or Select Bank)"
                      label="बँकेचे नाव (Bank Name)"
                      required
                      inputMode="search"
                      openOnFocus
                      className="text-xs"
                    />
                    {isOtherBank && (
                      <Input
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="बँकेचे नाव लिहा (Type Bank Name)"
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
                    placeholder="उदा. SBI, Bank of Maharashtra"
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
            काऊंटर शेरा / टीप (Counter Officer Remark) <span className="text-rose-500">*</span>
          </Label>
          <TextArea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="उदा. काऊंटर क्र. २ वर रोख जमा केले..."
            className="text-xs"
            required
          />
        </div>
      </form>
    </Modal>
  );
};
