import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { attendances, events, families } from "@/db/schema";

export type Presence = { peopleCount: number | null };

// Presença no evento das famílias listadas (busca, ficha).
export async function getPresenceMap(eventId: string, familyIds: string[]): Promise<Map<string, Presence>> {
  if (!familyIds.length) return new Map();
  const rows = await db
    .select({ familyId: attendances.familyId, peopleCount: attendances.peopleCount })
    .from(attendances)
    .where(and(eq(attendances.eventId, eventId), inArray(attendances.familyId, familyIds)));
  return new Map(rows.map((r) => [r.familyId, { peopleCount: r.peopleCount }]));
}

// Eventos em que a família esteve (ficha).
export async function listFamilyAttendances(familyId: string) {
  return db
    .select({ eventId: events.id, name: events.name, date: events.date, peopleCount: attendances.peopleCount })
    .from(attendances)
    .innerJoin(events, eq(events.id, attendances.eventId))
    .where(eq(attendances.familyId, familyId))
    .orderBy(desc(events.date));
}

// Resumo do evento: famílias, pessoas informadas, novas × que voltaram, por onde chegaram.
// `filter`: recorte extra das presenças (ex.: só membros ou só visitantes, nos relatórios).
export async function getAttendanceSummary(eventId: string, filter?: SQL) {
  const [totals] = await db
    .select({
      families: count(),
      people: sql<number>`coalesce(sum(${attendances.peopleCount}), 0)::int`,
      withoutCount: sql<number>`count(*) filter (where ${attendances.peopleCount} is null)::int`,
      newFamilies: sql<number>`count(*) filter (where ${families.firstEventId} = ${attendances.eventId})::int`,
    })
    .from(attendances)
    .innerJoin(families, eq(families.id, attendances.familyId))
    .where(and(eq(attendances.eventId, eventId), filter));
  const byVia = await db
    .select({ via: attendances.via, n: count() })
    .from(attendances)
    .where(and(eq(attendances.eventId, eventId), filter))
    .groupBy(attendances.via)
    .orderBy(asc(attendances.via));
  return { ...totals, returning: totals.families - totals.newFamilies, byVia };
}

// Painel: famílias que voltaram (presentes, mas cadastradas antes) por evento.
export async function countReturningByEvent(eventIds: string[]) {
  if (!eventIds.length) return [];
  return db
    .select({ eventId: attendances.eventId, n: count() })
    .from(attendances)
    .innerJoin(families, eq(families.id, attendances.familyId))
    .where(
      and(
        inArray(attendances.eventId, eventIds),
        or(isNull(families.firstEventId), ne(families.firstEventId, attendances.eventId)),
      ),
    )
    .groupBy(attendances.eventId);
}

// Quantas famílias estiveram em cada evento (lista de eventos).
export async function countPresentByEvent(): Promise<Map<string, number>> {
  const rows = await db
    .select({ eventId: attendances.eventId, n: count() })
    .from(attendances)
    .groupBy(attendances.eventId);
  return new Map(rows.map((r) => [r.eventId, r.n]));
}
