import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { families, people, services, serviceTypes, users } from "@/db/schema";
import type { Area, ServiceArea } from "../constants";
import { todayIso } from "../text";

export async function listServiceTypes(area: ServiceArea, opts: { includeInactive?: boolean } = {}) {
  return db
    .select({ id: serviceTypes.id, name: serviceTypes.name, active: serviceTypes.active })
    .from(serviceTypes)
    .where(and(eq(serviceTypes.area, area), opts.includeInactive ? undefined : eq(serviceTypes.active, true)))
    .orderBy(asc(serviceTypes.name));
}

// Últimos atendimentos da área. A página já exige ser da área, então inclui a observação.
export async function listRecentServices(area: ServiceArea, limit = 40) {
  return db
    .select({
      id: services.id,
      createdAt: services.createdAt,
      familyId: services.familyId,
      familyCode: families.code,
      personName: people.fullName,
      typeName: serviceTypes.name,
      userName: users.name,
      notes: services.notes,
    })
    .from(services)
    .innerJoin(serviceTypes, eq(serviceTypes.id, services.serviceTypeId))
    .innerJoin(families, eq(families.id, services.familyId))
    .innerJoin(users, eq(users.id, services.userId))
    .leftJoin(people, eq(people.id, services.personId))
    .where(eq(services.area, area))
    .orderBy(desc(services.createdAt))
    .limit(limit);
}

// Quantos atendimentos hoje e no evento ativo, por tipo de serviço.
export async function countServicesByType(area: ServiceArea, eventId: string | null) {
  const today = sql`(${services.createdAt} at time zone 'America/Sao_Paulo')::date = ${todayIso()}`;
  return db
    .select({
      typeName: serviceTypes.name,
      today: sql<number>`count(*) filter (where ${today})::int`,
      event: eventId ? sql<number>`count(*) filter (where ${services.eventId} = ${eventId})::int` : sql<number>`0`,
    })
    .from(services)
    .innerJoin(serviceTypes, eq(serviceTypes.id, services.serviceTypeId))
    .where(eq(services.area, area))
    .groupBy(serviceTypes.name)
    .orderBy(asc(serviceTypes.name));
}

// Para a ficha da família. Quem chama decide se mostra a observação (só quem é da área).
// `areas` = só os atendimentos dessas áreas (quem não vê o histórico completo); null = todos.
export async function listFamilyServices(familyId: string, areas: readonly Area[] | null = null) {
  if (areas && areas.length === 0) return [];
  return db
    .select({
      id: services.id,
      area: services.area,
      createdAt: services.createdAt,
      personName: people.fullName,
      typeName: serviceTypes.name,
      notes: services.notes,
    })
    .from(services)
    .innerJoin(serviceTypes, eq(serviceTypes.id, services.serviceTypeId))
    .leftJoin(people, eq(people.id, services.personId))
    .where(and(eq(services.familyId, familyId), areas ? inArray(services.area, [...areas]) : undefined))
    .orderBy(desc(services.createdAt))
    .limit(50);
}
