"use server";

import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { userAreas, users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { canManageMember, requireTeamArea } from "@/lib/auth";
import { AREA_LABELS, type Area } from "@/lib/constants";
import { formToObject, isUniqueViolation } from "@/lib/forms";
import { generateTemporaryPassword } from "@/lib/password";
import { fieldErrors, teamMemberSchema } from "@/lib/validations";
import type { UserFormState } from "../voluntarios/actions";

// Inclui alguém como VOLUNTÁRIO da área. E-mail novo: cria a conta com senha temporária.
// E-mail que já tem conta (serve em outra área): só acrescenta a área, sem mexer na senha.
export async function addTeamMember(area: Area, _state: UserFormState, formData: FormData): Promise<UserFormState> {
  const coordinator = await requireTeamArea(area);
  const parsed = teamMemberSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Confira os campos destacados." };
  const { name, email, phone } = parsed.data;

  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
    columns: { id: true, name: true, active: true, phone: true },
    with: { areas: { columns: { area: true } } },
  });

  if (existing) {
    if (!existing.active) return { message: `${existing.name} tem uma conta bloqueada. Fale com o administrador.` };
    if (existing.areas.some((a) => a.area === area)) {
      return { errors: { email: [`${existing.name} já faz parte de ${AREA_LABELS[area]}.`] } };
    }
    await db.transaction(async (tx) => {
      await tx.insert(userAreas).values({ userId: existing.id, area, role: "VOLUNTARIO" }).onConflictDoNothing();
      // Conta antiga sem telefone: aproveita o informado. Telefone já gravado não é trocado por aqui.
      if (!existing.phone) await tx.update(users).set({ phone }).where(eq(users.id, existing.id));
      await audit({ userId: coordinator.id, action: "ADD_TO_TEAM", entity: "user", entityId: existing.id, details: { area } }, tx);
    });
    revalidatePath("/equipe");
    return {
      ok: true,
      message: `${existing.name} já tinha conta e agora também faz parte de ${AREA_LABELS[area]}. Entra com a senha que já usa.`,
    };
  }

  const tempPassword = generateTemporaryPassword();
  try {
    await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name, email, phone, passwordHash: await bcrypt.hash(tempPassword, 10), mustChangePassword: true })
        .returning({ id: users.id });
      await tx.insert(userAreas).values({ userId: user.id, area, role: "VOLUNTARIO" });
      await audit(
        { userId: coordinator.id, action: "CREATE", entity: "user", entityId: user.id, details: { areas: [{ area, role: "VOLUNTARIO" }] } },
        tx,
      );
    });
  } catch (error) {
    // Outra pessoa cadastrou o mesmo e-mail no mesmo instante.
    if (isUniqueViolation(error)) return { message: "Este e-mail acabou de ser cadastrado. Tente de novo." };
    throw error;
  }
  revalidatePath("/equipe");
  return { ok: true, tempPassword, email, phone };
}

// Tira só desta área (a conta continua). Coordenador não tira outro coordenador nem a si mesmo.
export async function removeTeamMember(area: Area, userId: string) {
  const coordinator = await requireTeamArea(area);
  if (userId === coordinator.id) return;
  await db.transaction(async (tx) => {
    const removed = await tx
      .delete(userAreas)
      .where(and(eq(userAreas.userId, userId), eq(userAreas.area, area), eq(userAreas.role, "VOLUNTARIO")))
      .returning({ userId: userAreas.userId });
    if (removed.length) {
      await audit({ userId: coordinator.id, action: "REMOVE_FROM_TEAM", entity: "user", entityId: userId, details: { area } }, tx);
    }
  });
  revalidatePath("/equipe");
}

// Esqueceu a senha no dia: o coordenador gera uma temporária (regras em canManageMember).
export async function resetTeamPassword(area: Area, userId: string): Promise<UserFormState> {
  const coordinator = await requireTeamArea(area);
  const member = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { id: true, email: true, phone: true, isAdmin: true, active: true },
    with: { areas: { columns: { area: true, role: true } } },
  });
  if (!member || !member.active || !member.areas.some((a) => a.area === area)) return { message: "Voluntário não encontrado." };
  if (!canManageMember(coordinator, member)) {
    return { message: "Esta pessoa também tem acesso a outras áreas ou é coordenadora. Peça ao administrador." };
  }

  const tempPassword = generateTemporaryPassword();
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      // Derruba as sessões abertas, como no reset do admin.
      .set({ passwordHash: await bcrypt.hash(tempPassword, 10), mustChangePassword: true, sessionVersion: sql`${users.sessionVersion} + 1` })
      .where(eq(users.id, userId));
    await audit({ userId: coordinator.id, action: "RESET_PASSWORD", entity: "user", entityId: userId, details: { area } }, tx);
  });
  return { ok: true, tempPassword, email: member.email, phone: member.phone };
}
