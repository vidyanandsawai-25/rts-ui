import RtsFieldsConfig from "@/components/modules/rts/configuration-settings/RtsFieldsConfig";
import {
  getRtsFieldConfigData,
  updateRtsFieldConfigFormAction,
} from "./actions";

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ serviceId?: string }>;
}

export default async function RtsFieldsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const { serviceId: serviceIdParam } = await searchParams;
  const parsedServiceId = Number(serviceIdParam);
  const selectedServiceId = Number.isInteger(parsedServiceId) && parsedServiceId > 0
    ? parsedServiceId
    : undefined;
  const data = await getRtsFieldConfigData(selectedServiceId);

  return (
    <div className="w-full">
      <RtsFieldsConfig
        key={data.selectedServiceId ?? "service-cards"}
        data={data}
        locale={locale}
        updateForm={updateRtsFieldConfigFormAction}
      />
    </div>
  );
}
