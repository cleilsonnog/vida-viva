"use server";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { attendances, basketEnrollments, distributions, families, followUps, people, services } from "@/db/schema";
import { markPresent } from "@/lib/attendance";
import { audit } from "@/lib/audit";
import { canEditPeople, canSeeSocial, hasArea, requireAdmin, requireArea, requireUser } from "@/lib/auth";
import { CONSENT_VERSION } from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { ANONYMIZED_MESSAGE, findPersonByCpf, findPossibleDuplicates, isAnonymized } from "@/lib/data/families";
import { formToObject, isForeignKeyViolation, isUniqueViolation } from "@/lib/forms";
import { socialColumns } from "@/lib/social";
import { saveSocialSituation } from "@/lib/social-update";
import { isUuid, normalizeName, todayIso } from "@/lib/text";
import {
  checkInSchema,
  familySchema,
  fieldErrors,
  followUpSchema,
  newPersonSchema,
  editPersonSchema,
  registrationSchema,
  socialSchema,
  type FormState,
} from "@/lib/validations";

const CPF_TAKEN = "Este CPF já está cadastrado em outra ficha.";

export type RegistrationState =
  | (NonNullable<FormState> & {
      duplicates?: { fullName: string; birthDate: string | null; birthDateKind: "IDADE" | "NAO_SABE" | null; familyId: string; familyCode: number; sameRg: boolean }[];
      existingFamilyId?: string;
    })
  | undefined;

