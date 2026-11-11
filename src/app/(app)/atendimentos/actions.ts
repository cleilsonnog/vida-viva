"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { basketEnrollments, families, people, services, serviceTypes } from "@/db/schema";
import { markPresent } from "@/lib/attendance";
import { audit } from "@/lib/audit";
import { requireServiceArea } from "@/lib/auth";
import type { ServiceArea } from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { formToObject, isUniqueViolation } from "@/lib/forms";
import { isBasketReferral, socialChanged, socialColumns } from "@/lib/social";
import { fieldErrors, serviceSchema, serviceTypeSchema, socialSchema, type FormState } from "@/lib/validations";

const slug = (area: ServiceArea) => area.toLowerCase();

// Confere a pessoa (da família) e o serviço (ativo, da área) antes de gravar.
async function checkService(area: ServiceArea, familyId: string, formData: FormData) {
  const parsed = serviceSchema.safeParse(formToObject(formData));
  if (!parsed.success) {
    return { error: { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." } satisfies FormState };
  }
  const input = parsed.data;

  const [person] = await db
    .select({ id: people.id })
    .from(people)
    .innerJoin(families, eq(families.id, people.familyId))
    .where(and(eq(people.id, input.personId), eq(people.familyId, familyId)));
  if (!person) return { error: { errors: { personId: ["Pessoa não é desta família"] } } satisfies FormState };

  const type = await db.query.serviceTypes.findFirst({
    where: and(eq(serviceTypes.id, input.serviceTypeId), eq(serviceTypes.area, area), eq(serviceTypes.active, true)),
    columns: { id: true, name: true },
  });
  if (!type) return { error: { errors: { serviceTypeId: ["Serviço inválido"] } } satisfies FormState };

  const event = await getActiveEvent();
  return {
    row: { area, serviceTypeId: type.id, eventId: event?.id, familyId, personId: person.id, notes: input.notes },
    typeName: type.name,
    basketReason: input.basketReason,
  };
}

// Qualquer voluntário da área registra o atendimento que fez.
export async function registerService(
  area: ServiceArea,
  familyId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireServiceArea(area);
  const checked = await checkService(area, familyId, formData);
  if (checked.error) return checked.error;

  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(services)
      .values({ ...checked.row, userId: user.id })
      .returning({ id: services.id });
    await markPresent(tx, { familyId, eventId: checked.row.eventId, userId: user.id, via: "ATENDIMENTO" });
    // A observação não vai para a auditoria: é sigilosa.
    await audit({ userId: user.id, action: "CREATE", entity: "service", entityId: row.id, details: { area, familyId } }, tx);
  });

  revalidatePath(`/atendimentos/${slug(area)}`);
  redirect(`/atendimentos/${slug(area)}/novo?familia=${familyId}&ok=1`);
}

// Espaço Social: além do atendimento, revisa a situação social da família (renda, moradia,
// benefícios, notas). Tudo na mesma transação, para não ficar um sem o outro.
export async function registerSocialService(familyId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireServiceArea("SOCIAL");
  const socialParsed = socialSchema.safeParse(formToObject(formData));
  const checked = await checkService("SOCIAL", familyId, formData);
  if (!socialParsed.success) {
    return {
      errors: { ...(checked.error?.errors ?? {}), ...fieldErrors(socialParsed.error) },
      message: "Confira os campos destacados.",
    };
  }
  if (checked.error) return checked.error;
  const social = socialColumns(socialParsed.data);
  const referral = isBasketReferral(checked.typeName);

  const basket = await db.transaction(async (tx) => {
    const [before] = await tx
      .select({
        incomeRange: families.incomeRange,
        housing: families.housing,
        governmentBenefits: families.governmentBenefits,
        socialNotes: families.socialNotes,
      })
      .from(families)
      .where(eq(families.id, familyId))
      .for("update");
    const [row] = await tx
      .insert(services)
      .values({ ...checked.row, userId: user.id })
      .returning({ id: services.id });
    await markPresent(tx, { familyId, eventId: checked.row.eventId, userId: user.id, via: "ATENDIMENTO" });
    await audit({ userId: user.id, action: "CREATE", entity: "service", entityId: row.id, details: { area: "SOCIAL", familyId } }, tx);
    if (before && socialChanged(before, social)) {
      await tx
        .update(families)
        .set({ ...social, socialUpdatedAt: new Date(), socialUpdatedBy: user.id })
        .where(eq(families.id, familyId));
      // Sem os valores: são dados sociais.
      await audit({ userId: user.id, action: "UPDATE", entity: "family", entityId: familyId, details: { social: true } }, tx);
    }
    if (!referral) return null;
    // "Indicação ao programa de cestas": já cria a indicação (em avaliação). Se a família já tem
    // uma inscrição em aberto, o índice único barra e fica só o atendimento.
    // O motivo NÃO é a observação do atendimento: aquela é sigilosa do Social, este Acompanhamento e Cestas leem.
    const [created] = await tx
      .insert(basketEnrollments)
      .values({ familyId, reason: checked.basketReason ?? "Indicada pelo Espaço Social." })
      .onConflictDoNothing()
      .returning({ id: basketEnrollments.id });
    if (!created) return "aberta";
    await audit(
      { userId: user.id, action: "CREATE", entity: "basket_enrollment", entityId: created.id, details: { familyId, via: "SOCIAL" } },
      tx,
    );
    return "indicada";
  });

  revalidatePath("/atendimentos/social");
  revalidatePath(`/familias/${familyId}`);
  if (basket) revalidatePath("/programa-cestas");
  redirect(`/atendimentos/social/novo?familia=${familyId}&ok=1${basket ? `&cesta=${basket}` : ""}`);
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
