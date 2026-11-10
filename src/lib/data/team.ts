import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { userAreas, users } from "@/db/schema";
import type { Area } from "../constants";

// Quem tem acesso à área, com todas as áreas de cada um (para saber se o coordenador pode mexer na senha).
export async function listTeam(area: Area) {
  const list = await db.query.users.findMany({
    where: inArray(users.id, db.select({ id: userAreas.userId }).from(userAreas).where(eq(userAreas.area, area))),
    columns: { id: true, name: true, email: true, phone: true, isAdmin: true, active: true },
    with: { areas: { columns: { area: true, role: true } } },
    orderBy: asc(users.name),
  });
  return list.map((u) => ({ ...u, role: u.areas.find((a) => a.area === area)!.role }));
}
