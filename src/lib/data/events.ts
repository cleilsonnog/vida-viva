import "server-only";
import { cache } from "react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { events } from "@/db/schema";

// cache(): várias partes da mesma página pedem o evento ativo (layout, painel, cards); vai ao banco uma vez
// por requisição. Fora da renderização (actions) não guarda nada.
export const getActiveEvent = cache(async () => {
  return (
    (await db.query.events.findFirst({
      where: eq(events.active, true),
      orderBy: desc(events.date),
    })) ?? null
  );
});

// Eventos marcados para uma data (o aviso de "evento de hoje não está ativo").
export async function listEventsOn(date: string) {
  return db.query.events.findMany({ where: eq(events.date, date), columns: { id: true, name: true } });
}

export async function listEvents() {
  return db.query.events.findMany({ orderBy: desc(events.date) });
}

export async function getEvent(id: string) {
  return (await db.query.events.findFirst({ where: eq(events.id, id) })) ?? null;
}
