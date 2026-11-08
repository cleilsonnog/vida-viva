"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { booths, boothTallies, categories, items, stockMovements } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireStockArea } from "@/lib/auth";
import { isBoothArea, stockAreaSlug, type BoothArea } from "@/lib/constants";
import { getBoothItems } from "@/lib/data/booths";
import { getActiveEvent } from "@/lib/data/events";
import { lockBalances } from "@/lib/data/stock";
import { formToObject, isUniqueViolation } from "@/lib/forms";
import { boothLinesSchema, boothSchema, fieldErrors, type FieldErrors, type FormState } from "@/lib/validations";

// A área chega do navegador (bind): confere que é área com barracas e que a pessoa é dela.
async function requireBoothArea(area: BoothArea, opts: { coordinator?: boolean } = {}) {
  if (!isBoothArea(area)) redirect("/sem-acesso");
  return requireStockArea(area, opts);
}

const path = (area: BoothArea) => `/estoque/${stockAreaSlug(area)}/barracas`;
const NO_EVENT = "Sem evento ativo. Peça ao administrador para ativar o evento do dia.";

export async function createBooth(area: BoothArea, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireBoothArea(area, { coordinator: true });
  const parsed = boothSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  try {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(booths)
        .values({ area, name: parsed.data.name, createdBy: user.id })
        .returning({ id: booths.id });
      await audit({ userId: user.id, action: "CREATE", entity: "booth", entityId: row.id }, tx);
    });
  } catch (error) {
    if (isUniqueViolation(error, "booths_area_name_idx")) return { errors: { name: ["Já existe uma barraca com este nome"] } };
    throw error;
  }
  revalidatePath(path(area), "layout");
  return { ok: true, message: "Barraca criada." };
}

// Desativar só esconde das próximas ações; o que já saiu continua no relatório.
export async function setBoothActive(area: BoothArea, boothId: string, active: boolean) {
  const user = await requireBoothArea(area, { coordinator: true });
  await db.transaction(async (tx) => {
    await tx.update(booths).set({ active }).where(and(eq(booths.id, boothId), eq(booths.area, area)));
    await audit({ userId: user.id, action: active ? "ACTIVATE" : "DEACTIVATE", entity: "booth", entityId: boothId }, tx);
  });
  revalidatePath(path(area), "layout");
}

function lineErrors(errors: { index: number; message: string }[]): FormState {
  const fields: FieldErrors = Object.fromEntries(errors.map((e) => [`lines.${e.index}.quantity`, [e.message]]));
  return { errors: fields, message: "Confira as quantidades destacadas." };
}

// O formulário manda o índice da linha junto, para o erro voltar no campo certo mesmo
// com as linhas em branco filtradas.
function readLines(formData: FormData) {
  const raw = formToObject(formData).lines;
  const indexed = (Array.isArray(raw) ? raw : []).map((l, index) => ({ ...(l as object), index }));
  const parsed = boothLinesSchema.safeParse({ lines: indexed });
  if (!parsed.success) {
    return { error: { errors: fieldErrors(parsed.error), message: "Informe a quantidade de pelo menos um item." } satisfies FormState };
  }
  // Mesma variante duas vezes vira uma linha só.
  const merged = new Map<string, number>();
  for (const l of parsed.data.lines) merged.set(l.itemId, (merged.get(l.itemId) ?? 0) + l.quantity);
  const index = new Map(indexed.map((l) => [(l as { itemId?: string }).itemId, l.index]));
  return { lines: [...merged].map(([itemId, quantity]) => ({ itemId, quantity, index: index.get(itemId) ?? 0 })) };
}

async function getActiveBooth(area: BoothArea, boothId: string) {
  return db.query.booths.findFirst({
    where: and(eq(booths.id, boothId), eq(booths.area, area), eq(booths.active, true)),
    columns: { id: true, name: true },
  });
}

