import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, like, or, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { attendances, distributions, families, followUps, people, services } from "@/db/schema";
import { canSeeFullHistory, canSeeSocial, hasArea, type CurrentUser } from "../auth";
import { isUuid, maskCpf, maskRg, normalizeName, normalizeRg, onlyDigits } from "../text";

export type FamilySummary = {
  id: string;
  code: number;
  status: "RAPIDO" | "COMPLETO";
  neighborhood: string | null;
  responsibleName: string | null;
  members: number;
  // Alguém da casa tem "CONFERIR:" na anotação (ex.: importação da planilha de 2024).
  needsCheck: boolean;
  // Membro da igreja (sem a marca = visitante): selo para quem atende.
  churchMember: boolean;
};

const CHURCH_MEMBER = sql<boolean>`${families.churchMemberAt} is not null`;

const NEEDS_CHECK = sql<boolean>`coalesce(bool_or(${people.notes} like '%CONFERIR:%'), false)`;

// Filtro da busca: nome (sem acento), CPF, RG, telefone ou número da ficha.
function searchFilter(q: string) {
  const digits = onlyDigits(q);
  const name = normalizeName(q);
  if (q && digits.length === q.replace(/[\s.\-()/]/g, "").length) {
    return or(
      digits.length <= 6 ? eq(families.code, Number(digits)) : undefined,
      digits.length >= 4 ? ilike(people.cpf, `%${digits}%`) : undefined,
      digits.length >= 5 ? ilike(people.rg, `%${digits}%`) : undefined,
      digits.length >= 4 ? ilike(families.phone, `%${digits}%`) : undefined,
    );
  }
  // RG com X no fim (12.345.678-X, comum em SP) ou com a sigla do estado na frente (MG-12.345.678).
  const rg = normalizeRg(q);
  if (/^\d{4,}X$/.test(rg) || /^[A-Z]{2}\d{4,}[0-9X]?$/.test(rg)) return ilike(people.rg, `%${rg}%`);
  return name ? ilike(people.searchName, `%${name}%`) : undefined;
}

// Busca por nome (sem acento), CPF, RG, telefone ou número da ficha.
export async function searchFamilies(q: string): Promise<FamilySummary[]> {
  const filter = searchFilter(q);

  // Famílias que têm algum membro (ou dado da família) batendo com a busca.
  const matches = db
    .selectDistinct({ id: families.id })
    .from(families)
    .leftJoin(people, eq(people.familyId, families.id))
    .where(filter);

  const rows = await db
    .select({
      id: families.id,
      code: families.code,
      status: families.status,
      neighborhood: families.neighborhood,
      responsibleName: sql<string | null>`max(${people.fullName}) filter (where ${people.isResponsible})`,
      members: count(people.id),
      needsCheck: NEEDS_CHECK,
      churchMember: CHURCH_MEMBER,
    })
    .from(families)
    .leftJoin(people, eq(people.familyId, families.id))
    .where(inArray(families.id, matches))
    .groupBy(families.id)
    .orderBy(desc(families.updatedAt))
    .limit(30);

  return rows;
}

export const EVENT_FAMILIES_PAGE = 50;

// Famílias presentes num evento, pela ordem da ficha. "conferir" = só as marcadas com CONFERIR.
export async function listEventFamilies(eventId: string, opts: { q: string; onlyCheck: boolean; page: number }) {
  const present = db.select({ id: attendances.familyId }).from(attendances).where(eq(attendances.eventId, eventId));
  const filter = searchFilter(opts.q);
  const matches = db
    .selectDistinct({ id: families.id })
    .from(families)
    .leftJoin(people, eq(people.familyId, families.id))
    .where(and(inArray(families.id, present), filter));
  const checkIds = db
    .selectDistinct({ id: people.familyId })
    .from(people)
    .where(like(people.notes, "%CONFERIR:%"));
  const where = and(inArray(families.id, matches), opts.onlyCheck ? inArray(families.id, checkIds) : undefined);

  const [rows, [totals], [all]] = await Promise.all([
    db
      .select({
        id: families.id,
        code: families.code,
        status: families.status,
        neighborhood: families.neighborhood,
        responsibleName: sql<string | null>`max(${people.fullName}) filter (where ${people.isResponsible})`,
        members: count(people.id),
        needsCheck: NEEDS_CHECK,
        churchMember: CHURCH_MEMBER,
      })
      .from(families)
      .leftJoin(people, eq(people.familyId, families.id))
      .where(where)
      .groupBy(families.id)
      .orderBy(asc(families.code))
      .limit(EVENT_FAMILIES_PAGE)
      .offset((opts.page - 1) * EVENT_FAMILIES_PAGE),
    db.select({ n: count() }).from(families).where(where),
    // Contagens do evento inteiro (sem a busca), para o cabeçalho.
    db
      .select({
        present: count(),
        toCheck: sql<number>`count(*) filter (where ${inArray(attendances.familyId, checkIds)})`.mapWith(Number),
      })
      .from(attendances)
      .where(eq(attendances.eventId, eventId)),
  ]);
  return { rows, total: totals.n, present: all.present, toCheck: all.toCheck };
}

