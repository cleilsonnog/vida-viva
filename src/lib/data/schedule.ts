import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { events, userAreas, users, volunteerAssignments, volunteerSlots } from "@/db/schema";
import type { Area } from "../constants";

export type ScheduleSlot = Awaited<ReturnType<typeof listSchedule>>[number];

// Postos do evento nas áreas pedidas, cada um com quem já está escalado.
export async function listSchedule(eventId: string, areas: Area[]) {
  if (areas.length === 0) return [];
  const slots = await db
    .select({
      id: volunteerSlots.id,
      area: volunteerSlots.area,
      name: volunteerSlots.name,
      startTime: volunteerSlots.startTime,
      endTime: volunteerSlots.endTime,
      needed: volunteerSlots.needed,
    })
    .from(volunteerSlots)
    .where(and(eq(volunteerSlots.eventId, eventId), inArray(volunteerSlots.area, areas)))
    .orderBy(asc(volunteerSlots.area), asc(volunteerSlots.name), sql`${volunteerSlots.startTime} asc nulls first`);
  if (slots.length === 0) return [];

  const people = await db
    .select({
      id: volunteerAssignments.id,
      slotId: volunteerAssignments.slotId,
      userId: volunteerAssignments.userId,
      // Com login, vale o nome da conta; sem login, o nome digitado.
      name: users.name,
      freeName: volunteerAssignments.name,
      phone: volunteerAssignments.phone,
    })
    .from(volunteerAssignments)
    .leftJoin(users, eq(users.id, volunteerAssignments.userId))
    .where(
      inArray(
        volunteerAssignments.slotId,
        slots.map((s) => s.id),
      ),
    )
    .orderBy(asc(volunteerAssignments.createdAt));

  return slots.map((s) => ({
    ...s,
    people: people
      .filter((p) => p.slotId === s.id)
      .map((p) => ({ id: p.id, userId: p.userId, name: p.name ?? p.freeName ?? "", phone: p.phone })),
  }));
}

// Onde o voluntário está escalado no evento, em ordem de horário (painel dele).
export async function listMySchedule(userId: string, eventId: string) {
  return db
    .select({
      id: volunteerAssignments.id,
      area: volunteerSlots.area,
      name: volunteerSlots.name,
      startTime: volunteerSlots.startTime,
      endTime: volunteerSlots.endTime,
    })
    .from(volunteerAssignments)
    .innerJoin(volunteerSlots, eq(volunteerSlots.id, volunteerAssignments.slotId))
    .where(and(eq(volunteerAssignments.userId, userId), eq(volunteerSlots.eventId, eventId)))
    .orderBy(sql`${volunteerSlots.startTime} asc nulls first`, asc(volunteerSlots.name));
}

// Dois turnos ao mesmo tempo? Posto sem horário (dia todo) bate com qualquer outro.
export function overlaps(
  a: { startTime: string | null; endTime: string | null },
  b: { startTime: string | null; endTime: string | null },
) {
  if (!a.startTime || !a.endTime || !b.startTime || !b.endTime) return true;
  return a.startTime < b.endTime && b.startTime < a.endTime;
}

// Voluntários com login que podem ser escalados, com as áreas de cada um (para sugerir os do setor).
export async function listAssignableUsers() {
  const rows = await db
    .select({ id: users.id, name: users.name, area: userAreas.area })
    .from(users)
    .leftJoin(userAreas, eq(userAreas.userId, users.id))
    .where(eq(users.active, true))
    .orderBy(asc(users.name));
  const byUser = new Map<string, { id: string; name: string; areas: Area[] }>();
  for (const r of rows) {
    const u = byUser.get(r.id) ?? { id: r.id, name: r.name, areas: [] };
    if (r.area) u.areas.push(r.area);
    byUser.set(r.id, u);
  }
  return [...byUser.values()];
}

// Evento anterior mais recente que tem postos nesta área (para copiar a escala).
export async function findEventToCopy(eventId: string, area: Area) {
  const [row] = await db
    .selectDistinct({ id: events.id, name: events.name, date: events.date })
    .from(events)
    .innerJoin(volunteerSlots, eq(volunteerSlots.eventId, events.id))
    .where(and(ne(events.id, eventId), eq(volunteerSlots.area, area)))
    .orderBy(desc(events.date))
    .limit(1);
  return row ?? null;
}

// Necessário × escalado por área (painel e visão geral).
export function summarize(slots: ScheduleSlot[]) {
  const needed = slots.reduce((s, x) => s + x.needed, 0);
  const have = slots.reduce((s, x) => s + x.people.length, 0);
  // Sobra num posto não cobre falta em outro.
  const missing = slots.reduce((s, x) => s + Math.max(0, x.needed - x.people.length), 0);
  return { needed, have, missing };
}
