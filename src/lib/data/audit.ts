import "server-only";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { auditLogs, families, users } from "@/db/schema";

export const AUDIT_PAGE_SIZE = 50;

export type AuditFilters = { userId?: string; entity?: string; action?: string; from?: string; to?: string; page: number };

const target = alias(users, "target_user");
const local = sql`(${auditLogs.createdAt} at time zone 'America/Sao_Paulo')::date`;

// Família ligada ao registro: a própria, a da pessoa, ou a que veio nos detalhes (entrega, atendimento).
const familyIdExpr = sql<string | null>`coalesce(
  case when ${auditLogs.entity} = 'family' then ${auditLogs.entityId} end,
  case when ${auditLogs.entity} = 'person' then (select p.family_id::text from people p where p.id::text = ${auditLogs.entityId}) end,
  ${auditLogs.details} ->> 'familyId'
)`;

export async function listAuditLogs(f: AuditFilters) {
  const conditions: SQL[] = [];
  if (f.userId) conditions.push(eq(auditLogs.userId, f.userId));
  if (f.entity) conditions.push(eq(auditLogs.entity, f.entity));
  if (f.action) conditions.push(eq(auditLogs.action, f.action));
  if (f.from) conditions.push(sql`${local} >= ${f.from}`);
  if (f.to) conditions.push(sql`${local} <= ${f.to}`);
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: auditLogs.id,
        createdAt: auditLogs.createdAt,
        action: auditLogs.action,
        entity: auditLogs.entity,
        entityId: auditLogs.entityId,
        details: auditLogs.details,
        userId: auditLogs.userId,
        userName: users.name,
        targetUserName: target.name,
        familyId: familyIdExpr,
        familyCode: sql<number | null>`(select ${families.code} from ${families} where ${families.id}::text = ${familyIdExpr})`,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .leftJoin(target, and(eq(auditLogs.entity, "user"), sql`${target.id}::text = ${auditLogs.entityId}`))
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .limit(AUDIT_PAGE_SIZE)
      .offset((f.page - 1) * AUDIT_PAGE_SIZE),
    db.select({ total: sql<number>`count(*)::int` }).from(auditLogs).where(where),
  ]);
  return { rows, total };
}

// Quem aparece na auditoria, para o filtro "Quem".
export async function listAuditUsers() {
  return db
    .selectDistinct({ id: users.id, name: users.name })
    .from(auditLogs)
    .innerJoin(users, eq(users.id, auditLogs.userId))
    .orderBy(asc(users.name));
}
