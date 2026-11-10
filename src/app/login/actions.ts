"use server";

import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { loginToEmail } from "@/lib/login";
import { clearLimit, clientIp, hit, isLimited, LIMITS, waitMessage } from "@/lib/rate-limit";
import { createSession, deleteSession, readSession } from "@/lib/session";
import { fieldErrors, loginSchema, type FormState } from "@/lib/validations";

// Hash de uma senha qualquer: com e-mail inexistente o bcrypt roda igual, e o tempo da
// resposta não denuncia quais e-mails têm conta.
const DUMMY_HASH = "$2b$10$L9mMA0CnlMDovMpmbTC7GeCtUSz8DUrSukgpA92WVVIEfrIkqhrrO";

export async function login(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    // Quem não tem e-mail entra só com "nome.sobrenome".
    email: loginToEmail(String(formData.get("email") ?? "")),
    password: formData.get("password"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  // Só os erros contam: por e-mail (adivinhar a senha de uma conta) e por IP (varrer várias contas).
  const emailKey = `login:email:${parsed.data.email}`;
  const ipKey = `login:ip:${await clientIp()}`;
  for (const [key, rule] of [[emailKey, LIMITS.loginEmail], [ipKey, LIMITS.loginIp]] as const) {
    const { limited, retryAfter } = await isLimited(key, rule);
    if (limited) return { message: waitMessage(retryAfter) };
  }

  const user = await db.query.users.findFirst({
    where: eq(users.email, parsed.data.email),
    columns: { id: true, passwordHash: true, active: true, mustChangePassword: true, sessionVersion: true },
  });
  const valid = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid || !user.active) {
    await Promise.all([hit(emailKey, LIMITS.loginEmail), hit(ipKey, LIMITS.loginIp)]);
    // Registra a tentativa (e o e-mail usado) para perceber quem tenta adivinhar senhas.
    await audit({
      userId: user?.id ?? null,
      action: "LOGIN_FAILED",
      entity: "user",
      entityId: user?.id,
      details: { email: parsed.data.email, reason: !user ? "email" : !user.active ? "inativo" : "senha" },
    });
    return { message: "E-mail ou senha incorretos." };
  }

  await clearLimit(emailKey);
  await createSession(user.id, user.sessionVersion);
  await audit({ userId: user.id, action: "LOGIN", entity: "user", entityId: user.id });
  redirect(user.mustChangePassword ? "/trocar-senha" : "/");
}

export async function logout() {
  const session = await readSession();
  // Sair nunca pode falhar: se o registro não gravar (ex.: voluntário excluído), segue.
  if (session) {
    await audit({ userId: session.userId, action: "LOGOUT", entity: "user", entityId: session.userId }).catch(() => {});
  }
  await deleteSession();
  redirect("/login");
}

// Celular perdido ou senha vista por alguém: derruba todas as sessões, inclusive esta.
export async function logoutEverywhere() {
  const session = await readSession();
  if (session) {
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
        .where(eq(users.id, session.userId));
      await audit({ userId: session.userId, action: "LOGOUT_ALL", entity: "user", entityId: session.userId }, tx);
    }).catch(() => {});
  }
  await deleteSession();
  redirect("/login");
}
