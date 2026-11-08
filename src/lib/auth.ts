import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  AREAS as AREAS_ALL,
  SERVICE_AREAS,
  STOCK_AREAS,
  type Area,
  type AreaRole,
  type ServiceArea,
  type StockArea,
} from "./constants";
import { readSession } from "./session";

export type CurrentUser = {
  id: string;
  name: string;
  isAdmin: boolean;
  mustChangePassword: boolean;
  areas: { area: Area; role: AreaRole }[];
};

// Data Access Layer: toda tela e toda action passa por aqui.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await readSession();
  if (!session) return null;

  const user = await db.query.users.findFirst({
    where: eq(users.id, session.userId),
    columns: { id: true, name: true, isAdmin: true, active: true, mustChangePassword: true, sessionVersion: true },
    with: { areas: { columns: { area: true, role: true } } },
  });
  if (!user || !user.active || user.sessionVersion !== session.v) return null;

  return {
    id: user.id,
    name: user.name,
    isAdmin: user.isAdmin,
    mustChangePassword: user.mustChangePassword,
    areas: user.areas,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Com senha temporária, só a tela de troca funciona (inclusive as actions).
  if (user.mustChangePassword) redirect("/trocar-senha");
  return user;
}

export function hasArea(user: CurrentUser, area: Area): boolean {
  return user.isAdmin || user.areas.some((a) => a.area === area);
}

export function isCoordinator(user: CurrentUser, area: Area): boolean {
  return user.isAdmin || user.areas.some((a) => a.area === area && a.role === "COORDENADOR");
}

export async function requireArea(area: Area, opts: { coordinator?: boolean } = {}) {
  const user = await requireUser();
  const allowed = opts.coordinator ? isCoordinator(user, area) : hasArea(user, area);
  if (!allowed) redirect("/sem-acesso");
  return user;
}

// A área chega nas actions como argumento vindo do navegador (bind): confere também o tipo,
// para um coordenador de Saúde não criar, por exemplo, categoria de estoque na área dele.
export async function requireStockArea(area: StockArea, opts: { coordinator?: boolean } = {}) {
  if (!(STOCK_AREAS as readonly string[]).includes(area)) redirect("/sem-acesso");
  return requireArea(area, opts);
}

export async function requireServiceArea(area: ServiceArea, opts: { coordinator?: boolean } = {}) {
  if (!(SERVICE_AREAS as readonly string[]).includes(area)) redirect("/sem-acesso");
  return requireArea(area, opts);
}

// Situação social da família (renda, moradia, benefícios, notas e acompanhamentos): CADASTRO e Espaço Social.
export function canSeeSocial(user: CurrentUser): boolean {
  return hasArea(user, "CADASTRO") || hasArea(user, "SOCIAL");
}

// Programa de cestas: CADASTRO e Espaço Social indicam e acompanham junto com CESTAS;
// decidir fica com coordenador de CADASTRO ou CESTAS.
export function canSeeBasketProgram(user: CurrentUser): boolean {
  return hasArea(user, "CADASTRO") || hasArea(user, "CESTAS") || hasArea(user, "SOCIAL");
}

export function canDecideBasketProgram(user: CurrentUser): boolean {
  return isCoordinator(user, "CADASTRO") || isCoordinator(user, "CESTAS");
}

export async function requireBasketProgram(opts: { coordinator?: boolean } = {}) {
  const user = await requireUser();
  const allowed = opts.coordinator ? canDecideBasketProgram(user) : canSeeBasketProgram(user);
  if (!allowed) redirect("/sem-acesso");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/sem-acesso");
  return user;
}

// Relatórios: admin vê tudo; coordenador vê as áreas que coordena.
export function reportAreas(user: CurrentUser): Area[] {
  return user.isAdmin ? [...AREAS_ALL] : user.areas.filter((a) => a.role === "COORDENADOR").map((a) => a.area);
}

export async function requireReports() {
  const user = await requireUser();
  if (reportAreas(user).length === 0) redirect("/sem-acesso");
  return user;
}
