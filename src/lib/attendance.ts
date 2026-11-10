import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { attendances, people } from "@/db/schema";

export type AttendanceVia = "RECEPCAO" | "CADASTRO" | "ENTREGA" | "ATENDIMENTO";

// Marca a família como presente no evento, se ainda não estiver (cadastro, entrega, atendimento).
// Família de uma pessoa só já entra com 1 pessoa; nas outras, a recepção informa quantas vieram.
export async function markPresent(
  tx: Tx,
  { familyId, eventId, userId, via }: { familyId: string; eventId: string | null | undefined; userId: string; via: AttendanceVia },
) {
  if (!eventId) return;
  await tx
    .insert(attendances)
    .values({
      familyId,
      eventId,
      userId,
      via,
      peopleCount: sql`case when (select count(*) from ${people} where ${people.familyId} = ${familyId}) = 1 then 1 end`,
    })
    .onConflictDoNothing();
}
