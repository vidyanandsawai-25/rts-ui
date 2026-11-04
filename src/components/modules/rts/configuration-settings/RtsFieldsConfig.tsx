"use client";

import { useMemo } from "react";
import { ArrowLeft, Form } from "lucide-react";
import { Card, Select } from "@/components/common";
import { Button } from "@/components/common/ActionButton";
import { AddButton } from "@/components/common/ActionButtons";
import RtsAdminDynamicFormPreview from "@/components/modules/rts/forms/admin/RtsAdminDynamicFormPreview";
import RtsFieldServicePickerDrawer from "@/components/modules/rts/configuration-settings/RtsFieldServicePickerDrawer";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  RtsFieldDefinitionApiItem,
  RtsFieldDefinitionServiceCard,
  UpdateRtsFieldDefinitionFormPayload,
} from "@/types/rts/field-definition.types";
import type { RtsDepartmentApiItem } from "@/types/rts/departments.types";

interface RtsFieldsConfigProps {
  data: {
    fields: RtsFieldDefinitionApiItem[];
    departments: RtsDepartmentApiItem[];
    services: {
      id: number;
      serviceName: string;
      serviceNameLocal?: string | null;
      departmentId: number;
    }[];
    serviceCards: RtsFieldDefinitionServiceCard[];
    selectedServiceId: string | null;
  };
  locale: string;
  updateForm: (
    serviceId: string,
    payload: Omit<UpdateRtsFieldDefinitionFormPayload, "updatedBy">
  ) => Promise<{ success: boolean; fields?: RtsFieldDefinitionApiItem[]; error?: string }>;
}

export default function RtsFieldsConfig({ data, locale, updateForm }: RtsFieldsConfigProps) {
  const t = useTranslations("rts");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const departmentId = searchParams.get("department") ?? "";
  const isServicePickerOpen = searchParams.get("drawer") === "form-service-picker";
  const isCreatingForm = searchParams.get("create") === "1" && data.fields.length === 0;
  const selectedService = data.services.find((service) => String(service.id) === data.selectedServiceId);

  const navigateWithParams = (updates: Record<string, string | null>) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value) nextParams.set(key, value);
      else nextParams.delete(key);
    });

    const query = nextParams.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };
  const departmentOptions = useMemo(
    () => [
      { value: "", label: t("fields.allDepartments") },
      ...data.departments
        .filter((department) => department.isActive)
        .sort((first, second) => first.displayOrder - second.displayOrder || first.departmentName.localeCompare(second.departmentName))
        .map((department) => ({
          value: String(department.id),
          label: locale === "mr"
            ? department.departmentNameLocal || department.departmentName
            : department.departmentName,
        })),
    ],
    [data.departments, locale, t]
  );
  const visibleServiceCards = useMemo(
    () => data.serviceCards.filter((card) => !departmentId || String(card.departmentId) === departmentId),
    [data.serviceCards, departmentId]
  );
  const servicesWithoutForms = useMemo(() => {
    const configuredServiceIds = new Set(
      data.serviceCards
        .filter((card) => card.fieldCount > 0)
        .map((card) => card.serviceId)
    );
    return data.services.filter((service) => !configuredServiceIds.has(service.id));
  }, [data.serviceCards, data.services]);

  return (
    <div className="space-y-4">
      <Card className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
            <Form className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">{t("fields.title")}</h1>
            {selectedService && (
              <p className="mt-0.5 text-sm text-slate-500">
                {locale === "mr" ? selectedService.serviceNameLocal || selectedService.serviceName : selectedService.serviceName}
              </p>
            )}
          </div>
        </div>
        {!selectedService && (
          <AddButton
            label={t("fields.createForm")}
            className="shrink-0"
            onClick={() => navigateWithParams({ drawer: "form-service-picker", create: null })}
          />
        )}
      </Card>

      {selectedService ? (
        <>
          <div className="flex justify-start">
            <Button
              variant="secondary"
              size="sm"
              icon={ArrowLeft}
              className="min-w-24"
              onClick={() => navigateWithParams({ serviceId: null, create: null, drawer: null })}
            >
              {t("fields.back")}
            </Button>
          </div>
          <RtsAdminDynamicFormPreview
            serviceId={String(selectedService.id)}
            serviceName={locale === "mr" ? selectedService.serviceNameLocal || selectedService.serviceName : selectedService.serviceName}
            fields={data.fields}
            locale={locale}
            onSave={updateForm}
            startInEditMode={isCreatingForm}
          />
        </>
      ) : (
        <>
          <Card className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-800">{t("fields.selectDepartment")}</h2>
              <p className="mt-0.5 text-sm text-slate-500">{t("fields.subtitle")}</p>
            </div>
            <div className="w-full sm:w-72">
              <Select
                value={departmentId}
                options={departmentOptions}
                placeholder={t("fields.allDepartments")}
                onChange={(_, value) =>
                  navigateWithParams({ department: value, serviceId: null, create: null, drawer: null })
                }
                ariaLabel={t("fields.selectDepartment")}
              />
            </div>
          </Card>
          <Card className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            {visibleServiceCards.map((card) => (
            <button
              key={card.serviceId}
              type="button"
              onClick={() => navigateWithParams({ serviceId: String(card.serviceId), create: null, drawer: null })}
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <div className="min-h-14">
                <h2 className="break-words text-base font-bold leading-5 text-slate-800 group-hover:text-blue-700">
                  {card.serviceName}
                </h2>
                <p className="mt-1 text-xs font-medium text-slate-500">{card.departmentName}</p>
              </div>
              <div className="mt-5">
                <p className="text-sm font-semibold text-blue-700">
                  {card.fieldCount} {t("fields.cardFields")}
                </p>
                <p className="text-xs text-slate-500">
                  {card.sectionCount} {t("fields.cardSections")}
                </p>
              </div>
            </button>
          ))}
            {visibleServiceCards.length === 0 && (
              <div className="col-span-full rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
                {departmentId ? t("fields.noDepartmentServiceCards") : t("fields.noServiceCards")}
              </div>
            )}
            </section>
          </Card>
        </>
      )}

      <RtsFieldServicePickerDrawer
        open={isServicePickerOpen}
        departments={data.departments}
        services={servicesWithoutForms}
        locale={locale}
        initialDepartmentId={Number(departmentId) || undefined}
        onClose={() => navigateWithParams({ drawer: null })}
        onContinue={(serviceId) =>
          navigateWithParams({ serviceId: String(serviceId), create: "1", drawer: null })
        }
      />
    </div>
  );
}
