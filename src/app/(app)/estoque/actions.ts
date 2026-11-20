"use server";

import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, type Tx } from "@/db";
import {
  basketEnrollments,
  categories,
  distributionLines,
  distributionRules,
  distributions,
  donationBatches,
  families,
  items,
  people,
  stockMovements,
} from "@/db/schema";
import { markPresent } from "@/lib/attendance";
import { audit } from "@/lib/audit";
import { isCoordinator, requireStockArea } from "@/lib/auth";
import { basketBlockReason, describeVariant, stockAreaSlug, type StockArea } from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { getReceivedInEvent, listCategories, listRules, lockBalances } from "@/lib/data/stock";
import { hit, LIMITS, waitMessage } from "@/lib/rate-limit";
import { formToObject, isForeignKeyViolation, isUniqueViolation } from "@/lib/forms";
import {
  IMPORT_MAX_BYTES,
  parseStockSheets,
  readSpreadsheet,
  type ImportError,
  type ImportLine,
} from "@/lib/stock-import";
import { isUuid, todayIso } from "@/lib/text";
import { ANONYMIZED_MESSAGE, isAnonymized } from "@/lib/data/families";
import {
  adjustmentSchema,
  categorySchema,
  deliverySchema,
  minStockSchema,
  donationSchema,
  fieldErrors,
  stockImportSchema,
  type DonationInput,
  recipientSchema,
  ruleSchema,
  type FieldErrors,
  type FormState,
} from "@/lib/validations";

// Qualquer voluntário da área registra a doação que chegou.
export async function registerDonation(
  area: StockArea,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireStockArea(area);
  const data = formToObject(formData);
  const parsed = donationSchema.safeParse({ ...data, lines: data.lines ?? [] });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." };
  }
  const input = parsed.data;

  const checked = await checkDonationLines(area, input.lines);
  if ("errors" in checked) {
    const errors: FieldErrors = Object.fromEntries(
      checked.errors.map((e) => [`lines.${e.index}.${e.field}`, [e.message]]),
    );
    return { errors, message: "Confira os campos destacados." };
  }
  await saveDonation(area, user.id, { ...input, lines: checked.lines });

  const slug = stockAreaSlug(area);
  revalidatePath(`/estoque/${slug}`);
  redirect(`/estoque/${slug}?doacao=ok`);
}

type DonationLine = DonationInput["lines"][number];

// A categoria tem que ser da área e estar ativa; o tipo dela diz se exige tamanho.
async function checkDonationLines(
  area: StockArea,
  lines: DonationLine[],
): Promise<{ lines: DonationLine[] } | { errors: { index: number; field: string; message: string }[] }> {
  const ids = [...new Set(lines.map((l) => l.categoryId))];
  const found = await db
    .select({ id: categories.id, sizeType: categories.sizeType })
    .from(categories)
    .where(and(inArray(categories.id, ids), eq(categories.area, area), eq(categories.active, true)));
  const sizeTypes = new Map(found.map((c) => [c.id, c.sizeType]));

  const errors: { index: number; field: string; message: string }[] = [];
  const checked = lines.map((line, index) => {
    const sizeType = sizeTypes.get(line.categoryId);
    if (!sizeType) errors.push({ index, field: "categoryId", message: "Categoria inválida" });
    else if (sizeType !== "NENHUM" && !line.size) errors.push({ index, field: "size", message: "Informe o tamanho" });
    return sizeType === "NENHUM" ? { ...line, size: "" } : line;
  });
  return errors.length > 0 ? { errors } : { lines: checked };
}

