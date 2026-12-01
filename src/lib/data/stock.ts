import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import {
  categories,
  distributionLines,
  distributionRules,
  distributions,
  donationBatches,
  events,
  families,
  items,
  people,
  stockMovements,
  users,
} from "@/db/schema";
import type { AGE_GROUPS, Area, SIZE_TYPES, StockArea } from "../constants";

export async function listCategories(area: StockArea, opts: { includeInactive?: boolean } = {}) {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      sizeType: categories.sizeType,
      minStock: categories.minStock,
      active: categories.active,
    })
    .from(categories)
    .where(and(eq(categories.area, area), opts.includeInactive ? undefined : eq(categories.active, true)))
    .orderBy(asc(categories.name));
}

// Quantas variantes (peças de qualquer tamanho) cada categoria já teve: sem nenhuma, dá para excluir.
export async function countItemsByCategory(area: StockArea): Promise<Map<string, number>> {
  const rows = await db
    .select({ categoryId: items.categoryId, n: count() })
    .from(items)
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(eq(categories.area, area))
    .groupBy(items.categoryId);
  return new Map(rows.map((r) => [r.categoryId, r.n]));
}

export type StockLine = {
  itemId: string;
  categoryId: string;
  categoryName: string;
  gender: "FEMININO" | "MASCULINO" | "UNISSEX";
  ageGroup: (typeof AGE_GROUPS)[number];
  size: string;
  sizeType: (typeof SIZE_TYPES)[number];
  balance: number;
};

// Saldo = soma das movimentações. Só aparecem variantes com saldo diferente de zero.
export async function getStockBalance(area: StockArea): Promise<StockLine[]> {
  const balance = sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int`;
  return db
    .select({
      itemId: items.id,
      categoryId: categories.id,
      categoryName: categories.name,
      gender: items.gender,
      ageGroup: items.ageGroup,
      size: items.size,
      sizeType: categories.sizeType,
      balance,
    })
    .from(items)
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .leftJoin(stockMovements, eq(stockMovements.itemId, items.id))
    .where(eq(categories.area, area))
    .groupBy(items.id, categories.id)
    .having(sql`${balance} <> 0`)
    .orderBy(asc(categories.name), asc(items.gender), asc(items.ageGroup), asc(items.size));
}

export async function listRecentDonations(area: StockArea, limit = 15) {
  return db
    .select({
      id: donationBatches.id,
      receivedAt: donationBatches.receivedAt,
      donor: donationBatches.donor,
      userName: users.name,
      total: sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int`,
    })
    .from(donationBatches)
    .innerJoin(users, eq(users.id, donationBatches.userId))
    .leftJoin(stockMovements, eq(stockMovements.batchId, donationBatches.id))
    .where(eq(donationBatches.area, area))
    .groupBy(donationBatches.id, users.name)
    .orderBy(desc(donationBatches.receivedAt), desc(donationBatches.createdAt))
    .limit(limit);
}

export async function getItem(area: StockArea, itemId: string) {
  const [item] = await db
    .select({
      id: items.id,
      gender: items.gender,
      ageGroup: items.ageGroup,
      size: items.size,
      sizeType: categories.sizeType,
      categoryName: categories.name,
      balance: sql<number>`(select coalesce(sum(${stockMovements.quantity}), 0)::int from ${stockMovements} where ${stockMovements.itemId} = ${items.id})`,
    })
    .from(items)
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(and(eq(items.id, itemId), eq(categories.area, area)));
  return item ?? null;
}

export async function listItemMovements(itemId: string, limit = 50) {
  return db
    .select({
      id: stockMovements.id,
      type: stockMovements.type,
      quantity: stockMovements.quantity,
      notes: stockMovements.notes,
      recipient: stockMovements.recipient,
      createdAt: stockMovements.createdAt,
      userName: users.name,
      donor: donationBatches.donor,
      familyId: distributions.familyId,
      familyCode: families.code,
    })
    .from(stockMovements)
    .innerJoin(users, eq(users.id, stockMovements.userId))
    .leftJoin(donationBatches, eq(donationBatches.id, stockMovements.batchId))
    .leftJoin(distributions, eq(distributions.id, stockMovements.distributionId))
    .leftJoin(families, eq(families.id, distributions.familyId))
    .where(eq(stockMovements.itemId, itemId))
    .orderBy(desc(stockMovements.createdAt))
    .limit(limit);
}

// Itens que podem sair agora (saldo positivo), para o formulário de entrega.
export async function listAvailableItems(area: StockArea) {
  const lines = await getStockBalance(area);
  return lines.filter((l) => l.balance > 0);
}

