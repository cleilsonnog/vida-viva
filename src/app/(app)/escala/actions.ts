"use server";

import { and, count, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users, volunteerAssignments, volunteerSlots } from "@/db/schema";
import { audit } from "@/lib/audit";
import { isCoordinator, requireArea, requireUser } from "@/lib/auth";
import type { Area } from "@/lib/constants";
import { formToObject, isForeignKeyViolation, isUniqueViolation } from "@/lib/forms";
import { overlaps } from "@/lib/data/schedule";
import { formatTimeRange } from "@/lib/text";
import {
  assignmentSchema,
  fieldErrors,
  slotNeededSchema,
  slotSchema,
  type FormState,
} from "@/lib/validations";

const refresh = () => revalidatePath("/escala", "layout");

// Posto com o horário da pessoa, para a auditoria: "Bebê (13:00–14:30)".
function shiftLabel(slot: string, s: { startTime: string | null; endTime: string | null }) {
  return `${slot} (${formatTimeRange(s.startTime, s.endTime)})`;
}

// O posto diz a área; só o coordenador dela (ou o admin) mexe.
async function requireSlotCoordinator(slotId: string) {
  const user = await requireUser();
  const slot = await db.query.volunteerSlots.findFirst({
    where: eq(volunteerSlots.id, slotId),
    columns: { id: true, area: true, eventId: true, name: true },
  });
  if (!slot) return null;
  if (!isCoordinator(user, slot.area)) redirect("/sem-acesso");
  return { user, slot };
}

export async function createSlot(eventId: string, area: Area, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireArea(area, { coordinator: true });
  const parsed = slotSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  try {
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(volunteerSlots)
        .values({ eventId, area, ...parsed.data })
        .returning({ id: volunteerSlots.id });
      await audit(
        { userId: user.id, action: "CREATE", entity: "volunteer_slot", entityId: created.id, details: { area, ...parsed.data } },
        tx,
      );
    });
  } catch (error) {
    if (isUniqueViolation(error, "volunteer_slots_event_area_name_idx")) {
      return { errors: { name: ["Já existe um posto com esse nome neste setor"] } };
    }
    if (isForeignKeyViolation(error)) return { message: "Evento não encontrado." };
    throw error;
  }
  refresh();
  return { ok: true, message: "Posto criado." };
}

export async function setSlotNeeded(slotId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireSlotCoordinator(slotId);
  if (!ctx) return { message: "Posto não encontrado." };
  const parsed = slotNeededSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  await db.transaction(async (tx) => {
    await tx.update(volunteerSlots).set({ needed: parsed.data.needed }).where(eq(volunteerSlots.id, slotId));
    await audit(
      {
        userId: ctx.user.id,
        action: "UPDATE",
        entity: "volunteer_slot",
        entityId: slotId,
        details: { area: ctx.slot.area, name: ctx.slot.name, needed: parsed.data.needed },
      },
      tx,
    );
  });
  refresh();
  return { ok: true, message: "Salvo." };
}

export async function deleteSlot(slotId: string): Promise<FormState> {
  const ctx = await requireSlotCoordinator(slotId);
  if (!ctx) return { message: "Posto não encontrado." };
  await db.transaction(async (tx) => {
    await tx.delete(volunteerSlots).where(eq(volunteerSlots.id, slotId));
    await audit(
      {
        userId: ctx.user.id,
        action: "DELETE",
        entity: "volunteer_slot",
        entityId: slotId,
        details: { area: ctx.slot.area, name: ctx.slot.name },
      },
      tx,
    );
  });
  refresh();
  return { ok: true };
}