// Grava o lote em poucas consultas, mesmo com milhares de linhas (planilha).
async function saveDonation(
  area: StockArea,
  userId: string,
  input: { receivedAt: string; donor: string | null; notes: string | null; lines: DonationLine[] },
  details: Record<string, unknown> = {},
) {
  // Mesma variante em várias linhas vira uma só: o upsert não aceita a mesma chave duas vezes.
  const merged = new Map<string, DonationLine>();
  for (const l of input.lines) {
    const key = [l.categoryId, l.gender, l.ageGroup, l.size].join("|");
    const prev = merged.get(key);
    merged.set(key, prev ? { ...prev, quantity: prev.quantity + l.quantity } : l);
  }
  const lines = [...merged.values()];
  const event = await getActiveEvent();

  await db.transaction(async (tx) => {
    const [batch] = await tx
      .insert(donationBatches)
      .values({ area, receivedAt: input.receivedAt, donor: input.donor, notes: input.notes, userId })
      .returning({ id: donationBatches.id });

    // A variante nasce na primeira doação; se estava desativada, volta a valer.
    const variants = await tx
      .insert(items)
      .values(lines.map(({ categoryId, gender, ageGroup, size }) => ({ categoryId, gender, ageGroup, size })))
      .onConflictDoUpdate({
        target: [items.categoryId, items.gender, items.ageGroup, items.size],
        set: { active: true },
      })
      .returning({
        id: items.id,
        categoryId: items.categoryId,
        gender: items.gender,
        ageGroup: items.ageGroup,
        size: items.size,
      });
    const itemIdOf = new Map(variants.map((v) => [[v.categoryId, v.gender, v.ageGroup, v.size].join("|"), v.id]));

    await tx.insert(stockMovements).values(
      lines.map((l) => ({
        itemId: itemIdOf.get([l.categoryId, l.gender, l.ageGroup, l.size].join("|"))!,
        quantity: l.quantity,
        type: "ENTRADA_DOACAO" as const,
        eventId: event?.id,
        batchId: batch.id,
        userId,
      })),
    );

    await audit(
      {
        userId,
        action: "CREATE",
        entity: "donation_batch",
        entityId: batch.id,
        details: { area, lines: lines.length, total: lines.reduce((s, l) => s + l.quantity, 0), ...details },
      },
      tx,
    );
  });
}

export async function createCategory(
  area: StockArea,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireStockArea(area, { coordinator: true });
  const parsed = categorySchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  try {
    await db.transaction(async (tx) => {
      const [category] = await tx
        .insert(categories)
        .values({ area, ...parsed.data })
        .returning({ id: categories.id });
      await audit({ userId: user.id, action: "CREATE", entity: "category", entityId: category.id }, tx);
    });
  } catch (error) {
    if (isUniqueViolation(error, "categories_area_name_idx")) {
      return { errors: { name: ["Já existe uma categoria com este nome"] } };
    }
    throw error;
  }
  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
  return { ok: true, message: "Categoria criada." };
}

// Corrigir nome ou tipo de tamanho (ex.: criada sem tamanho por engano). As variantes já gravadas não mudam:
// mudar para "sem tamanho" não apaga os tamanhos das peças que já entraram.
export async function updateCategory(
  area: StockArea,
  categoryId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireStockArea(area, { coordinator: true });
  if (!isUuid(categoryId)) return { message: "Categoria não encontrada." };
  const parsed = categorySchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  try {
    const updated = await db.transaction(async (tx) => {
      const [before] = await tx
        .select({ name: categories.name, sizeType: categories.sizeType })
        .from(categories)
        .where(and(eq(categories.id, categoryId), eq(categories.area, area)));
      if (!before) return false;
      await tx.update(categories).set(parsed.data).where(eq(categories.id, categoryId));
      await audit(
        { userId: user.id, action: "UPDATE", entity: "category", entityId: categoryId, details: { before, after: parsed.data } },
        tx,
      );
      return true;
    });
    if (!updated) return { message: "Categoria não encontrada." };
  } catch (error) {
    if (isUniqueViolation(error, "categories_area_name_idx")) {
      return { errors: { name: ["Já existe outra categoria com este nome"] } };
    }
    throw error;
  }
  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
  return { ok: true, message: "Categoria atualizada." };
}

