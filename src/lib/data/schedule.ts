import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { events, userAreas, users, volunteerAssignments, volunteerSlots } from "@/db/schema";
import type { Area } from "../constants";

export type ScheduleSlot = Awaited<ReturnType<typeof listSchedule>>[number];
type Shift = { startTime: string | null; endTime: string | null };
// Horário da ação (evento); sem ele, a cobertura vai do primeiro ao último turno escalado.
export type DayWindow = { start: string; end: string } | null;

// "13:00:00" do Postgres vira "13:00".
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

// Postos do evento nas áreas pedidas, cada um com quem já está escalado (e em que horário).
export async function listSchedule(eventId: string, areas: Area[]) {
  if (areas.length === 0) return [];
  const slots = await db
    .select({
      id: volunteerSlots.id,
      area: volunteerSlots.area,
      name: volunteerSlots.name,
      needed: volunteerSlots.needed,
    })
    .from(volunteerSlots)
    .where(and(eq(volunteerSlots.eventId, eventId), inArray(volunteerSlots.area, areas)))
    .orderBy(asc(volunteerSlots.area), asc(volunteerSlots.name));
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
      userPhone: users.phone,
      startTime: volunteerAssignments.startTime,
      endTime: volunteerAssignments.endTime,
    })
    .from(volunteerAssignments)
    .leftJoin(users, eq(users.id, volunteerAssignments.userId))
    .where(
      inArray(
        volunteerAssignments.slotId,
        slots.map((s) => s.id),
      ),
    )
    // Dia todo primeiro, depois por horário de entrada.
    .orderBy(sql`${volunteerAssignments.startTime} asc nulls first`, asc(volunteerAssignments.createdAt));

  return slots.map((s) => ({
    ...s,
    people: people
      .filter((p) => p.slotId === s.id)
      .map((p) => ({
        id: p.id,
        userId: p.userId,
        name: p.name ?? p.freeName ?? "",
        // Com login, o telefone do cadastro do voluntário (se não digitaram outro na escala).
        phone: p.phone ?? p.userPhone,
        startTime: hhmm(p.startTime),
        endTime: hhmm(p.endTime),
      })),
  }));
}

// Onde o voluntário está escalado no evento, em ordem de horário (painel dele).
export async function listMySchedule(userId: string, eventId: string) {
  return db
    .select({
      id: volunteerAssignments.id,
      area: volunteerSlots.area,
      name: volunteerSlots.name,
      startTime: volunteerAssignments.startTime,
      endTime: volunteerAssignments.endTime,
    })
    .from(volunteerAssignments)
    .innerJoin(volunteerSlots, eq(volunteerSlots.id, volunteerAssignments.slotId))
    .where(and(eq(volunteerAssignments.userId, userId), eq(volunteerSlots.eventId, eventId)))
    .orderBy(sql`${volunteerAssignments.startTime} asc nulls first`, asc(volunteerSlots.name));
}

// Dois turnos ao mesmo tempo? Sem horário (dia todo) bate com qualquer outro.
export function overlaps(a: Shift, b: Shift) {
  if (!a.startTime || !a.endTime || !b.startTime || !b.endTime) return true;
  return a.startTime < b.endTime && b.startTime < a.endTime;
}

// Quantas pessoas estão no posto em cada faixa do dia. O "precisa de" vale para qualquer
// momento; a falta do posto é a do horário mais vazio.
export function coverage(people: Shift[], needed: number, window: DayWindow) {
  const allDay = people.filter((p) => !p.startTime).length;
  const timed = people.filter((p) => p.startTime && p.endTime) as { startTime: string; endTime: string }[];
  const points = new Set<string>();
  if (window) [window.start, window.end].forEach((t) => points.add(t));
  for (const p of timed) [p.startTime, p.endTime].forEach((t) => points.add(t.slice(0, 5)));
  let sorted = [...points].sort();
  if (window) sorted = sorted.filter((t) => t >= window.start && t <= window.end);

  // Ninguém com horário e sem horário da ação: só conta quem fica o dia todo.
  if (sorted.length < 2) {
    return { segments: [], lowest: allDay, missing: Math.max(0, needed - allDay) };
  }
  const segments: { start: string; end: string; count: number }[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const [start, end] = [sorted[i], sorted[i + 1]];
    const count = allDay + timed.filter((p) => p.startTime.slice(0, 5) <= start && p.endTime.slice(0, 5) >= end).length;
    const last = segments.at(-1);
    // Faixas vizinhas com a mesma contagem viram uma só.
    if (last && last.count === count) last.end = end;
    else segments.push({ start, end, count });
  }
  const lowest = Math.min(...segments.map((s) => s.count));
  return { segments, lowest, missing: Math.max(0, needed - lowest) };
}

export function eventWindow(event: { startTime: string | null; endTime: string | null }): DayWindow {
  return event.startTime && event.endTime ? { start: hhmm(event.startTime)!, end: hhmm(event.endTime)! } : null;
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

// Situação de um conjunto de postos (setor ou evento): pessoas escaladas e a falta somada
// posto a posto, cada um no seu horário mais vazio (sobra num posto não cobre outro).
export function summarize(slots: ScheduleSlot[], window: DayWindow) {
  const people = slots.reduce((s, x) => s + x.people.length, 0);
  const missing = slots.reduce((s, x) => s + coverage(x.people, x.needed, window).missing, 0);
  return { people, missing };
}