export async function assignVolunteer(slotId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireSlotCoordinator(slotId);
  if (!ctx) return { message: "Posto não encontrado." };
  const parsed = assignmentSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const input = parsed.data;

  if (input.userId) {
    const target = await db.query.users.findFirst({
      where: and(eq(users.id, input.userId), eq(users.active, true)),
      columns: { id: true },
    });
    if (!target) return { errors: { userId: ["Voluntário não encontrado"] } };
  }

  const result = await db.transaction(async (tx): Promise<FormState> => {
    // A mesma pessoa pode voltar ao posto em outro horário, mas não em dois horários que se cruzam.
    // A trava evita que dois coordenadores escalem a mesma pessoa ao mesmo tempo.
    if (input.userId) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${slotId}:${input.userId}`}))`);
      const mine = await tx
        .select({ startTime: volunteerAssignments.startTime, endTime: volunteerAssignments.endTime })
        .from(volunteerAssignments)
        .where(and(eq(volunteerAssignments.slotId, slotId), eq(volunteerAssignments.userId, input.userId)));
      const clash = mine.find((m) => overlaps(m, input));
      if (clash) {
        return { errors: { startTime: [`Já está neste posto em ${formatTimeRange(clash.startTime, clash.endTime)}`] } };
      }
    }
    const [created] = await tx
      .insert(volunteerAssignments)
      .values({
        slotId,
        userId: input.userId,
        // Com login, o nome e o telefone vêm da conta.
        name: input.userId ? null : input.name,
        phone: input.userId ? null : input.phone,
        startTime: input.startTime,
        endTime: input.endTime,
        createdBy: ctx.user.id,
      })
      .returning({ id: volunteerAssignments.id });
    // Nome e telefone de quem não tem conta ficam fora da auditoria.
    await audit(
      {
        userId: ctx.user.id,
        action: "CREATE",
        entity: "volunteer_assignment",
        entityId: created.id,
        details: { area: ctx.slot.area, slot: shiftLabel(ctx.slot.name, input), userId: input.userId },
      },
      tx,
    );
    return undefined;
  });
  if (result) return result;
  refresh();
  return { ok: true, message: "Escalado." };
}

export async function removeAssignment(assignmentId: string): Promise<FormState> {
  const user = await requireUser();
  const [row] = await db
    .select({
      id: volunteerAssignments.id,
      area: volunteerSlots.area,
      name: volunteerSlots.name,
      startTime: volunteerAssignments.startTime,
      endTime: volunteerAssignments.endTime,
    })
    .from(volunteerAssignments)
    .innerJoin(volunteerSlots, eq(volunteerSlots.id, volunteerAssignments.slotId))
    .where(eq(volunteerAssignments.id, assignmentId));
  if (!row) return { message: "Já foi removido." };
  if (!isCoordinator(user, row.area)) redirect("/sem-acesso");

  await db.transaction(async (tx) => {
    await tx.delete(volunteerAssignments).where(eq(volunteerAssignments.id, assignmentId));
    await audit(
      {
        userId: user.id,
        action: "DELETE",
        entity: "volunteer_assignment",
        entityId: assignmentId,
        details: { area: row.area, slot: shiftLabel(row.name, row) },
      },
      tx,
    );
  });
  refresh();
  return { ok: true };
}

// Começa a escala do evento a partir de outro: copia postos e quantidades, sem as pessoas.
export async function copySlots(eventId: string, area: Area, fromEventId: string) {
  const user = await requireArea(area, { coordinator: true });
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ n: count() })
      .from(volunteerSlots)
      .where(and(eq(volunteerSlots.eventId, eventId), eq(volunteerSlots.area, area)));
    if (existing.n > 0) return;
    const source = await tx
      .select({ name: volunteerSlots.name, needed: volunteerSlots.needed })
      .from(volunteerSlots)
      .where(and(eq(volunteerSlots.eventId, fromEventId), eq(volunteerSlots.area, area)));
    if (source.length === 0) return;
    await tx.insert(volunteerSlots).values(source.map((s) => ({ ...s, eventId, area })));
    await audit(
      {
        userId: user.id,
        action: "COPY",
        entity: "volunteer_slot",
        details: { area, eventId, fromEventId, total: source.length },
      },
      tx,
    );
  });
  refresh();
}