// Excluir só categoria criada por engano: sem nenhuma peça registrada (nem com saldo zero).
// Com histórico, o caminho é desativar — apagar levaria junto entradas, entregas e relatórios.
export async function deleteCategory(area: StockArea, categoryId: string): Promise<FormState> {
  const user = await requireStockArea(area, { coordinator: true });
  if (!isUuid(categoryId)) return { message: "Categoria não encontrada." };
  try {
    const result = await db.transaction(async (tx) => {
      const [category] = await tx
        .select({ name: categories.name })
        .from(categories)
        .where(and(eq(categories.id, categoryId), eq(categories.area, area)))
        .for("update");
      if (!category) return "not-found" as const;
      const [{ n }] = await tx.select({ n: count() }).from(items).where(eq(items.categoryId, categoryId));
      if (n > 0) return "has-items" as const;
      // Limite de entrega por categoria sem peça nenhuma não vale nada: sai junto.
      await tx.delete(distributionRules).where(eq(distributionRules.categoryId, categoryId));
      await tx.delete(categories).where(eq(categories.id, categoryId));
      await audit(
        { userId: user.id, action: "DELETE", entity: "category", entityId: categoryId, details: { name: category.name } },
        tx,
      );
      return "ok" as const;
    });
    if (result === "not-found") return { message: "Categoria não encontrada." };
    if (result === "has-items") {
      return { message: "Esta categoria já tem peças registradas. Use Desativar." };
    }
  } catch (error) {
    // Uma doação gravada no mesmo instante criou peça nesta categoria.
    if (isForeignKeyViolation(error)) return { message: "Esta categoria já tem peças registradas. Use Desativar." };
    throw error;
  }
  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
  return { ok: true, message: "Categoria excluída." };
}

// Estoque mínimo da categoria: abaixo dele, o estoque avisa que está acabando.
export async function setCategoryMinStock(
  area: StockArea,
  categoryId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireStockArea(area, { coordinator: true });
  const parsed = minStockSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  await db.transaction(async (tx) => {
    await tx
      .update(categories)
      .set({ minStock: parsed.data.minStock })
      .where(and(eq(categories.id, categoryId), eq(categories.area, area)));
    await audit(
      { userId: user.id, action: "UPDATE", entity: "category", entityId: categoryId, details: parsed.data },
      tx,
    );
  });
  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
  return { ok: true, message: "Salvo" };
}

// Desativar só esconde a categoria das novas doações; o saldo continua aparecendo.
export async function setCategoryActive(area: StockArea, categoryId: string, active: boolean) {
  const user = await requireStockArea(area, { coordinator: true });
  await db.transaction(async (tx) => {
    await tx
      .update(categories)
      .set({ active })
      .where(and(eq(categories.id, categoryId), eq(categories.area, area)));
    await audit(
      {
        userId: user.id,
        action: active ? "ACTIVATE" : "DEACTIVATE",
        entity: "category",
        entityId: categoryId,
      },
      tx,
    );
  });
  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
}

// Saída avulsa. "Doado" qualquer voluntário da área lança; descarte e correção
// de contagem só o coordenador, sempre com motivo.
export async function adjustStock(
  area: StockArea,
  itemId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireStockArea(area);
  const parsed = adjustmentSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (input.type !== "SAIDA_DOACAO" && !isCoordinator(user, area)) {
    return { message: "Só um coordenador pode lançar descarte ou ajuste." };
  }

  const [item] = await db
    .select({ id: items.id })
    .from(items)
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(and(eq(items.id, itemId), eq(categories.area, area)));
  if (!item) return { message: "Item não encontrado." };

  const event = await getActiveEvent();
  const result = await db.transaction(async (tx): Promise<FormState> => {
    const balance = (await lockBalances(tx, [itemId])).get(itemId) ?? 0;
    let quantity: number;
    if (input.type !== "AJUSTE_CONTAGEM") {
      if (input.quantity > balance) {
        return { errors: { quantity: [`O saldo é ${balance}`] } };
      }
      quantity = -input.quantity;
    } else {
      quantity = input.counted - balance;
      if (quantity === 0) return { ok: true, message: "A contagem bate com o saldo. Nada a ajustar." };
    }

    const [movement] = await tx
      .insert(stockMovements)
      .values({
        itemId,
        quantity,
        type: input.type,
        eventId: event?.id,
        recipient: input.type === "SAIDA_DOACAO" ? input.recipient : null,
        notes: input.notes,
        userId: user.id,
      })
      .returning({ id: stockMovements.id });
    await audit(
      {
        userId: user.id,
        action: input.type,
        entity: "stock_movement",
        entityId: movement.id,
        details: { itemId, quantity, balanceBefore: balance },
      },
      tx,
    );
    return { ok: true, message: `Lançado: ${quantity > 0 ? "+" : ""}${quantity}. Novo saldo: ${balance + quantity}.` };
  });

  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
  return result;
}

