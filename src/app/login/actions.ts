"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { createSession, deleteSession } from "@/lib/session";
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
    return { message: "E-mail ou senha incorretos." };
  }

  await createSession(user.id);
  await audit({ userId: user.id, action: "LOGIN", entity: "user", entityId: user.id });
  redirect(user.mustChangePassword ? "/trocar-senha" : "/");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