// Qualquer voluntário logado pode fazer o cadastro rápido (chegou alguém novo na loja, no Kids...).
// O completo grava dados sociais, então fica com a área de CADASTRO, como a edição da ficha.
export async function registerFamily(
  _state: RegistrationState,
  formData: FormData,
): Promise<RegistrationState> {
  const user = await requireUser();
  const data = formToObject(formData);
  const parsed = registrationSchema.safeParse({
    ...data,
    consent: data.consent === "on",
    members: data.members ?? [],
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." };
  }
  const input = parsed.data;
  const complete = input.mode === "COMPLETO";
  if (complete && !hasArea(user, "CADASTRO")) {
    return { message: "O cadastro completo é feito pela equipe de cadastro. Use o rápido." };
  }

  // No rápido, os campos escondidos da ficha completa podem ter vindo preenchidos: ficam de fora.
  // Responsável: CPF e RG nos dois modos. Membros: documentos e tamanhos só no completo.
  const { fullName, cpf, rg, birthDate, birthDateKind, gender } = input.responsible;
  const responsible = complete ? input.responsible : { fullName, cpf, rg, birthDate, birthDateKind, gender };
  const members = input.members.map(({ cpf, rg, shirtSize, pantsSize, shoeSize, ...basics }) =>
    complete ? { ...basics, cpf, rg, shirtSize, pantsSize, shoeSize } : basics,
  );
  const extra = complete
    ? {
        street: input.street,
        number: input.number,
        city: input.city,
        reference: input.reference,
      }
    : {};
  // Situação social NÃO é gravada no cadastro (é do Acompanhamento e do Espaço Social): se vier, é ignorada.

  const cpfs = [
    { path: "responsible.cpf", cpf: input.responsible.cpf },
    ...members.map((m, i) => ({ path: `members.${i}.cpf`, cpf: "cpf" in m ? m.cpf : null })),
  ].filter((c): c is { path: string; cpf: string } => !!c.cpf);
  const seen = new Set<string>();
  for (const c of cpfs) {
    if (seen.has(c.cpf)) return { errors: { [c.path]: ["CPF repetido nesta ficha."] } };
    seen.add(c.cpf);
  }
  const existing = await Promise.all(cpfs.map((c) => findPersonByCpf(c.cpf)));
  const taken = existing.findIndex(Boolean);
  if (taken >= 0) {
    return {
      errors: { [cpfs[taken].path]: [CPF_TAKEN] },
      message: `${existing[taken]!.fullName} já tem ficha.`,
      existingFamilyId: existing[taken]!.familyId,
    };
  }

  const event = await getActiveEvent();
  let result: { familyId: string } | { duplicates: NonNullable<RegistrationState>["duplicates"] };
  try {
    result = await db.transaction(async (tx) => {
      // Trava global: dois voluntários cadastrando a mesma família ao mesmo tempo passariam
      // os dois pela checagem de nome. Cadastro é rápido e raro, então a fila não pesa.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('family-register'))`);

      if (data.confirmNew !== "on") {
        const duplicates = await findPossibleDuplicates(
          [input.responsible.fullName, ...members.map((m) => m.fullName)],
          tx,
          [responsible.rg, ...members.map((m) => ("rg" in m ? m.rg : null))].filter((v): v is string => !!v),
        );
        // Sem inserir nada: a transação termina e solta a trava.
        if (duplicates.length > 0) return { duplicates };
      }

      const [family] = await tx
        .insert(families)
        .values({
          status: complete ? "COMPLETO" : "RAPIDO",
          phone: input.phone,
          neighborhood: input.neighborhood,
          ...extra,
          consentAt: new Date(),
          consentVersion: CONSENT_VERSION,
          consentCollectedBy: user.id,
          // Membro da igreja: só a equipe de Cadastro marca (dado sensível).
          ...(input.churchMember && hasArea(user, "CADASTRO") && { churchMemberAt: new Date(), churchMemberBy: user.id }),
          firstEventId: event?.id,
          createdBy: user.id,
        })
        .returning({ id: families.id });

      await tx.insert(people).values([
        {
          ...responsible,
          familyId: family.id,
          searchName: normalizeName(responsible.fullName),
          relationship: "RESPONSAVEL",
          isResponsible: true,
        },
        ...members.map((m) => ({
          ...m,
          familyId: family.id,
          searchName: normalizeName(m.fullName),
          relationship: m.relationship === "RESPONSAVEL" ? ("OUTRO" as const) : m.relationship,
        })),
      ]);

      await audit(
        {
          userId: user.id,
          action: "CREATE",
          entity: "family",
          entityId: family.id,
          details: { quick: !complete, ...(input.churchMember && hasArea(user, "CADASTRO") && { churchMember: true }) },
        },
        tx,
      );
      // Depois das pessoas: família de uma pessoa só já entra com 1 presente.
      await markPresent(tx, { familyId: family.id, eventId: event?.id, userId: user.id, via: "CADASTRO" });
      return { familyId: family.id };
    });
  } catch (error) {
    // Outro cadastro gravou o mesmo CPF entre a checagem e o insert.
    if (isUniqueViolation(error, "people_cpf_unique")) {
      return cpfs.length === 1
        ? { errors: { [cpfs[0].path]: [CPF_TAKEN] } }
        : { message: `${CPF_TAKEN} Confira os CPFs informados.` };
    }
    throw error;
  }

  if ("duplicates" in result) {
    return {
      duplicates: result.duplicates,
      message: "Já existe alguém com esse nome ou RG. Confira se não é a mesma família antes de cadastrar.",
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
  if (await isAnonymized(familyId)) return { message: ANONYMIZED_MESSAGE };
  const parsed = familySchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." };

  // Só dados de cadastro: a situação social é do Acompanhamento e do Social (updateSocialSituation).
  const { phone, street, number, neighborhood, city, reference, markComplete, churchMember, people: edited } = parsed.data;

  // CPF repetido na própria ficha ou já usado em outra família (o banco também barra, mas assim o erro cai no campo).
  const seen = new Map<string, number>();
  for (const [i, p] of edited.entries()) {
    if (!p.cpf) continue;
    if (seen.has(p.cpf)) return { errors: { [`people.${i}.cpf`]: ["CPF repetido nesta ficha."] }, message: "Confira os campos destacados." };
    seen.set(p.cpf, i);
  }
  if (seen.size) {
    const taken = await db
      .select({ cpf: people.cpf })
      .from(people)
      .where(and(inArray(people.cpf, [...seen.keys()]), ne(people.familyId, familyId)));
    if (taken.length) {
      return { errors: { [`people.${seen.get(taken[0].cpf!)}.cpf`]: [CPF_TAKEN] }, message: "Confira os campos destacados." };
    }
  }

  try {
    await db.transaction(async (tx) => {
      // Membro da igreja: grava quem marcou e quando só quando muda (desmarcar volta a ser visitante).
      const [before] = await tx
        .select({ churchMemberAt: families.churchMemberAt })
        .from(families)
        .where(eq(families.id, familyId));
      if (!before) return;
      const memberChanged = churchMember !== !!before.churchMemberAt;
      await tx
        .update(families)
        .set({
          phone,
          street,
          number,
          neighborhood,
          city,
          reference,
          ...(markComplete && { status: "COMPLETO" as const }),
          ...(memberChanged &&
            (churchMember ? { churchMemberAt: new Date(), churchMemberBy: user.id } : { churchMemberAt: null, churchMemberBy: null })),
        })
        .where(eq(families.id, familyId));
      // Só pessoas desta família (o id vem do navegador). Anotações não estão no formulário: ficam como estão.
      const current = await tx
        .select({ id: people.id, isResponsible: people.isResponsible })
        .from(people)
        .where(eq(people.familyId, familyId));
      const responsible = new Map(current.map((p) => [p.id, p.isResponsible]));
      for (const p of edited) {
        if (!responsible.has(p.id)) continue;
        const { id, ...values } = p;
        await tx
          .update(people)
          .set({
            ...values,
            searchName: normalizeName(values.fullName),
            // "Responsável" só se define no cadastro; os outros não podem virar responsável aqui.
            relationship: responsible.get(id) ? "RESPONSAVEL" : values.relationship === "RESPONSAVEL" ? "OUTRO" : values.relationship,
          })
          .where(and(eq(people.id, id), eq(people.familyId, familyId)));
      }
      await audit(
        {
          userId: user.id,
          action: "UPDATE",
          entity: "family",
          entityId: familyId,
          details: { people: edited.length, ...(memberChanged && { churchMember }) },
        },
        tx,
      );
    });
  } catch (error) {
    if (isUniqueViolation(error, "people_cpf_unique")) return { message: CPF_TAKEN };
    throw error;
  }

  revalidatePath(`/familias/${familyId}`);
  redirect(`/familias/${familyId}`);
}

// Situação social (renda, moradia, benefícios, observações sociais): Acompanhamento e Espaço Social.
// Guarda quem e quando mudou, só se algo mudou de fato (socialChanged).
export async function updateSocialSituation(familyId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (await isAnonymized(familyId)) return { message: ANONYMIZED_MESSAGE };
  if (!canSeeSocial(user)) redirect("/sem-acesso");
  const parsed = socialSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." };
  const social = socialColumns(parsed.data);

  await db.transaction((tx) => saveSocialSituation(tx, familyId, social, user.id));

  revalidatePath(`/familias/${familyId}`);
  redirect(`/familias/${familyId}`);
}

// Incluir membro: qualquer voluntário (ex.: a Saúde vai atender um filho que não está na ficha).
// Alterar quem já está cadastrado: só Cadastro, coordenadores e admin (canEditPeople).
// O responsável e a exclusão ficam com a área de CADASTRO.
export async function savePerson(
  familyId: string,
  personId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  if (await isAnonymized(familyId)) return { message: ANONYMIZED_MESSAGE };
  if (personId && !canEditPeople(user)) {
    return { message: "Só o Cadastro ou um coordenador altera uma pessoa já cadastrada. Peça a eles." };
  }
  // Pessoa nova: nascimento e gênero obrigatórios; edição de quem já existe, não.
  const parsed = (personId ? editPersonSchema : newPersonSchema).safeParse(formToObject(formData));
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
          columns: { isResponsible: true, cpf: true, rg: true },
        });
        if (!current) throw new Error("Pessoa não encontrada nesta família.");
        // Fora do Cadastro o CPF gravado nem é mostrado: o que vier no formulário é ignorado.
        const keepCpf = current.cpf && !hasArea(user, "CADASTRO");
        // Mesmo para o RG: fora do Cadastro ele aparece mascarado e não pode ser trocado.
        const keepRg = current.rg && !hasArea(user, "CADASTRO");
        await tx
          .update(people)
          .set({
            ...values,
            cpf: keepCpf ? current.cpf : values.cpf,
            rg: keepRg ? current.rg : values.rg,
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
    columns: { isResponsible: true },
  });
  if (!person) return { message: "Pessoa não encontrada." };
  if (person.isResponsible) return { message: "Não é possível remover o responsável da família." };

  try {
    await db.transaction(async (tx) => {
      await tx.delete(people).where(eq(people.id, personId));
      await audit(
        // Sem o nome: auditoria não guarda dado pessoal (e a ficha pode ser anonimizada depois).
        { userId: user.id, action: "DELETE", entity: "person", entityId: personId, details: { familyId } },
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
  // Visitas e ligações: só o Acompanhamento registra.
  const user = await requireArea("ACOMPANHAMENTO");
  if (await isAnonymized(familyId)) return { message: ANONYMIZED_MESSAGE };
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

export type CheckInResult = { ok: true; peopleCount: number | null } | { ok: false; message: string };

// Recepção: marca a presença no evento ativo (qualquer voluntário). Marcar de novo só atualiza
// quantas pessoas vieram; em branco não apaga o número já informado.
export async function checkIn(familyId: string, peopleCount: number | null): Promise<CheckInResult> {
  const user = await requireUser();
  if (await isAnonymized(familyId)) return { ok: false, message: ANONYMIZED_MESSAGE };
  const parsed = checkInSchema.safeParse({ familyId, peopleCount });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const event = await getActiveEvent();
  if (!event) return { ok: false, message: "Sem evento ativo." };

  const count = parsed.data.peopleCount;
  const row = await db.transaction(async (tx) => {
    const found = await tx.query.families.findFirst({ where: eq(families.id, familyId), columns: { id: true } });
    if (!found) return null;
    await markPresent(tx, { familyId, eventId: event.id, userId: user.id, via: "RECEPCAO" });
    const [saved] = await tx
      .update(attendances)
      // Sem número: só confirma a hora (um set vazio o Drizzle recusa).
      .set(count !== null ? { peopleCount: count, updatedAt: new Date() } : { updatedAt: new Date() })
      .where(and(eq(attendances.familyId, familyId), eq(attendances.eventId, event.id)))
      .returning({ peopleCount: attendances.peopleCount });
    await audit({ userId: user.id, action: "CHECK_IN", entity: "family", entityId: familyId, details: { peopleCount: saved.peopleCount } }, tx);
    return saved;
  });
  if (!row) return { ok: false, message: "Família não encontrada." };
  revalidatePath("/familias", "layout");
  return { ok: true, peopleCount: row.peopleCount };
}

// Marcou a família errada: desfaz. Se ela já recebeu entrega ou atendimento no evento, a presença é real.
export async function undoCheckIn(familyId: string): Promise<CheckInResult> {
  const user = await requireUser();
  if (!isUuid(familyId)) return { ok: false, message: "Família não encontrada." };
  const event = await getActiveEvent();
  if (!event) return { ok: false, message: "Sem evento ativo." };

  const blocked = await db.transaction(async (tx) => {
    const used =
      (await tx.$count(distributions, and(eq(distributions.familyId, familyId), eq(distributions.eventId, event.id)))) +
      (await tx.$count(services, and(eq(services.familyId, familyId), eq(services.eventId, event.id))));
    if (used > 0) return true;
    const removed = await tx
      .delete(attendances)
      .where(and(eq(attendances.familyId, familyId), eq(attendances.eventId, event.id)))
      .returning({ familyId: attendances.familyId });
    if (removed.length) await audit({ userId: user.id, action: "UNDO_CHECK_IN", entity: "family", entityId: familyId }, tx);
    return false;
  });
  if (blocked) return { ok: false, message: "Esta família já recebeu entrega ou atendimento hoje: a presença fica." };
  revalidatePath("/familias", "layout");
  return { ok: true, peopleCount: null };
}

// ---------------------------------------------------------------------------
// Pedido da família (LGPD) e cadastro por engano: só o admin, confirmando com o nº da ficha.
// ---------------------------------------------------------------------------

const REMOVED_NAME = "Dados removidos";

async function confirmFamily(familyId: string, formData: FormData) {
  if (!isUuid(familyId)) return { error: { message: "Família não encontrada." } satisfies FormState };
  const family = await db.query.families.findFirst({
    where: eq(families.id, familyId),
    columns: { id: true, code: true, anonymizedAt: true },
  });
  if (!family) return { error: { message: "Família não encontrada." } satisfies FormState };
  if (String(formData.get("confirm") ?? "").trim() !== String(family.code)) {
    return { error: { errors: { confirm: [`Digite ${family.code} para confirmar`] } } satisfies FormState };
  }
  return { family };
}

// Apaga os dados pessoais e mantém só os números: o nº da ficha (nunca é reaproveitado), as entregas
// (o estoque continua batendo) e as presenças e atendimentos (os relatórios não mudam).
// Fica bairro e cidade (estatística, sem identificar ninguém), gênero e parentesco.
export async function anonymizeFamily(familyId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const checked = await confirmFamily(familyId, formData);
  if (checked.error) return checked.error;
  if (checked.family.anonymizedAt) return { message: "Os dados desta ficha já foram apagados." };

  await db.transaction(async (tx) => {
    await tx
      .update(families)
      .set({
        phone: null,
        street: null,
        number: null,
        reference: null,
        incomeRange: "NAO_INFORMADO",
        housing: null,
        governmentBenefits: null,
        socialNotes: null,
        socialUpdatedAt: null,
        socialUpdatedBy: null,
        consentAt: null,
        consentVersion: null,
        consentCollectedBy: null,
        churchMemberAt: null,
        churchMemberBy: null,
        anonymizedAt: new Date(),
        anonymizedBy: admin.id,
      })
      .where(eq(families.id, familyId));
    await tx
      .update(people)
      .set({ fullName: REMOVED_NAME, searchName: "", cpf: null, rg: null, birthDate: null, birthDateKind: null, notes: null, shirtSize: null, pantsSize: null, shoeSize: null })
      .where(eq(people.familyId, familyId));
    // Visitas e ligações são só texto sobre a família: saem inteiras.
    await tx.delete(followUps).where(eq(followUps.familyId, familyId));
    // Atendimentos e entregas ficam (contagens e estoque), sem as observações.
    await tx.update(services).set({ notes: null }).where(eq(services.familyId, familyId));
    await tx
      .update(distributions)
      .set({
        notes: null,
        overrideReason: sql`case when ${distributions.overrideReason} is null then null else 'Removido a pedido da família (LGPD)' end`,
      })
      .where(eq(distributions.familyId, familyId));
    // Programa de cestas: sem o motivo; inscrição em aberto é encerrada.
    await tx.update(basketEnrollments).set({ reason: null }).where(eq(basketEnrollments.familyId, familyId));
    await tx
      .update(basketEnrollments)
      .set({ status: "ENCERRADA", endDate: todayIso() })
      .where(and(eq(basketEnrollments.familyId, familyId), sql`${basketEnrollments.status} <> 'ENCERRADA'`));
    await audit({ userId: admin.id, action: "ANONYMIZE", entity: "family", entityId: familyId, details: { code: checked.family.code } }, tx);
  });

  revalidatePath(`/familias/${familyId}`);
  return { ok: true, message: "Dados pessoais apagados." };
}

// Cadastro feito por engano (duplicado, teste): apaga tudo, mas só se a família nunca recebeu entrega
// nem atendimento — senão o estoque e os relatórios mudariam. Para esses casos, use anonymizeFamily.
export async function deleteFamily(familyId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const checked = await confirmFamily(familyId, formData);
  if (checked.error) return checked.error;
  const IN_USE = "Esta família já tem entregas ou atendimentos. Use \"Apagar dados pessoais\".";

  const [[given], [served]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(distributions).where(eq(distributions.familyId, familyId)),
    db.select({ n: sql<number>`count(*)::int` }).from(services).where(eq(services.familyId, familyId)),
  ]);
  if (given.n > 0 || served.n > 0) return { message: IN_USE };

  try {
    await db.transaction(async (tx) => {
      // Pessoas, presenças, visitas e inscrições saem junto (cascade).
      await tx.delete(families).where(eq(families.id, familyId));
      await audit({ userId: admin.id, action: "DELETE", entity: "family", entityId: familyId, details: { code: checked.family.code } }, tx);
    });
  } catch (error) {
    // Uma entrega registrada no mesmo instante: o banco barra.
    if (isForeignKeyViolation(error)) return { message: IN_USE };
    throw error;
  }
  revalidatePath("/familias");
  redirect(`/familias?excluida=${checked.family.code}`);
}
