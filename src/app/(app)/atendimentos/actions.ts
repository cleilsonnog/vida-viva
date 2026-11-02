"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { families, people, services, serviceTypes } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireServiceArea } from "@/lib/auth";
import type { ServiceArea } from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { formToObject, isUniqueViolation } from "@/lib/forms";
import { fieldErrors, serviceSchema, serviceTypeSchema, type FormState } from "@/lib/validations";

const slug = (area: ServiceArea) => area.toLowerCase();

// Qualquer voluntário da área registra o atendimento que fez.
export async function registerService(
  area: ServiceArea,
  familyId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireServiceArea(area);
  const parsed = serviceSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." };
  const input = parsed.data;

  const [person] = await db
    .select({ id: people.id })
    .from(people)
    .innerJoin(families, eq(families.id, people.familyId))
    .where(and(eq(people.id, input.personId), eq(people.familyId, familyId)));
  if (!person) return { errors: { personId: ["Pessoa não é desta família"] } };

  const type = await db.query.serviceTypes.findFirst({
    where: and(eq(serviceTypes.id, input.serviceTypeId), eq(serviceTypes.area, area), eq(serviceTypes.active, true)),
    columns: { id: true },
  });
  if (!type) return { errors: { serviceTypeId: ["Serviço inválido"] } };

  const event = await getActiveEvent();
  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(services)
      .values({ area, serviceTypeId: type.id, eventId: event?.id, familyId, personId: person.id, notes: input.notes, userId: user.id })
      .returning({ id: services.id });
    // A observação não vai para a auditoria: é sigilosa.
    await audit({ userId: user.id, action: "CREATE", entity: "service", entityId: row.id, details: { area, familyId } }, tx);
  });

  revalidatePath(`/atendimentos/${slug(area)}`);
  redirect(`/atendimentos/${slug(area)}/novo?familia=${familyId}&ok=1`);
}

export async function createServiceType(area: ServiceArea, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireServiceArea(area, { coordinator: true });
  const parsed = serviceTypeSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  try {
    await db.transaction(async (tx) => {
      const [row] = await tx.insert(serviceTypes).values({ area, ...parsed.data }).returning({ id: serviceTypes.id });
      await audit({ userId: user.id, action: "CREATE", entity: "service_type", entityId: row.id }, tx);
    });
  } catch (error) {
    if (isUniqueViolation(error, "service_types_area_name_idx")) {
      return { errors: { name: ["Já existe um serviço com este nome"] } };
    }
    throw error;
  }
  revalidatePath(`/atendimentos/${slug(area)}`, "layout");
  return { ok: true, message: "Serviço criado." };
}

// Desativar só esconde dos novos registros; o histórico continua.
export async function setServiceTypeActive(area: ServiceArea, typeId: string, active: boolean) {
  const user = await requireServiceArea(area, { coordinator: true });
  await db.transaction(async (tx) => {
    await tx
      .update(serviceTypes)
      .set({ active })
      .where(and(eq(serviceTypes.id, typeId), eq(serviceTypes.area, area)));
    await audit({ userId: user.id, action: active ? "ACTIVATE" : "DEACTIVATE", entity: "service_type", entityId: typeId }, tx);
  });
  revalidatePath(`/atendimentos/${slug(area)}`, "layout");
}