// Mesmo nome ou mesmo RG já cadastrado: provável duplicidade. RG só avisa (não bloqueia): cada estado tem a
// sua numeração, então o mesmo número pode ser de outra pessoa. O RG em si não volta na resposta.
// Aceita a transação para o cadastro checar já com a trava pegada.
export async function findPossibleDuplicates(fullNames: string[], conn: Tx | typeof db = db, rgs: string[] = []) {
  const names = [...new Set(fullNames.map(normalizeName).filter(Boolean))];
  const docs = [...new Set(rgs.filter(Boolean))];
  if (names.length === 0 && docs.length === 0) return [];
  return conn
    .select({
      personId: people.id,
      fullName: people.fullName,
      birthDate: people.birthDate,
      birthDateKind: people.birthDateKind,
      familyId: people.familyId,
      familyCode: families.code,
      sameRg: docs.length ? sql<boolean>`${inArray(people.rg, docs)}` : sql<boolean>`false`,
    })
    .from(people)
    .innerJoin(families, eq(families.id, people.familyId))
    .where(
      or(names.length ? inArray(people.searchName, names) : undefined, docs.length ? inArray(people.rg, docs) : undefined),
    )
    .limit(10);
}

export async function findPersonByCpf(cpf: string) {
  return db.query.people.findFirst({
    where: eq(people.cpf, cpf),
    columns: { id: true, fullName: true, familyId: true },
  });
}

// Ficha completa. Dados sociais só para CADASTRO e Espaço Social; CPF inteiro só para CADASTRO.
export async function getFamily(id: string, user: CurrentUser) {
  const seeSocial = canSeeSocial(user);
  const seeCpf = hasArea(user, "CADASTRO");

  const found = await db.query.families.findFirst({
    where: eq(families.id, id),
    with: {
      socialUpdater: { columns: { name: true } },
      people: { orderBy: [desc(people.isResponsible), asc(people.birthDate)] },
      followUps: {
        orderBy: [desc(followUps.date), desc(followUps.createdAt)],
        with: { user: { columns: { name: true } } },
      },
    },
  });
  if (!found) return null;

  const masked = seeCpf
    ? found
    : // Mascarado aqui, no servidor: o CPF inteiro nem chega ao navegador.
      { ...found, people: found.people.map((p) => ({ ...p, cpf: p.cpf ? maskCpf(p.cpf) : null, rg: p.rg ? maskRg(p.rg) : null })) };
  // Rua, número e referência: só quem vê o histórico completo (bairro e cidade continuam).
  const family = canSeeFullHistory(user) ? masked : { ...masked, street: null, number: null, reference: null };

  if (!seeSocial) {
    return {
      ...family,
      incomeRange: null,
      housing: null,
      governmentBenefits: null,
      socialNotes: null,
      socialUpdatedAt: null,
      socialUpdatedBy: null,
      socialUpdater: null,
      followUps: [],
      canSeeSocial: seeSocial,
    };
  }
  return { ...family, canSeeSocial: seeSocial };
}

export async function getPerson(familyId: string, personId: string) {
  return db.query.people.findFirst({
    where: and(eq(people.id, personId), eq(people.familyId, familyId)),
  });
}

export const ANONYMIZED_MESSAGE = "Os dados desta ficha foram apagados a pedido da família. Para atender de novo, faça um cadastro novo.";

// Ficha anonimizada (dados apagados a pedido, LGPD): não recebe mais dados pessoais nem novos registros.
export async function isAnonymized(familyId: string) {
  if (!isUuid(familyId)) return false;
  const row = await db.query.families.findFirst({ where: eq(families.id, familyId), columns: { anonymizedAt: true } });
  return !!row?.anonymizedAt;
}

// Para o admin decidir entre excluir (cadastro por engano) e anonimizar: há entrega ou atendimento?
export async function countFamilyRecords(familyId: string) {
  const [[d], [s]] = await Promise.all([
    db.select({ n: count() }).from(distributions).where(eq(distributions.familyId, familyId)),
    db.select({ n: count() }).from(services).where(eq(services.familyId, familyId)),
  ]);
  return { distributions: d.n, services: s.n };
}