// Brindes levados para a barraca: saem do estoque já no evento ativo.
export async function sendToBooth(area: BoothArea, boothId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireBoothArea(area);
  const [event, booth] = await Promise.all([getActiveEvent(), getActiveBooth(area, boothId)]);
  if (!event) return { message: NO_EVENT };
  if (!booth) return { message: "Barraca não encontrada ou desativada." };
  const read = readLines(formData);
  if (read.error) return read.error;
  const { lines } = read;

  // As variantes têm que ser desta área.
  const valid = await db
    .select({ id: items.id })
    .from(items)
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(and(eq(categories.area, area), inArray(items.id, lines.map((l) => l.itemId))));
  const validIds = new Set(valid.map((v) => v.id));
  const invalid = lines.filter((l) => !validIds.has(l.itemId));
  if (invalid.length) return lineErrors(invalid.map((l) => ({ index: l.index, message: "Item inválido" })));

  const result = await db.transaction(async (tx) => {
    // Trava o saldo: duas saídas ao mesmo tempo não deixam o estoque negativo.
    const balances = await lockBalances(tx, lines.map((l) => l.itemId));
    const short = lines.filter((l) => l.quantity > (balances.get(l.itemId) ?? 0));
    if (short.length) {
      return lineErrors(short.map((l) => ({ index: l.index, message: `Só há ${balances.get(l.itemId) ?? 0} no estoque` })));
    }
    await tx.insert(stockMovements).values(
      lines.map((l) => ({ itemId: l.itemId, quantity: -l.quantity, type: "SAIDA_BARRACA" as const, eventId: event.id, boothId, userId: user.id })),
    );
    const total = lines.reduce((s, l) => s + l.quantity, 0);
    await audit({ userId: user.id, action: "SAIDA_BARRACA", entity: "booth", entityId: boothId, details: { area, total, lines: lines.length } }, tx);
    return null;
  });
  if (result) return result;

  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
  redirect(`${path(area)}?ok=saida`);
}

// O que sobrou na barraca volta ao estoque. Não volta mais do que saiu para ela neste evento.
export async function returnFromBooth(area: BoothArea, boothId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireBoothArea(area);
  const event = await getActiveEvent();
  if (!event) return { message: NO_EVENT };
  const booth = await db.query.booths.findFirst({ where: and(eq(booths.id, boothId), eq(booths.area, area)), columns: { id: true } });
  if (!booth) return { message: "Barraca não encontrada." };
  const read = readLines(formData);
  if (read.error) return read.error;
  const { lines } = read;

  const result = await db.transaction(async (tx) => {
    // Mesma trava das saídas: duas devoluções simultâneas não devolvem o mesmo brinde duas vezes.
    await lockBalances(tx, lines.map((l) => l.itemId));
    const atBooth = new Map((await getBoothItems(boothId, event.id, tx)).map((r) => [r.itemId, r.atBooth]));
    const over = lines.filter((l) => l.quantity > (atBooth.get(l.itemId) ?? 0));
    if (over.length) {
      return lineErrors(over.map((l) => ({ index: l.index, message: `Só há ${atBooth.get(l.itemId) ?? 0} nesta barraca` })));
    }
    await tx.insert(stockMovements).values(
      lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, type: "DEVOLUCAO_BARRACA" as const, eventId: event.id, boothId, userId: user.id })),
    );
    const total = lines.reduce((s, l) => s + l.quantity, 0);
    await audit({ userId: user.id, action: "DEVOLUCAO_BARRACA", entity: "booth", entityId: boothId, details: { area, total, lines: lines.length } }, tx);
    return null;
  });
  if (result) return result;

  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
  redirect(`${path(area)}?ok=devolucao`);
}

// Contador de crianças: soma no banco (vários celulares na mesma barraca não se atropelam).
// Sem auditoria: seria uma linha por criança.
export async function tallyBooth(area: BoothArea, boothId: string, delta: 1 | -1): Promise<{ count: number } | { error: string }> {
  await requireBoothArea(area);
  if (delta !== 1 && delta !== -1) return { error: "Valor inválido." };
  const [event, booth] = await Promise.all([getActiveEvent(), getActiveBooth(area, boothId)]);
  if (!event) return { error: NO_EVENT };
  if (!booth) return { error: "Barraca não encontrada ou desativada." };

  const [row] = await db
    .insert(boothTallies)
    .values({ boothId, eventId: event.id, count: Math.max(0, delta) })
    .onConflictDoUpdate({
      target: [boothTallies.boothId, boothTallies.eventId],
      set: { count: sql`greatest(0, ${boothTallies.count} + ${delta})` },
    })
    .returning({ count: boothTallies.count });
  return { count: row.count };
}
