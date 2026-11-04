"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { locales } from "@/i18n/config";
import { getAllRtsDepartments } from "@/lib/api/rts/rtsdepartment.service";
import {
  getAllRtsFieldDefinitions,
  getRtsFieldDefinitionServiceCards,
  updateRtsFieldDefinitionServiceForm,
} from "@/lib/api/rts/rtsfielddefinition.service";
import { getAllRtsServices } from "@/lib/api/rts/rtsservices.service";
import type { UpdateRtsFieldDefinitionFormPayload } from "@/types/rts/field-definition.types";
import { getUserIdFromCookies } from "@/lib/utils/cookie";

function revalidateFieldConfigPages() {
  for (const locale of locales) {
    revalidatePath(`/${locale}/rts/configuration-settings/rts-fields`, "page");
    revalidatePath(`/${locale}/rts/fields`, "page");
  }
}

export async function getRtsFieldConfigData(serviceId?: number) {
  const [fields, departments, services, cards] = await Promise.all([
    serviceId ? getAllRtsFieldDefinitions({ ServiceId: serviceId }) : Promise.resolve([]),
    getAllRtsDepartments(),
    getAllRtsServices(),
    getRtsFieldDefinitionServiceCards({ PageNumber: 1, PageSize: -1 }),
  ]);

  return {
    fields,
    departments,
    services,
    serviceCards: cards.items,
    selectedServiceId: serviceId ? String(serviceId) : null,
  };
}

export async function updateRtsFieldConfigFormAction(
  serviceId: string,
  payload: Omit<UpdateRtsFieldDefinitionFormPayload, "updatedBy">
) {
  try {
    const parsedServiceId = Number(serviceId);
    if (!Number.isInteger(parsedServiceId) || parsedServiceId <= 0) {
      return { success: false, error: "Invalid RTS service." };
    }

    const cookieStore = await cookies();
    const userId = getUserIdFromCookies(cookieStore) ?? undefined;
    const fields = await updateRtsFieldDefinitionServiceForm(parsedServiceId, {
      ...payload,
      updatedBy: userId,
    });

    revalidateFieldConfigPages();
    return { success: true, fields };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unable to save RTS field form.",
    };
  }
}
