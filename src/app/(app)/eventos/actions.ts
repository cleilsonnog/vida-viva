"use server";

import { eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { events } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { formToObject } from "@/lib/forms";
import { eventHoursSchema, eventSchema, fieldErrors, type FormState } from "@/lib/validations";

export async function createEvent(_state: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = eventSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  await db.transaction(async (tx) => {
    const [event] = await tx.insert(events).values(parsed.data).returning({ id: events.id });
    await audit({ userId: admin.id, action: "CREATE", entity: "event", entityId: event.id }, tx);
  });
  revalidatePath("/eventos");
  return { ok: true, message: "Evento criado." };
}

// Só um evento fica ativo: é nele que caem cadastros e entregas do dia.
// Data e horário da ação: a escala usa o horário para mostrar horários sem ninguém no começo e no fim do dia.
export async function setEventHours(eventId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = eventHoursSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  await db.transaction(async (tx) => {
    await tx.update(events).set(parsed.data).where(eq(events.id, eventId));
    await audit({ userId: admin.id, action: "UPDATE", entity: "event", entityId: eventId, details: parsed.data }, tx);
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Salvo." };
}

export async function activateEvent(eventId: string) {
  const admin = await requireAdmin();
  await db.transaction(async (tx) => {
    await tx.update(events).set({ active: false }).where(ne(events.id, eventId));
    await tx.update(events).set({ active: true }).where(eq(events.id, eventId));
    await audit({ userId: admin.id, action: "ACTIVATE", entity: "event", entityId: eventId }, tx);
  });
  revalidatePath("/", "layout");
}

export async function deactivateEvent(eventId: string) {
  const admin = await requireAdmin();
  await db.transaction(async (tx) => {
    await tx.update(events).set({ active: false }).where(eq(events.id, eventId));
    await audit({ userId: admin.id, action: "DEACTIVATE", entity: "event", entityId: eventId }, tx);
  });
  revalidatePath("/", "layout");
}
