import "server-only";
import { and, count, desc, eq, inArray, lt, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  attendances,
  basketEnrollments,
  categories,
  distributionLines,
  distributions,
  events,
  families,
  items,
  stockMovements,
} from "@/db/schema";
import type { StockArea } from "../constants";
import { countReturningByEvent } from "./attendance";
import { eventLabel, todayIso } from "../text";

// Números e séries do painel da página inicial. Sempre filtrados pelas áreas de quem vê.

const local = (col: unknown) => sql`(${col} at time zone 'America/Sao_Paulo')`;
const none = sql`false`;
// Membro da igreja (sem a marca = visitante): o painel mostra os dois separados.
const member = sql`${families.churchMemberAt} is not null`;

export async function getTiles(areas: StockArea[], eventId: string | null) {
  const today = todayIso();
  const month = `${today.slice(0, 7)}-01`;
  const inAreas = areas.length ? inArray(distributions.area, areas) : none;

  // Presença no evento ativo (todas as áreas): famílias e pessoas informadas.
  const [served] = eventId
    ? await db
        .select({
          n: count(),
          people: sql<number>`coalesce(sum(${attendances.peopleCount}), 0)::int`,
          members: sql<number>`count(*) filter (where ${member})::int`,
        })
        .from(attendances)
        .innerJoin(families, eq(families.id, attendances.familyId))
        .where(eq(attendances.eventId, eventId))
    : [{ n: 0, people: 0, members: 0 }];

  const [deliveredToday] = await db
    .select({
      n: sql<number>`coalesce(sum(${distributionLines.quantity}), 0)::int`,
      members: sql<number>`coalesce(sum(${distributionLines.quantity}) filter (where ${member}), 0)::int`,
    })
    .from(distributionLines)
    .innerJoin(distributions, eq(distributions.id, distributionLines.distributionId))
    .innerJoin(families, eq(families.id, distributions.familyId))
    .where(and(inAreas, sql`${local(distributions.createdAt)}::date = ${today}`));

  const [donatedMonth] = areas.length
    ? await db
        .select({ n: sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int` })
        .from(stockMovements)
        .innerJoin(items, eq(items.id, stockMovements.itemId))
        .innerJoin(categories, eq(categories.id, items.categoryId))
        .where(
          and(
            inArray(categories.area, areas),
            inArray(stockMovements.type, ["ENTRADA_DOACAO", "ENTRADA_COMPRA"]),
            sql`${local(stockMovements.createdAt)}::date >= ${month}`,
          ),
        )
    : [{ n: 0 }];

  // Saldo de agora (entradas − saídas, ajustes incluídos): o mesmo total da tela do estoque.
  // "Doações no mês" só soma entradas, então peça lançada a mais e corrigida depois continua lá.
  const [inStock] = areas.length
    ? await db
        .select({ n: sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int` })
        .from(stockMovements)
        .innerJoin(items, eq(items.id, stockMovements.itemId))
        .innerJoin(categories, eq(categories.id, items.categoryId))
        .where(inArray(categories.area, areas))
    : [{ n: 0 }];

  let baskets: { delivered: number; enrolled: number } | null = null;
  if (areas.includes("CESTAS")) {
    const [d] = await db
      .select({ n: count() })
      .from(distributions)
      .where(and(eq(distributions.area, "CESTAS"), eq(distributions.referenceMonth, month)));
    const [e] = await db.select({ n: count() }).from(basketEnrollments).where(eq(basketEnrollments.status, "ATIVA"));
    baskets = { delivered: d.n, enrolled: e.n };
  }

  return {
    served: served.n,
    servedPeople: served.people,
    servedMembers: served.members,
    deliveredToday: deliveredToday.n,
    deliveredTodayMembers: deliveredToday.members,
    donatedMonth: donatedMonth.n,
    inStock: inStock.n,
    baskets,
  };
}

// Semanas (segunda a domingo) das últimas N, inclusive a atual, como "AAAA-MM-DD" da segunda.
function lastWeeks(n: number): string[] {
  const now = new Date(`${todayIso()}T12:00:00-03:00`);
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() - (n - 1 - i) * 7);
    return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  });
}
const weekOf = (col: unknown) => sql<string>`to_char(date_trunc('week', ${local(col)}), 'YYYY-MM-DD')`;

