import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { events } from "@/db/schema";

export async function getActiveEvent() {
  return (
    (await db.query.events.findFirst({
      where: eq(events.active, true),
      orderBy: desc(events.date),
    })) ?? null
  );
}

export async function listEvents() {
  return db.query.events.findMany({ orderBy: desc(events.date) });
}

export async function getEvent(id: string) {
  return (await db.query.events.findFirst({ where: eq(events.id, id) })) ?? null;
}
