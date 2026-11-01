import "server-only";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Registro de auditoria (LGPD). Aceita transação para gravar junto da mudança.
export async function audit(
  entry: { userId: string; action: string; entity: string; entityId?: string; details?: unknown },
  tx: Tx | typeof db = db,
) {
  await tx.insert(auditLogs).values({
    userId: entry.userId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    details: entry.details ?? null,
  });
}