export async function getWeeklyFlow(areas: StockArea[], weeks = 10) {
  const labels = lastWeeks(weeks);
  if (!areas.length) return labels.map((week) => ({ week, entradas: 0, entregas: 0 }));
  const rows = await db
    .select({
      week: weekOf(stockMovements.createdAt),
      entradas: sql<number>`coalesce(sum(${stockMovements.quantity}) filter (where ${stockMovements.type} in ('ENTRADA_DOACAO', 'ENTRADA_COMPRA')), 0)::int`,
      entregas: sql<number>`coalesce(-sum(${stockMovements.quantity}) filter (where ${stockMovements.type} = 'SAIDA_ENTREGA'), 0)::int`,
    })
    .from(stockMovements)
    .innerJoin(items, eq(items.id, stockMovements.itemId))
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(and(inArray(categories.area, areas), sql`${local(stockMovements.createdAt)}::date >= ${labels[0]}`))
    .groupBy(sql`1`);
  return labels.map((week) => {
    const r = rows.find((x) => x.week === week);
    return { week, entradas: r?.entradas ?? 0, entregas: r?.entregas ?? 0 };
  });
}

export async function getWeeklyByArea(areas: StockArea[], weeks = 10) {
  const labels = lastWeeks(weeks);
  const rows = areas.length
    ? await db
        .select({ week: weekOf(distributions.createdAt), area: distributions.area, n: count() })
        .from(distributions)
        .where(and(inArray(distributions.area, areas), sql`${local(distributions.createdAt)}::date >= ${labels[0]}`))
        .groupBy(sql`1`, distributions.area)
    : [];
  return labels.map((week) =>
    Object.fromEntries([
      ["week", week],
      ...areas.map((a) => [a, rows.find((r) => r.week === week && r.area === a)?.n ?? 0]),
    ]),
  ) as ({ week: string } & Partial<Record<StockArea, number>>)[];
}

// Categorias com mínimo primeiro (as abaixo dele no topo), depois as de maior saldo.
export async function getStockVsMin(areas: StockArea[], limit = 10) {
  if (!areas.length) return [];
  const balance = sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int`;
  const rows = await db
    .select({ area: categories.area, name: categories.name, minStock: categories.minStock, balance })
    .from(categories)
    .leftJoin(items, eq(items.categoryId, categories.id))
    .leftJoin(stockMovements, eq(stockMovements.itemId, items.id))
    .where(and(inArray(categories.area, areas), eq(categories.active, true)))
    .groupBy(categories.id);
  const low = (r: (typeof rows)[number]) => r.minStock !== null && r.balance < r.minStock;
  return rows
    .filter((r) => r.balance > 0 || r.minStock !== null)
    .sort((a, b) => Number(low(b)) - Number(low(a)) || Number(b.minStock !== null) - Number(a.minStock !== null) || b.balance - a.balance)
    .slice(0, limit)
    .map((r) => ({ ...r, low: low(r) }));
}

// Por evento: famílias que chegaram nele (novos cadastros) e as que já eram atendidas e voltaram.
export async function getNewByEvent(limit = 6) {
  const list = await db
    .select({ id: events.id, name: events.name, date: events.date })
    .from(events)
    .where(sql`${events.date} <= ${todayIso()}`)
    .orderBy(desc(events.date))
    .limit(limit);
  if (!list.length) return [];
  const ids = list.map((e) => e.id);
  const fresh = await db
    .select({ eventId: families.firstEventId, n: count() })
    .from(families)
    .where(inArray(families.firstEventId, ids))
    .groupBy(families.firstEventId);
  // Voltaram = presentes no evento (check-in, entrega ou atendimento) que já tinham cadastro antes.
  const back = await countReturningByEvent(ids);
  return list.reverse().map((e) => ({
    event: eventLabel(e.name),
    date: e.date,
    novos: fresh.find((f) => f.eventId === e.id)?.n ?? 0,
    retornos: back.find((b) => b.eventId === e.id)?.n ?? 0,
  }));
}

export async function countQuickRegistrations() {
  const [r] = await db.select({ n: count() }).from(families).where(eq(families.status, "RAPIDO"));
  return r.n;
}

export async function countEnrollmentsInReview() {
  const [r] = await db.select({ n: count() }).from(basketEnrollments).where(eq(basketEnrollments.status, "EM_AVALIACAO"));
  return r.n;
}

// Famílias cadastradas há mais de N dias que não recebem nada há N dias (ou nunca receberam).
export async function countFamiliesWithoutService(days = 60) {
  const since = sql`now() - make_interval(days => ${days})`;
  const recent = db
    .select({ id: distributions.familyId })
    .from(distributions)
    .where(sql`${distributions.createdAt} >= ${since}`);
  const [r] = await db
    .select({ n: count() })
    .from(families)
    .where(and(lt(families.createdAt, since), notInArray(families.id, recent)));
  return r.n;
}
