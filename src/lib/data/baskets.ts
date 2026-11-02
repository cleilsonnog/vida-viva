import "server-only";
import { and, asc, count, desc, eq, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { basketEnrollments, distributions, families, people, users } from "@/db/schema";
import type { EnrollmentStatus } from "../constants";
import { todayIso } from "../text";

const approver = alias(users, "approver");

// A inscrição em aberto (não encerrada) da família, se houver. O banco garante no máximo uma.
export async function getOpenEnrollment(familyId: string) {
  const [row] = await db
    .select({ id: basketEnrollments.id, status: basketEnrollments.status })
    .from(basketEnrollments)
    .where(and(eq(basketEnrollments.familyId, familyId), ne(basketEnrollments.status, "ENCERRADA")));
  return row ?? null;
}

// Histórico de inscrições da família, a mais recente primeiro.
export async function listFamilyEnrollments(familyId: string) {
  return db
    .select({
      id: basketEnrollments.id,
      status: basketEnrollments.status,
      startDate: basketEnrollments.startDate,
      endDate: basketEnrollments.endDate,
      reason: basketEnrollments.reason,
      approvedBy: approver.name,
      createdAt: basketEnrollments.createdAt,
    })
    .from(basketEnrollments)
    .leftJoin(approver, eq(approver.id, basketEnrollments.approvedBy))
    .where(eq(basketEnrollments.familyId, familyId))
    .orderBy(desc(basketEnrollments.createdAt));
}

// Lista do programa por status, com a informação de se a cesta do mês já saiu.
export async function listEnrollments(status: EnrollmentStatus) {
  const thisMonth = `${todayIso().slice(0, 7)}-01`;
  return db
    .select({
      id: basketEnrollments.id,
      familyId: families.id,
      code: families.code,
      neighborhood: families.neighborhood,
      responsibleName: sql<string | null>`(
        select ${people.fullName} from ${people}
        where ${people.familyId} = ${families.id} and ${people.isResponsible} limit 1
      )`,
      members: sql<number>`(select count(*)::int from ${people} where ${people.familyId} = ${families.id})`,
      status: basketEnrollments.status,
      startDate: basketEnrollments.startDate,
      endDate: basketEnrollments.endDate,
      reason: basketEnrollments.reason,
      createdAt: basketEnrollments.createdAt,
      basketThisMonth: sql<boolean>`exists (
        select 1 from ${distributions}
        where ${distributions.familyId} = ${families.id}
          and ${distributions.area} = 'CESTAS'
          and ${distributions.referenceMonth} = ${thisMonth}
      )`,
    })
    .from(basketEnrollments)
    .innerJoin(families, eq(families.id, basketEnrollments.familyId))
    .where(eq(basketEnrollments.status, status))
    .orderBy(status === "EM_AVALIACAO" ? asc(basketEnrollments.createdAt) : desc(basketEnrollments.updatedAt))
    .limit(300);
}

export async function countEnrollmentsByStatus() {
  const rows = await db
    .select({ status: basketEnrollments.status, n: count() })
    .from(basketEnrollments)
    .groupBy(basketEnrollments.status);
  return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<EnrollmentStatus, number>>;
}