// Trava as variantes até o fim da transação e devolve o saldo de cada uma.
// Evita que duas entregas ao mesmo tempo levem o estoque para negativo.
export async function lockBalances(tx: Tx, itemIds: string[]): Promise<Map<string, number>> {
  for (const id of [...itemIds].sort()) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
  }
  const rows = await tx
    .select({
      itemId: stockMovements.itemId,
      balance: sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int`,
    })
    .from(stockMovements)
    .where(inArray(stockMovements.itemId, itemIds))
    .groupBy(stockMovements.itemId);
  return new Map(itemIds.map((id) => [id, rows.find((r) => r.itemId === id)?.balance ?? 0]));
}

export async function listRules(eventId: string, area: StockArea) {
  return db
    .select({
      id: distributionRules.id,
      categoryId: distributionRules.categoryId,
      categoryName: categories.name,
      maxPerPerson: distributionRules.maxPerPerson,
    })
    .from(distributionRules)
    .leftJoin(categories, eq(categories.id, distributionRules.categoryId))
    .where(and(eq(distributionRules.eventId, eventId), eq(distributionRules.area, area)))
    .orderBy(asc(categories.name));
}

// Quanto a família já levou no evento, por pessoa (nula = entrega para a família) e categoria.
export async function getReceivedInEvent(
  familyId: string,
  eventId: string,
  area: StockArea,
  tx: Tx | typeof db = db,
) {
  return tx
    .select({
      personId: distributions.personId,
      categoryId: items.categoryId,
      quantity: sql<number>`sum(${distributionLines.quantity})::int`,
    })
    .from(distributionLines)
    .innerJoin(distributions, eq(distributions.id, distributionLines.distributionId))
    .innerJoin(items, eq(items.id, distributionLines.itemId))
    .where(
      and(
        eq(distributions.familyId, familyId),
        eq(distributions.eventId, eventId),
        eq(distributions.area, area),
      ),
    )
    .groupBy(distributions.personId, items.categoryId);
}

export async function listFamilyDeliveries(familyId: string, area: StockArea, limit = 10) {
  return db
    .select({
      id: distributions.id,
      createdAt: distributions.createdAt,
      referenceMonth: distributions.referenceMonth,
      personName: people.fullName,
      userName: users.name,
      overrideReason: distributions.overrideReason,
      total: sql<number>`(select coalesce(sum(${distributionLines.quantity}), 0)::int from ${distributionLines} where ${distributionLines.distributionId} = ${distributions.id})`,
    })
    .from(distributions)
    .innerJoin(users, eq(users.id, distributions.userId))
    .leftJoin(people, eq(people.id, distributions.personId))
    .where(and(eq(distributions.familyId, familyId), eq(distributions.area, area)))
    .orderBy(desc(distributions.createdAt))
    .limit(limit);
}

// Tudo o que a família recebeu, de todas as áreas, com os itens de cada entrega (ficha da família).
// `areas` = só as entregas dessas áreas (quem não vê o histórico completo); null = todas.
export async function listFamilyDistributions(familyId: string, areas: readonly Area[] | null = null, limit = 50) {
  if (areas && areas.length === 0) return [];
  const list = await db
    .select({
      id: distributions.id,
      area: distributions.area,
      createdAt: distributions.createdAt,
      referenceMonth: distributions.referenceMonth,
      personName: people.fullName,
      eventName: events.name,
      userName: users.name,
      overrideReason: distributions.overrideReason,
      notes: distributions.notes,
    })
    .from(distributions)
    .innerJoin(users, eq(users.id, distributions.userId))
    .leftJoin(people, eq(people.id, distributions.personId))
    .leftJoin(events, eq(events.id, distributions.eventId))
    .where(and(eq(distributions.familyId, familyId), areas ? inArray(distributions.area, [...areas]) : undefined))
    .orderBy(desc(distributions.createdAt))
    .limit(limit);
  if (list.length === 0) return [];

  const lines = await db
    .select({
      distributionId: distributionLines.distributionId,
      quantity: distributionLines.quantity,
      categoryName: categories.name,
      gender: items.gender,
      ageGroup: items.ageGroup,
      size: items.size,
    })
    .from(distributionLines)
    .innerJoin(items, eq(items.id, distributionLines.itemId))
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(inArray(distributionLines.distributionId, list.map((d) => d.id)))
    .orderBy(asc(categories.name));

  return list.map((d) => ({ ...d, lines: lines.filter((l) => l.distributionId === d.id) }));
}

// Doações avulsas sem destinatário: nem família, nem nome.
const pendingDonation = and(
  eq(stockMovements.type, "SAIDA_DOACAO"),
  isNull(stockMovements.recipient),
  isNull(stockMovements.distributionId),
);

export async function countPendingDonations(area: StockArea) {
  const [row] = await db
    .select({ n: count() })
    .from(stockMovements)
    .innerJoin(items, eq(items.id, stockMovements.itemId))
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(and(pendingDonation, eq(categories.area, area)));
  return row.n;
}

export async function listPendingDonations(area: StockArea, movementId?: string) {
  return db
    .select({
      id: stockMovements.id,
      quantity: sql<number>`-${stockMovements.quantity}`,
      notes: stockMovements.notes,
      createdAt: stockMovements.createdAt,
      userName: users.name,
      categoryName: categories.name,
      gender: items.gender,
      ageGroup: items.ageGroup,
      size: items.size,
    })
    .from(stockMovements)
    .innerJoin(items, eq(items.id, stockMovements.itemId))
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .innerJoin(users, eq(users.id, stockMovements.userId))
    .where(
      and(
        pendingDonation,
        eq(categories.area, area),
        movementId ? eq(stockMovements.id, movementId) : undefined,
      ),
    )
    .orderBy(desc(stockMovements.createdAt));
}

// Categorias abaixo do mínimo, inclusive as que zeraram (não aparecem no saldo).
export async function getLowStock(area: StockArea) {
  const balance = sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int`;
  return db
    .select({ categoryId: categories.id, name: categories.name, minStock: categories.minStock, balance })
    .from(categories)
    .leftJoin(items, eq(items.categoryId, categories.id))
    .leftJoin(stockMovements, eq(stockMovements.itemId, items.id))
    .where(and(eq(categories.area, area), eq(categories.active, true), isNotNull(categories.minStock)))
    .groupBy(categories.id)
    .having(sql`${balance} < ${categories.minStock}`)
    .orderBy(asc(categories.name));
}
