"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { basketEnrollments, families } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireBasketProgram } from "@/lib/auth";
import { ENROLLMENT_TRANSITIONS, type EnrollmentStatus } from "@/lib/constants";
import { formToObject, isUniqueViolation } from "@/lib/forms";
import { todayIso } from "@/lib/text";
import { enrollmentSchema, fieldErrors, type FormState } from "@/lib/validations";
import { ANONYMIZED_MESSAGE, isAnonymized } from "@/lib/data/families";

function refresh(familyId: string) {
  revalidatePath("/programa-cestas");
  revalidatePath(`/familias/${familyId}`);
  revalidatePath("/estoque/cestas", "layout");
}

// Qualquer voluntário de Acompanhamento, CESTAS ou Espaço Social indica a família; ela entra em avaliação.
export async function openEnrollment(familyId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireBasketProgram();
  if (await isAnonymized(familyId)) return { message: ANONYMIZED_MESSAGE };
  const parsed = enrollmentSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const family = await db.query.families.findFirst({ where: eq(families.id, familyId), columns: { id: true } });
  if (!family) return { message: "Família não encontrada." };

  try {
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(basketEnrollments)
        .values({ familyId, reason: parsed.data.reason })
        .returning({ id: basketEnrollments.id });
      // O motivo é dado social: fica fora da auditoria.
      await audit(
        { userId: user.id, action: "CREATE", entity: "basket_enrollment", entityId: created.id, details: { familyId } },
        tx,
      );
    });
  } catch (error) {
    if (isUniqueViolation(error, "basket_enrollments_open_idx")) {
      return { message: "Esta família já tem uma inscrição em aberto." };
    }
    throw error;
  }

  refresh(familyId);
  return { ok: true, message: "Família indicada. Um coordenador vai avaliar." };
}

// Coordenador de Acompanhamento ou CESTAS aprova, pausa, reativa ou encerra.
export async function setEnrollmentStatus(enrollmentId: string, to: EnrollmentStatus) {
  const user = await requireBasketProgram({ coordinator: true });

  const current = await db.query.basketEnrollments.findFirst({
    where: eq(basketEnrollments.id, enrollmentId),
    columns: { id: true, familyId: true, status: true, startDate: true },
  });
  if (!current || !ENROLLMENT_TRANSITIONS[current.status].some((t) => t.to === to)) return;

  const today = todayIso();
  await db.transaction(async (tx) => {
    // O status no where evita aplicar sobre uma mudança feita ao mesmo tempo por outra pessoa.
    const [updated] = await tx
      .update(basketEnrollments)
      .set({
        status: to,
        ...(to === "ATIVA" && !current.startDate ? { startDate: today, approvedBy: user.id } : {}),
        ...(to === "ENCERRADA" ? { endDate: today } : {}),
      })
      .where(and(eq(basketEnrollments.id, enrollmentId), eq(basketEnrollments.status, current.status)))
      .returning({ id: basketEnrollments.id });
    if (!updated) return;
    await audit(
      {
        userId: user.id,
        action: "UPDATE",
        entity: "basket_enrollment",
        entityId: enrollmentId,
        details: { familyId: current.familyId, from: current.status, to },
      },
      tx,
    );
  });

  refresh(current.familyId);
}
