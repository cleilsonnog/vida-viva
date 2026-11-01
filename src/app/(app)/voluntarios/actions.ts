"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { userAreas, users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { AREAS } from "@/lib/constants";
import { isUniqueViolation } from "@/lib/forms";
import { fieldErrors, userSchema, userUpdateSchema, type FormState } from "@/lib/validations";

// Cada área vem de um <select name="area.ROUPAS"> com "", "VOLUNTARIO" ou "COORDENADOR".
function readForm(formData: FormData) {
  return {
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password") ?? "",
    isAdmin: formData.get("isAdmin"),
    active: formData.get("active"),
    areas: AREAS.flatMap((area) => {
      const role = formData.get(`area.${area}`);
      return role ? [{ area, role }] : [];
    }),
  };
}

const EMAIL_TAKEN = { errors: { email: ["Já existe um voluntário com este e-mail."] } };

export async function createUser(_state: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = userSchema.safeParse(readForm(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { areas, password, ...data } = parsed.data;

  try {
    await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ ...data, passwordHash: await bcrypt.hash(password, 10) })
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
  redirect("/voluntarios");
}

export async function updateUser(
  userId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = userUpdateSchema.safeParse(readForm(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { areas, password, ...data } = parsed.data;

  if (userId === admin.id && (!data.isAdmin || !data.active)) {
    return { message: "Você não pode tirar seu próprio acesso de administrador." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ ...data, ...(password && { passwordHash: await bcrypt.hash(password, 10) }) })
        .where(eq(users.id, userId));
      await tx.delete(userAreas).where(eq(userAreas.userId, userId));
      if (areas.length) {
        await tx.insert(userAreas).values(areas.map((a) => ({ ...a, userId })));
      }
      await audit(
        { userId: admin.id, action: "UPDATE", entity: "user", entityId: userId, details: { areas, passwordChanged: !!password } },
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