export type DeliveryState =
  | (NonNullable<FormState> & {
      // Limites estourados (ou cesta sem inscrição ativa): o coordenador pode liberar com justificativa.
      exceeded?: string[];
    })
  | undefined;

// Entrega: roupas e brinquedos vão para uma pessoa; a cesta vai para a família, uma por mês,
// e só para quem tem inscrição ATIVA no programa (o coordenador pode liberar).
export async function deliver(
  area: StockArea,
  familyId: string,
  _state: DeliveryState,
  formData: FormData,
): Promise<DeliveryState> {
  const user = await requireStockArea(area);
  const data = formToObject(formData);
  const parsed = deliverySchema.safeParse({ ...data, lines: data.lines ?? [] });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." };
  }
  const input = parsed.data;
  const perPerson = area !== "CESTAS";

  const family = await db.query.families.findFirst({
    where: eq(families.id, familyId),
    columns: { id: true, anonymizedAt: true },
  });
  if (!family) return { message: "Família não encontrada." };
  if (family.anonymizedAt) return { message: ANONYMIZED_MESSAGE };

  // A pessoa é opcional: sem ela, a entrega fica para a família.
  if (perPerson && input.personId) {
    const person = await db.query.people.findFirst({
      where: and(eq(people.id, input.personId), eq(people.familyId, familyId)),
      columns: { id: true },
    });
    if (!person) return { errors: { personId: ["Pessoa não é desta família"] } };
  }

  if (input.override && !isCoordinator(user, area)) {
    return { message: "Só um coordenador pode liberar acima do limite." };
  }
  if (input.override && !input.overrideReason) {
    return { errors: { overrideReason: ["Explique por que liberou"] } };
  }

  // Mesma variante em duas linhas vira uma só.
  const wanted = new Map<string, number>();
  for (const l of input.lines) wanted.set(l.itemId, (wanted.get(l.itemId) ?? 0) + l.quantity);
  const itemIds = [...wanted.keys()];

  const found = await db
    .select({
      id: items.id,
      categoryId: items.categoryId,
      categoryName: categories.name,
      gender: items.gender,
      ageGroup: items.ageGroup,
      size: items.size,
    })
    .from(items)
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(and(inArray(items.id, itemIds), eq(categories.area, area)));
  if (found.length !== itemIds.length) return { message: "Item inválido para esta área." };
  const label = (id: string) => {
    const it = found.find((f) => f.id === id)!;
    return `${it.categoryName} (${describeVariant(it)})`;
  };

  const event = await getActiveEvent();
  const referenceMonth = perPerson ? null : `${todayIso().slice(0, 7)}-01`;

  try {
    const result = await db.transaction(async (tx): Promise<DeliveryState> => {
      // Trava quem recebe: duas entregas simultâneas não passam do limite juntas.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.personId ?? familyId}))`);
      const balances = await lockBalances(tx, itemIds);

      const short = itemIds.filter((id) => (balances.get(id) ?? 0) < wanted.get(id)!);
      if (short.length > 0) {
        return {
          message: `Saldo insuficiente: ${short.map((id) => `${label(id)} — tem ${balances.get(id)}`).join("; ")}.`,
        };
      }

      if (!perPerson && !input.override) {
        const [enrollment] = await tx
          .select({ status: basketEnrollments.status })
          .from(basketEnrollments)
          .where(and(eq(basketEnrollments.familyId, familyId), ne(basketEnrollments.status, "ENCERRADA")));
        if (enrollment?.status !== "ATIVA") {
          return {
            exceeded: [basketBlockReason(enrollment?.status)],
            message: isCoordinator(user, area)
              ? "Família sem inscrição ativa. Marque a liberação e explique o motivo."
              : "Família sem inscrição ativa. Chame um coordenador para liberar.",
          };
        }
      }

      if (perPerson && event && !input.override) {
        const exceeded = await checkLimits(tx, area, familyId, input.personId, event.id, found, wanted);
        if (exceeded.length > 0) {
          return {
            exceeded,
            message: isCoordinator(user, area)
              ? "Passa do limite do evento. Marque a liberação e explique o motivo."
              : "Passa do limite do evento. Chame um coordenador para liberar.",
          };
        }
      }

      const [distribution] = await tx
        .insert(distributions)
        .values({
          area,
          eventId: event?.id,
          familyId,
          personId: perPerson ? input.personId : null,
          referenceMonth,
          userId: user.id,
          overrideBy: input.override ? user.id : null,
          overrideReason: input.override ? input.overrideReason : null,
          notes: input.notes,
        })
        .returning({ id: distributions.id });
      await markPresent(tx, { familyId, eventId: event?.id, userId: user.id, via: "ENTREGA" });

      await tx
        .insert(distributionLines)
        .values(itemIds.map((itemId) => ({ distributionId: distribution.id, itemId, quantity: wanted.get(itemId)! })));
      await tx.insert(stockMovements).values(
        itemIds.map((itemId) => ({
          itemId,
          quantity: -wanted.get(itemId)!,
          type: "SAIDA_ENTREGA" as const,
          eventId: event?.id,
          distributionId: distribution.id,
          userId: user.id,
        })),
      );
      await audit(
        {
          userId: user.id,
          action: "CREATE",
          entity: "distribution",
          entityId: distribution.id,
          details: { area, familyId, personId: input.personId, override: input.override },
        },
        tx,
      );
      return undefined;
    });
    if (result) return result;
  } catch (error) {
    if (isUniqueViolation(error, "distributions_basket_month_idx")) {
      return { message: "Esta família já recebeu a cesta deste mês." };
    }
    throw error;
  }

  const slug = stockAreaSlug(area);
  revalidatePath(`/estoque/${slug}`, "layout");
  redirect(`/estoque/${slug}/entrega?familia=${familyId}&ok=1`);
}

