"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users, volunteerAssignments, volunteerSlots } from "@/db/schema";
import { audit } from "@/lib/audit";
import { isCoordinator, requireArea, requireUser } from "@/lib/auth";
import type { Area } from "@/lib/constants";
import { formToObject, isForeignKeyViolation, isUniqueViolation } from "@/lib/forms";
import { formatTimeRange } from "@/lib/text";
import {
  assignmentSchema,
  fieldErrors,
  slotNeededSchema,
  slotSchema,
  type FormState,
} from "@/lib/validations";

const refresh = () => revalidatePath("/escala", "layout");

function slotLabel(s: { name: string; startTime: string | null; endTime: string | null }) {
  return s.startTime ? `${s.name} (${formatTimeRange(s.startTime, s.endTime)})` : s.name;
}

// O posto diz a área; só o coordenador dela (ou o admin) mexe.
async function requireSlotCoordinator(slotId: string) {
  const user = await requireUser();
  const slot = await db.query.volunteerSlots.findFirst({
    where: eq(volunteerSlots.id, slotId),
    columns: { id: true, area: true, eventId: true, name: true, startTime: true, endTime: true },
  });
  if (!slot) return null;
  if (!isCoordinator(user, slot.area)) redirect("/sem-acesso");
  // Nome com o turno, para a auditoria: "Bebê (13:00–14:30)".
  return { user, slot: { ...slot, label: slotLabel(slot) } };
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
    if (isUniqueViolation(error, "volunteer_slots_event_area_name_start_key")) {
      return { errors: { name: ["Já existe este posto neste horário"] } };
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
        details: { area: ctx.slot.area, name: ctx.slot.label, needed: parsed.data.needed },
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
        details: { area: ctx.slot.area, name: ctx.slot.label },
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

  try {
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(volunteerAssignments)
        .values({
          slotId,
          userId: input.userId,
          // Com login, o nome e o telefone vêm da conta.
          name: input.userId ? null : input.name,
          phone: input.userId ? null : input.phone,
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
          details: { area: ctx.slot.area, slot: ctx.slot.label, userId: input.userId },
        },
        tx,
      );
    });
  } catch (error) {
    if (isUniqueViolation(error, "volunteer_assignments_slot_user_idx")) {
      return { errors: { userId: ["Já está escalado neste posto"] } };
    }
    throw error;
  }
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
      startTime: volunteerSlots.startTime,
      endTime: volunteerSlots.endTime,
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
        details: { area: row.area, slot: slotLabel(row) },
      },
      tx,
    );
  });
  refresh();
  return { ok: true };
}

// Começa a escala do evento a partir de outro: copia postos, horários e quantidades, sem as pessoas.
export async function copySlots(eventId: string, area: Area, fromEventId: string) {
  const user = await requireArea(area, { coordinator: true });
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ n: count() })
      .from(volunteerSlots)
      .where(and(eq(volunteerSlots.eventId, eventId), eq(volunteerSlots.area, area)));
    if (existing.n > 0) return;
    const source = await tx
      .select({
        name: volunteerSlots.name,
        startTime: volunteerSlots.startTime,
        endTime: volunteerSlots.endTime,
        needed: volunteerSlots.needed,
      })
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
