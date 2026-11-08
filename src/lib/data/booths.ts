import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { booths, boothTallies, categories, items, stockMovements } from "@/db/schema";
import type { BoothArea } from "../constants";

export async function listBooths(area: BoothArea, opts: { includeInactive?: boolean } = {}) {
  return db
    .select({ id: booths.id, name: booths.name, active: booths.active })
    .from(booths)
    .where(and(eq(booths.area, area), opts.includeInactive ? undefined : eq(booths.active, true)))
    .orderBy(asc(booths.name));
}

export async function getBooth(area: BoothArea, boothId: string) {
  return (
    (await db.query.booths.findFirst({
      where: and(eq(booths.id, boothId), eq(booths.area, area)),
      columns: { id: true, name: true, active: true },
    })) ?? null
  );
}

const sentQty = sql<number>`coalesce(sum(case when ${stockMovements.type} = 'SAIDA_BARRACA' then -${stockMovements.quantity} else 0 end), 0)::int`;
const backQty = sql<number>`coalesce(sum(case when ${stockMovements.type} = 'DEVOLUCAO_BARRACA' then ${stockMovements.quantity} else 0 end), 0)::int`;

// Resumo do evento por barraca: quanto saiu, quanto voltou e quantas crianças o contador marcou.
export async function getBoothSummary(area: BoothArea, eventId: string) {
  const [list, moves, tallies] = await Promise.all([
    listBooths(area, { includeInactive: true }),
    db
      .select({ boothId: stockMovements.boothId, sent: sentQty, back: backQty })
      .from(stockMovements)
      .innerJoin(booths, eq(booths.id, stockMovements.boothId))
      .where(and(eq(booths.area, area), eq(stockMovements.eventId, eventId)))
      .groupBy(stockMovements.boothId),
    db
      .select({ boothId: boothTallies.boothId, count: boothTallies.count })
      .from(boothTallies)
      .innerJoin(booths, eq(booths.id, boothTallies.boothId))
      .where(and(eq(booths.area, area), eq(boothTallies.eventId, eventId))),
  ]);
  return list
    .map((b) => {
      const m = moves.find((x) => x.boothId === b.id);
      const sent = m?.sent ?? 0;
      const back = m?.back ?? 0;
      return { ...b, sent, back, given: sent - back, children: tallies.find((t) => t.boothId === b.id)?.count ?? 0 };
    })
    // Barraca desativada só aparece se teve movimento neste evento.
    .filter((b) => b.active || b.sent > 0 || b.children > 0);
}

// O que está na barraca agora (saiu − voltou), por variante. Limita a devolução.
export async function getBoothItems(boothId: string, eventId: string, tx: Tx | typeof db = db) {
  const rows = await tx
    .select({
      itemId: items.id,
      categoryName: categories.name,
      gender: items.gender,
      ageGroup: items.ageGroup,
      size: items.size,
      sent: sentQty,
      back: backQty,
    })
    .from(stockMovements)
    .innerJoin(items, eq(items.id, stockMovements.itemId))
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(and(eq(stockMovements.boothId, boothId), eq(stockMovements.eventId, eventId)))
    .groupBy(items.id, categories.name)
    .orderBy(asc(categories.name), asc(items.gender), asc(items.ageGroup), asc(items.size));
  return rows.map((r) => ({ ...r, atBooth: r.sent - r.back }));
}

export async function getBoothTally(boothId: string, eventId: string) {
  const [row] = await db
    .select({ count: boothTallies.count })
    .from(boothTallies)
    .where(and(eq(boothTallies.boothId, boothId), eq(boothTallies.eventId, eventId)));
  return row?.count ?? 0;
}