async function checkLimits(
  tx: Tx,
  area: StockArea,
  familyId: string,
  personId: string | null,
  eventId: string,
  found: { id: string; categoryId: string }[],
  wanted: Map<string, number>,
): Promise<string[]> {
  const rules = await listRules(eventId, area);
  if (rules.length === 0) return [];
  const all = await getReceivedInEvent(familyId, eventId, area, tx);

  // Com pessoa, o limite é dela. Sem pessoa, vale para a família toda:
  // limite por pessoa × pessoas da casa, contando tudo o que a família já levou.
  let received = all.filter((r) => r.personId === personId);
  let factor = 1;
  if (!personId) {
    received = all;
    const [row] = await tx.select({ n: count() }).from(people).where(eq(people.familyId, familyId));
    factor = Math.max(1, row.n);
  }

  const already = (categoryId: string | null) =>
    received.filter((r) => !categoryId || r.categoryId === categoryId).reduce((s, r) => s + r.quantity, 0);
  const adding = (categoryId: string | null) =>
    found.filter((f) => !categoryId || f.categoryId === categoryId).reduce((s, f) => s + wanted.get(f.id)!, 0);

  return rules.flatMap((rule) => {
    const add = adding(rule.categoryId);
    if (add === 0) return [];
    const max = rule.maxPerPerson * factor;
    if (already(rule.categoryId) + add <= max) return [];
    const name = rule.categoryName ?? "Total da área";
    const who = personId ? "" : ` (família, ${factor} pessoas)`;
    return [`${name}${who}: limite ${max}, já levou ${already(rule.categoryId)}, agora ${add}`];
  });
}

