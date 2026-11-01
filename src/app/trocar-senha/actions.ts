"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { fieldErrors, passwordChangeSchema, type FormState } from "@/lib/validations";

// Troca de senha pelo próprio voluntário. Serve à troca obrigatória do primeiro acesso
// (sem pedir a atual) e ao "Alterar minha senha" (pede a atual).
export async function changePassword(_state: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const forced = user.mustChangePassword;

  const parsed = passwordChangeSchema.safeParse({
    current: forced ? undefined : String(formData.get("current") ?? ""),
    next: formData.get("next"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { current, next } = parsed.data;

  const row = await db.query.users.findFirst({ where: eq(users.id, user.id), columns: { passwordHash: true } });
  if (!row) redirect("/login");
  if (!forced && !(current && (await bcrypt.compare(current, row.passwordHash)))) {
    return { errors: { current: ["Senha atual incorreta"] } };
  }
  if (forced && (await bcrypt.compare(next, row.passwordHash))) {
    return { errors: { next: ["Crie uma senha diferente da temporária"] } };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash: await bcrypt.hash(next, 10), mustChangePassword: false })
      .where(eq(users.id, user.id));
    await audit({ userId: user.id, action: "CHANGE_PASSWORD", entity: "user", entityId: user.id, details: { forced } }, tx);
  });

  if (forced) redirect("/?senha=criada");
  return { ok: true, message: "Senha alterada." };
}
