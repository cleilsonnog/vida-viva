"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { families, followUps, people } from "@/db/schema";
import { audit } from "@/lib/audit";
import { hasArea, requireArea, requireUser } from "@/lib/auth";
import { CONSENT_VERSION } from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { findPersonByCpf, findPossibleDuplicates } from "@/lib/data/families";
import { formToObject, isForeignKeyViolation, isUniqueViolation } from "@/lib/forms";
import { normalizeName } from "@/lib/text";
import {
  familySchema,
  fieldErrors,
  followUpSchema,
  personSchema,
  quickRegistrationSchema,
  type FormState,
} from "@/lib/validations";

const CPF_TAKEN = "Este CPF já está cadastrado em outra ficha.";

export type QuickRegistrationState =
  | (NonNullable<FormState> & {
      duplicates?: { fullName: string; birthDate: string | null; familyId: string; familyCode: number }[];
      existingFamilyId?: string;
    })
  | undefined;

// Qualquer voluntário logado pode fazer o cadastro rápido (chegou alguém novo na loja, no Kids...).
export async function quickRegister(
  _state: QuickRegistrationState,
  formData: FormData,
): Promise<QuickRegistrationState> {
  const user = await requireUser();
  const data = formToObject(formData);
  const parsed = quickRegistrationSchema.safeParse({
    ...data,
    consent: data.consent === "on",
    members: data.members ?? [],
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." };
  }
  const input = parsed.data;

  if (input.responsible.cpf) {
    const existing = await findPersonByCpf(input.responsible.cpf);
    if (existing) {
      return {
        errors: { "responsible.cpf": [CPF_TAKEN] },
        message: `${existing.fullName} já tem ficha.`,
        existingFamilyId: existing.familyId,
      };
    }
  }

  const event = await getActiveEvent();
  let result: { familyId: string } | { duplicates: NonNullable<QuickRegistrationState>["duplicates"] };
  try {
    result = await db.transaction(async (tx) => {
      // Trava global: dois voluntários cadastrando a mesma família ao mesmo tempo passariam
      // os dois pela checagem de nome. Cadastro é rápido e raro, então a fila não pesa.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('family-register'))`);

      if (data.confirmNew !== "on") {
        const duplicates = await findPossibleDuplicates(
          [input.responsible.fullName, ...input.members.map((m) => m.fullName)],
          tx,
        );
        // Sem inserir nada: a transação termina e solta a trava.
        if (duplicates.length > 0) return { duplicates };
      }

      const [family] = await tx
        .insert(families)
        .values({
          status: "RAPIDO",
          phone: input.phone,
          neighborhood: input.neighborhood,
          consentAt: new Date(),
          consentVersion: CONSENT_VERSION,
          consentCollectedBy: user.id,
          firstEventId: event?.id,
          createdBy: user.id,
        })
        .returning({ id: families.id });

      await tx.insert(people).values([
        {
          ...input.responsible,
          familyId: family.id,
          searchName: normalizeName(input.responsible.fullName),
          relationship: "RESPONSAVEL",
          isResponsible: true,
        },
        ...input.members.map((m) => ({
          ...m,
          familyId: family.id,
          searchName: normalizeName(m.fullName),
          relationship: m.relationship === "RESPONSAVEL" ? ("OUTRO" as const) : m.relationship,
        })),
      ]);

      await audit(
        { userId: user.id, action: "CREATE", entity: "family", entityId: family.id, details: { quick: true } },
        tx,
      );
      return { familyId: family.id };
    });
  } catch (error) {
    if (isUniqueViolation(error, "people_cpf_unique")) {
      return { errors: { "responsible.cpf": [CPF_TAKEN] } };
    }
    throw error;
  }

  if ("duplicates" in result) {
    return {
      duplicates: result.duplicates,
      message: "Já existe alguém com esse nome. Confira se não é a mesma família antes de cadastrar.",
    };
  }
  const { familyId } = result;

  revalidatePath("/familias");
  redirect(`/familias/${familyId}/cadastrada`);
}

export async function updateFamily(
  familyId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireArea("CADASTRO");
  const parsed = familySchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const { markComplete, ...values } = parsed.data;
  await db.transaction(async (tx) => {
    await tx
      .update(families)
      .set({ ...values, ...(markComplete && { status: "COMPLETO" as const }) })
      .where(eq(families.id, familyId));
    await audit({ userId: user.id, action: "UPDATE", entity: "family", entityId: familyId }, tx);
  });

  revalidatePath(`/familias/${familyId}`);
  redirect(`/familias/${familyId}`);
}

// Incluir/editar membros: qualquer voluntário (ex.: a loja descobre um filho não cadastrado).
// O responsável e a exclusão ficam com a área de CADASTRO.
export async function savePerson(
  familyId: string,
  personId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const parsed = personSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const family = await db.query.families.findFirst({
    where: eq(families.id, familyId),
    columns: { id: true },
  });
  if (!family) return { message: "Família não encontrada." };

  const values = {
    ...input,
    searchName: normalizeName(input.fullName),
    // "Responsável" só é definido no cadastro da família.
    relationship: input.relationship === "RESPONSAVEL" ? ("OUTRO" as const) : input.relationship,
  };

  try {
    await db.transaction(async (tx) => {
      if (personId) {
        const current = await tx.query.people.findFirst({
          where: and(eq(people.id, personId), eq(people.familyId, familyId)),
          columns: { isResponsible: true, cpf: true },
        });
        if (!current) throw new Error("Pessoa não encontrada nesta família.");
        // Fora do Cadastro o CPF gravado nem é mostrado: o que vier no formulário é ignorado.
        const keepCpf = current.cpf && !hasArea(user, "CADASTRO");
        await tx
          .update(people)
          .set({
            ...values,
            cpf: keepCpf ? current.cpf : values.cpf,
            relationship: current.isResponsible ? "RESPONSAVEL" : values.relationship,
          })
          .where(eq(people.id, personId));
        await audit({ userId: user.id, action: "UPDATE", entity: "person", entityId: personId }, tx);
      } else {
        const [created] = await tx
          .insert(people)
          .values({ ...values, familyId })
          .returning({ id: people.id });
        await audit({ userId: user.id, action: "CREATE", entity: "person", entityId: created.id }, tx);
      }
    });
  } catch (error) {
    if (isUniqueViolation(error, "people_cpf_unique")) return { errors: { cpf: [CPF_TAKEN] } };
    throw error;
  }

  revalidatePath(`/familias/${familyId}`);
  redirect(`/familias/${familyId}`);
}

export async function removePerson(familyId: string, personId: string): Promise<FormState> {
  const user = await requireArea("CADASTRO", { coordinator: true });
  const person = await db.query.people.findFirst({
    where: and(eq(people.id, personId), eq(people.familyId, familyId)),
    columns: { isResponsible: true, fullName: true },
  });
  if (!person) return { message: "Pessoa não encontrada." };
  if (person.isResponsible) return { message: "Não é possível remover o responsável da família." };

  try {
    await db.transaction(async (tx) => {
      await tx.delete(people).where(eq(people.id, personId));
      await audit(
        { userId: user.id, action: "DELETE", entity: "person", entityId: personId, details: { fullName: person.fullName } },
        tx,
      );
    });
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return { message: "Esta pessoa já recebeu doações e não pode ser removida." };
    }
    throw error;
  }

  revalidatePath(`/familias/${familyId}`);
  return { ok: true, message: "Membro removido." };
}

export async function addFollowUp(
  familyId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireArea("CADASTRO");
  const parsed = followUpSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(followUps)
      .values({ ...parsed.data, familyId, userId: user.id })
      .returning({ id: followUps.id });
    await audit({ userId: user.id, action: "CREATE", entity: "follow_up", entityId: created.id }, tx);
  });

  revalidatePath(`/familias/${familyId}`);
  return { ok: true, message: "Acompanhamento registrado." };
}