// Limites por pessoa no evento ativo (roupas e kids).
export async function createRule(area: StockArea, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireStockArea(area, { coordinator: true });
  const parsed = ruleSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const event = await getActiveEvent();
  if (!event) return { message: "Ative um evento antes de criar limites." };

  if (parsed.data.categoryId) {
    const category = await db.query.categories.findFirst({
      where: and(eq(categories.id, parsed.data.categoryId), eq(categories.area, area)),
      columns: { id: true },
    });
    if (!category) return { errors: { categoryId: ["Categoria inválida"] } };
  }

  try {
    await db.transaction(async (tx) => {
      const [rule] = await tx
        .insert(distributionRules)
        .values({ eventId: event.id, area, ...parsed.data })
        .returning({ id: distributionRules.id });
      await audit({ userId: user.id, action: "CREATE", entity: "distribution_rule", entityId: rule.id }, tx);
    });
  } catch (error) {
    if (isUniqueViolation(error, "distribution_rules_unique")) {
      return { errors: { categoryId: ["Já existe limite para esta categoria"] } };
    }
    throw error;
  }
  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
  return { ok: true, message: "Limite criado." };
}

export async function deleteRule(area: StockArea, ruleId: string) {
  const user = await requireStockArea(area, { coordinator: true });
  await db.transaction(async (tx) => {
    await tx
      .delete(distributionRules)
      .where(and(eq(distributionRules.id, ruleId), eq(distributionRules.area, area)));
    await audit({ userId: user.id, action: "DELETE", entity: "distribution_rule", entityId: ruleId }, tx);
  });
  revalidatePath(`/estoque/${stockAreaSlug(area)}`, "layout");
}

// Informa depois para quem foi uma doação avulsa. Com família, vira uma entrega
// (aparece no histórico dela); sem ficha, guarda só o nome.
export async function assignRecipient(
  area: StockArea,
  movementId: string,
  familyId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireStockArea(area);
  const parsed = recipientSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const input = parsed.data;

  if (input.mode === "FAMILIA") {
    if (!familyId) return { message: "Escolha a família." };
    if (await isAnonymized(familyId)) return { message: ANONYMIZED_MESSAGE };
    if (input.personId) {
      const person = await db.query.people.findFirst({
        where: and(eq(people.id, input.personId), eq(people.familyId, familyId)),
        columns: { id: true },
      });
      if (!person) return { errors: { personId: ["Pessoa não é desta família"] } };
    }
  }

  try {
    const result = await db.transaction(async (tx): Promise<FormState> => {
      const [movement] = await tx
        .select({
          id: stockMovements.id,
          itemId: stockMovements.itemId,
          quantity: stockMovements.quantity,
          eventId: stockMovements.eventId,
          createdAt: stockMovements.createdAt,
          type: stockMovements.type,
          recipient: stockMovements.recipient,
          distributionId: stockMovements.distributionId,
        })
        .from(stockMovements)
        .innerJoin(items, eq(items.id, stockMovements.itemId))
        .innerJoin(categories, eq(categories.id, items.categoryId))
        .where(and(eq(stockMovements.id, movementId), eq(categories.area, area)))
        .for("update", { of: stockMovements });
      if (!movement || movement.type !== "SAIDA_DOACAO") return { message: "Doação não encontrada." };
      if (movement.recipient || movement.distributionId) {
        return { message: "Esta doação já tem destinatário." };
      }

      if (input.mode === "NOME") {
        await tx.update(stockMovements).set({ recipient: input.recipient }).where(eq(stockMovements.id, movementId));
      } else {
        const month = movement.createdAt.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
        const [distribution] = await tx
          .insert(distributions)
          .values({
            area,
            eventId: movement.eventId,
            familyId: familyId!,
            personId: area === "CESTAS" ? null : input.personId,
            referenceMonth: area === "CESTAS" ? `${month}-01` : null,
            userId: user.id,
            notes: "Doação avulsa",
          })
          .returning({ id: distributions.id });
        await tx
          .insert(distributionLines)
          .values({ distributionId: distribution.id, itemId: movement.itemId, quantity: -movement.quantity });
        await tx
          .update(stockMovements)
          .set({ distributionId: distribution.id })
          .where(eq(stockMovements.id, movementId));
      }
      await audit(
        {
          userId: user.id,
          action: "ASSIGN_RECIPIENT",
          entity: "stock_movement",
          entityId: movementId,
          details: input.mode === "NOME" ? { recipient: input.recipient } : { familyId, personId: input.personId },
        },
        tx,
      );
      return undefined;
    });
    if (result) return result;
  } catch (error) {
    if (isUniqueViolation(error, "distributions_basket_month_idx")) {
      return { message: "Esta família já recebeu a cesta daquele mês." };
    }
    throw error;
  }

  const slug = stockAreaSlug(area);
  revalidatePath(`/estoque/${slug}`, "layout");
  redirect(`/estoque/${slug}/doados?ok=1`);
}

