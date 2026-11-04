'use client';

import { useEffect, useMemo, useState } from 'react';
import { Layers3, ListFilter, X } from 'lucide-react';
import { Button, CancelButton, Drawer, Label, Select } from '@/components/common';
import type { RtsDepartmentApiItem } from '@/types/rts/departments.types';

type ServiceOption = {
  id: number;
  serviceName: string;
  serviceNameLocal?: string | null;
  departmentId: number;
};

const selectClass =
  'w-full [&_button]:!h-10 [&_button]:!rounded-lg [&_button]:!border-slate-300 [&_button]:!bg-white [&_button]:!px-3 [&_button]:!text-sm';

interface RtsFieldServicePickerDrawerProps {
  open: boolean;
  departments: RtsDepartmentApiItem[];
  services: ServiceOption[];
  locale: string;
  initialDepartmentId?: number;
  onClose: () => void;
  onContinue: (serviceId: number) => void;
}

/** Selects a service before opening the empty form editor for that service. */
export default function RtsFieldServicePickerDrawer({
  open,
  departments,
  services,
  locale,
  initialDepartmentId,
  onClose,
  onContinue,
}: RtsFieldServicePickerDrawerProps) {
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(
    initialDepartmentId ? String(initialDepartmentId) : ''
  );
  const [selectedServiceId, setSelectedServiceId] = useState<number | ''>('');

  useEffect(() => {
    if (!open) return;
    setSelectedDepartmentId(initialDepartmentId ? String(initialDepartmentId) : '');
    setSelectedServiceId('');
  }, [initialDepartmentId, open]);

  const departmentServices = useMemo(
    () => services.filter((service) => String(service.departmentId) === selectedDepartmentId),
    [selectedDepartmentId, services]
  );

  const activeDepartments = useMemo(
    () =>
      departments
        .filter((department) => department.isActive)
        .sort(
          (first, second) =>
            first.displayOrder - second.displayOrder ||
            first.departmentName.localeCompare(second.departmentName)
        ),
    [departments]
  );

  const isMarathi = locale === 'mr';
  const copy = isMarathi
    ? {
        title: 'सेवा फॉर्म तयार करा',
        hint: 'फॉर्म कॉन्फिगरेशन सुरू करण्यासाठी विभाग आणि सेवा निवडा.',
        department: 'विभाग',
        service: 'सेवा',
        chooseDepartment: 'विभाग निवडा',
        chooseService: 'सेवा निवडा',
        noServices: 'या विभागातील सर्व सेवांसाठी फॉर्म आधीपासून तयार आहेत.',
        continue: 'फॉर्म संपादकाकडे जा',
        cancel: 'रद्द करा',
      }
    : {
        title: 'Create service form',
        hint: 'Select a department and service to start configuring its form.',
        department: 'Department',
        service: 'Service',
        chooseDepartment: 'Select a department',
        chooseService: 'Select a service',
        noServices: 'All services in this department already have configured forms.',
        continue: 'Continue to form editor',
        cancel: 'Cancel',
      };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={copy.title}
      width="md"
      hideHeader
      bodyClassName="relative overflow-hidden"
      footer={
        <div className="flex justify-end gap-2">
          <CancelButton label={copy.cancel} onClick={onClose} />
          <Button
            type="button"
            variant="primary"
            disabled={!selectedServiceId}
            onClick={() => selectedServiceId && onContinue(selectedServiceId)}
          >
            {copy.continue}
          </Button>
        </div>
      }
    >
      <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-blue-200 bg-[#143D7D] py-4 pl-5 pr-3 text-white shadow-sm">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/10">
              <Layers3 className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="drawer-title" className="truncate text-base font-extrabold">
                {copy.title}
              </h2>
              <p className="text-xs text-blue-100">{copy.hint}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label={copy.cancel}
            onClick={onClose}
            className="shrink-0 rounded-lg p-2 text-blue-100 transition hover:bg-white/15 hover:text-white"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-2">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h3 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3 text-sm font-bold text-[#143D7D]">
              <ListFilter className="size-4" aria-hidden="true" />
              {copy.department} / {copy.service}
            </h3>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs font-semibold text-slate-700">{copy.department}</Label>
                <Select
                  className={selectClass}
                  selectSize="sm"
                  value={selectedDepartmentId}
                  ariaLabel={copy.department}
                  placeholder={copy.chooseDepartment}
                  options={[
                    { label: copy.chooseDepartment, value: '' },
                    ...activeDepartments.map((department) => ({
                      label:
                        isMarathi
                          ? department.departmentNameLocal || department.departmentName
                          : department.departmentName,
                      value: String(department.id),
                    })),
                  ]}
                  onChange={(_, value) => {
                    setSelectedDepartmentId(value);
                    setSelectedServiceId('');
                  }}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs font-semibold text-slate-700">{copy.service}</Label>
                <Select
                  className={selectClass}
                  selectSize="sm"
                  disabled={!selectedDepartmentId}
                  value={selectedServiceId ? String(selectedServiceId) : ''}
                  ariaLabel={copy.service}
                  placeholder={copy.chooseService}
                  options={[
                    { label: copy.chooseService, value: '' },
                    ...departmentServices.map((service) => ({
                      label:
                        isMarathi
                          ? service.serviceNameLocal || service.serviceName
                          : service.serviceName,
                      value: String(service.id),
                    })),
                  ]}
                  onChange={(_, value) => setSelectedServiceId(Number(value) || '')}
                />
                {selectedDepartmentId && departmentServices.length === 0 && (
                  <p className="text-xs text-slate-500">{copy.noServices}</p>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </Drawer>
  );
}
