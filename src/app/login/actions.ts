"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { createSession, deleteSession, readSession } from "@/lib/session";
import { fieldErrors, loginSchema, type FormState } from "@/lib/validations";

export async function login(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const user = await db.query.users.findFirst({
    where: eq(users.email, parsed.data.email),
    columns: { id: true, passwordHash: true, active: true, mustChangePassword: true },
  });
  const valid = user && (await bcrypt.compare(parsed.data.password, user.passwordHash));
  if (!user || !valid || !user.active) {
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

  await createSession(user.id);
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
