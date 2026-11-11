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

// Situação social da família (renda, moradia, benefícios, notas e acompanhamentos): Acompanhamento e
// Espaço Social. O Cadastro só cadastra e não vê (decisão de nov/2026: menos gente com dado social).
export function canSeeSocial(user: CurrentUser): boolean {
  return hasArea(user, "ACOMPANHAMENTO") || hasArea(user, "SOCIAL");
}

// Registrar visitas e ligações: só o Acompanhamento (o Social vê, mas o registro dele é o atendimento).
export function canAddFollowUp(user: CurrentUser): boolean {
  return hasArea(user, "ACOMPANHAMENTO");
}

// Histórico completo da família (entregas e atendimentos de todas as áreas, presenças, endereço):
// admin, quem coordena alguma área, Cadastro, Acompanhamento e Espaço Social.
// Os demais veem só o que é da própria área: precisam atender, não conhecer a vida inteira da família.
export function canSeeFullHistory(user: CurrentUser): boolean {
  return (
    user.isAdmin ||
    hasArea(user, "CADASTRO") ||
    hasArea(user, "ACOMPANHAMENTO") ||
    hasArea(user, "SOCIAL") ||
    user.areas.some((a) => a.role === "COORDENADOR")
  );
}

// Alterar uma pessoa já cadastrada: Cadastro, qualquer coordenador e admin. Adicionar pessoa nova
// continua livre (o atendimento não pode travar porque a criança não está na ficha).
export function canEditPeople(user: CurrentUser): boolean {
  return user.isAdmin || hasArea(user, "CADASTRO") || user.areas.some((a) => a.role === "COORDENADOR");
}

// Programa de cestas: Acompanhamento e Espaço Social indicam e acompanham junto com CESTAS;
// decidir fica com coordenador de Acompanhamento ou de CESTAS. O Cadastro saiu (nov/2026).
export function canSeeBasketProgram(user: CurrentUser): boolean {
  return hasArea(user, "ACOMPANHAMENTO") || hasArea(user, "CESTAS") || hasArea(user, "SOCIAL");
}

export function canDecideBasketProgram(user: CurrentUser): boolean {
  return isCoordinator(user, "ACOMPANHAMENTO") || isCoordinator(user, "CESTAS");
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

// Áreas que a pessoa coordena (admin: todas).
export function coordinatedAreas(user: CurrentUser): Area[] {
  return user.isAdmin ? [...AREAS_ALL] : user.areas.filter((a) => a.role === "COORDENADOR").map((a) => a.area);
}

// Relatórios: admin vê tudo; coordenador vê as áreas que coordena.
export function reportAreas(user: CurrentUser): Area[] {
  return coordinatedAreas(user);
}

// Equipe: o coordenador inclui voluntários na área dele. A área chega do navegador (bind): confere.
export async function requireTeamArea(area: Area) {
  const user = await requireUser();
  if (!(AREAS_ALL as readonly string[]).includes(area) || !isCoordinator(user, area)) redirect("/sem-acesso");
  return user;
}

// Senha de outra pessoa: só de quem é apenas voluntário, e só em áreas que o coordenador coordena.
// Assim ninguém usa a equipe para tomar a conta de um admin ou de outro coordenador.
export function canManageMember(
  coordinator: CurrentUser,
  member: { id: string; isAdmin: boolean; areas: { area: Area; role: AreaRole }[] },
): boolean {
  return (
    member.id !== coordinator.id &&
    !member.isAdmin &&
    member.areas.length > 0 &&
    member.areas.every((a) => a.role === "VOLUNTARIO" && isCoordinator(coordinator, a.area))
  );
}

export async function requireReports() {
  const user = await requireUser();
  if (reportAreas(user).length === 0) redirect("/sem-acesso");
  return user;
}