export type ImportState =
  | (NonNullable<FormState> & {
      preview?: { fileName: string; receivedAt: string; lines: ImportLine[]; errors: ImportError[] };
    })
  | undefined;

// Passo 1: lê a planilha e devolve a prévia. Nada é gravado aqui.
export async function previewImport(
  area: StockArea,
  _state: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const user = await requireStockArea(area, { coordinator: true });
  // Ler planilha custa CPU e memória: limita por usuário.
  const rate = await hit(`import:${user.id}`, LIMITS.import);
  if (!rate.ok) return { message: waitMessage(rate.retryAfter) };
  const file = formData.get("file");
  const receivedAt = String(formData.get("receivedAt") ?? "");
  if (!(file instanceof File) || file.size === 0) return { errors: { file: ["Escolha a planilha"] } };
  if (file.size > IMPORT_MAX_BYTES) return { errors: { file: ["Arquivo maior que 2 MB"] } };
  if (!/\.(xlsx|csv)$/i.test(file.name)) return { errors: { file: ["Use um arquivo .xlsx ou .csv"] } };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedAt) || receivedAt > todayIso()) {
    return { errors: { receivedAt: ["Data inválida"] } };
  }

  let sheets;
  try {
    sheets = await readSpreadsheet(file);
  } catch {
    return { errors: { file: ["Não consegui ler o arquivo. Salve de novo como .xlsx ou .csv."] } };
  }
  const { lines, errors } = parseStockSheets(sheets, await listCategories(area));
  return { preview: { fileName: file.name, receivedAt, lines, errors } };
}

// Passo 2: grava o que foi conferido na prévia, validando tudo de novo.
export async function confirmImport(
  area: StockArea,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireStockArea(area, { coordinator: true });
  let lines: unknown;
  try {
    lines = JSON.parse(String(formData.get("lines") ?? "[]"));
  } catch {
    return { message: "Prévia inválida. Envie a planilha de novo." };
  }
  const parsed = stockImportSchema.safeParse({
    receivedAt: formData.get("receivedAt"),
    fileName: formData.get("fileName"),
    donor: null,
    notes: null,
    lines,
  });
  if (!parsed.success) return { message: "Prévia inválida. Envie a planilha de novo." };
  const input = parsed.data;

  const checked = await checkDonationLines(area, input.lines);
  if ("errors" in checked) {
    return { message: "As categorias mudaram desde a prévia. Envie a planilha de novo." };
  }
  await saveDonation(
    area,
    user.id,
    { receivedAt: input.receivedAt, donor: `Planilha: ${input.fileName}`, notes: null, lines: checked.lines },
    { import: input.fileName },
  );

  const slug = stockAreaSlug(area);
  revalidatePath(`/estoque/${slug}`);
  redirect(`/estoque/${slug}?importado=${checked.lines.reduce((s, l) => s + l.quantity, 0)}`);
}
