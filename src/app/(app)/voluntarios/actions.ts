"use server";

import bcrypt from "bcryptjs";
import { eq, like, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { userAreas, users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { coordinatedAreas, requireAdmin, requireUser } from "@/lib/auth";
import { AREAS } from "@/lib/constants";
import { isUniqueViolation } from "@/lib/forms";
import { INTERNAL_EMAIL_DOMAIN, loginBaseFor } from "@/lib/login";
import { generateTemporaryPassword } from "@/lib/password";
import { fieldErrors, userSchema, userUpdateSchema, type FormState } from "@/lib/validations";

// Cada área vem de um <select name="area.ROUPAS"> com "", "VOLUNTARIO" ou "COORDENADOR".
function readForm(formData: FormData) {
  return {
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    isAdmin: formData.get("isAdmin"),
    active: formData.get("active"),
    areas: AREAS.flatMap((area) => {
      const role = formData.get(`area.${area}`);
      return role ? [{ area, role }] : [];
    }),
  };
}

const EMAIL_TAKEN = { errors: { email: ["Já existe um voluntário com este e-mail."] } };

// Resultado do cadastro: a senha temporária aparece uma única vez para o admin repassar.
// `phone` (só dígitos, com DDD) vai junto para o botão "Enviar por WhatsApp".
export type UserFormState = (NonNullable<FormState> & { tempPassword?: string; email?: string; phone?: string | null }) | undefined;

export async function createUser(_state: UserFormState, formData: FormData): Promise<UserFormState> {
  const admin = await requireAdmin();
  const parsed = userSchema.safeParse(readForm(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { areas, ...data } = parsed.data;
  const tempPassword = generateTemporaryPassword();

  try {
    await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ ...data, passwordHash: await bcrypt.hash(tempPassword, 10), mustChangePassword: true })
        .returning({ id: users.id });
      if (areas.length) {
        await tx.insert(userAreas).values(areas.map((a) => ({ ...a, userId: user.id })));
      }
      await audit({ userId: admin.id, action: "CREATE", entity: "user", entityId: user.id, details: { areas } }, tx);
    });
  } catch (error) {
    if (isUniqueViolation(error)) return EMAIL_TAKEN;
    throw error;
  }

  revalidatePath("/voluntarios");
  return { ok: true, tempPassword, email: data.email, phone: data.phone };
}

export async function updateUser(
  userId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = userUpdateSchema.safeParse(readForm(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { areas, ...data } = parsed.data;

  if (userId === admin.id && (!data.isAdmin || !data.active)) {
    return { message: "Você não pode tirar seu próprio acesso de administrador." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        // Desativar derruba as sessões: se for reativado, precisa entrar de novo.
        .set(data.active ? data : { ...data, sessionVersion: sql`${users.sessionVersion} + 1` })
        .where(eq(users.id, userId));
      await tx.delete(userAreas).where(eq(userAreas.userId, userId));
      if (areas.length) {
        await tx.insert(userAreas).values(areas.map((a) => ({ ...a, userId })));
      }
      await audit(
        { userId: admin.id, action: "UPDATE", entity: "user", entityId: userId, details: { areas } },
        tx,
      );
    });
  } catch (error) {
    if (isUniqueViolation(error)) return EMAIL_TAKEN;
    throw error;
  }

  revalidatePath("/voluntarios");
  redirect("/voluntarios");
}

// Esqueceu a senha: o admin gera outra temporária; o voluntário troca no próximo acesso.
export async function resetPassword(userId: string): Promise<UserFormState> {
  const admin = await requireAdmin();
  if (userId === admin.id) return { message: "Para a sua própria senha, use \"Alterar minha senha\"." };
  const tempPassword = generateTemporaryPassword();
  const [user] = await db.transaction(async (tx) => {
    const updated = await tx
      .update(users)
      // Derruba as sessões abertas: sem isso, quem tivesse o cookie trocaria a senha sem saber a atual.
      .set({
        passwordHash: await bcrypt.hash(tempPassword, 10),
        mustChangePassword: true,
        sessionVersion: sql`${users.sessionVersion} + 1`,
      })
      .where(eq(users.id, userId))
      .returning({ email: users.email, phone: users.phone });
    await audit({ userId: admin.id, action: "RESET_PASSWORD", entity: "user", entityId: userId }, tx);
    return updated;
  });
  if (!user) return { message: "Voluntário não encontrado." };
  return { ok: true, tempPassword, email: user.email, phone: user.phone };
}

// Voluntário sem e-mail: sugere o primeiro "nome.sobrenome[N]@vidaviva.local" livre.
// Só admin e coordenadores (quem cadastra voluntário) podem perguntar.
export async function suggestLogin(name: string): Promise<string | null> {
  const user = await requireUser();
  if (!user.isAdmin && coordinatedAreas(user).length === 0) return null;
  const base = loginBaseFor(name);
  if (!base) return null;
  const taken = await db
    .select({ email: users.email })
    .from(users)
    .where(like(users.email, `${base}%@${INTERNAL_EMAIL_DOMAIN}`));
  const used = new Set(taken.map((t) => t.email));
  for (let n = 1; ; n++) {
    const email = `${base}${n === 1 ? "" : n}@${INTERNAL_EMAIL_DOMAIN}`;
    if (!used.has(email)) return email;
  }
}
