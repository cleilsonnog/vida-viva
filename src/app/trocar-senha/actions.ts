"use server";

import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { checkPassword } from "@/lib/password-policy";
import { hit, isLimited, LIMITS, waitMessage } from "@/lib/rate-limit";
import { createSession } from "@/lib/session";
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

  const row = await db.query.users.findFirst({
    where: eq(users.id, user.id),
    columns: { passwordHash: true, name: true, email: true },
  });
  if (!row) redirect("/login");
  const own = checkPassword(next, [row.name, row.email]);
  if (!own.ok) return { errors: { next: [own.reason] } };
  const limitKey = `password:${user.id}`;
  if (!forced) {
    const { limited, retryAfter } = await isLimited(limitKey, LIMITS.passwordCheck);
    if (limited) return { message: waitMessage(retryAfter) };
  }
  if (!forced && !(current && (await bcrypt.compare(current, row.passwordHash)))) {
    await hit(limitKey, LIMITS.passwordCheck);
    return { errors: { current: ["Senha atual incorreta"] } };
  }
  if (forced && (await bcrypt.compare(next, row.passwordHash))) {
    return { errors: { next: ["Crie uma senha diferente da temporária"] } };
  }

  // Nova versão de sessão: os outros aparelhos (ou um cookie roubado) saem; este continua.
  const version = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(users)
      .set({
        passwordHash: await bcrypt.hash(next, 10),
        mustChangePassword: false,
        sessionVersion: sql`${users.sessionVersion} + 1`,
      })
      .where(eq(users.id, user.id))
      .returning({ sessionVersion: users.sessionVersion });
    await audit({ userId: user.id, action: "CHANGE_PASSWORD", entity: "user", entityId: user.id, details: { forced } }, tx);
    return updated.sessionVersion;
  });
  await createSession(user.id, version);

  if (forced) redirect("/?senha=criada");
  return { ok: true, message: "Senha alterada." };
}
