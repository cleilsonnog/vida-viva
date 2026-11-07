"use server";

import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { surveyResponses } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getActiveEvent } from "@/lib/data/events";
import { formToObject } from "@/lib/forms";
import { surveySchema, type FormState } from "@/lib/validations";

export type SurveyState =
  | (NonNullable<FormState> & { savedId?: string; mine?: number })
  | undefined;

// Qualquer voluntário logado aplica a pesquisa. Sem auditoria: a resposta é anônima e não muda dado de ninguém.
export async function saveSurvey(_state: SurveyState, formData: FormData): Promise<SurveyState> {
  const user = await requireUser();
  const parsed = surveySchema.safeParse(formToObject(formData));
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "Confira as respostas." };
  }

  const event = await getActiveEvent();
  const [row] = await db
    .insert(surveyResponses)
    .values({ ...parsed.data, eventId: event?.id ?? null, userId: user.id })
    .returning({ id: surveyResponses.id });

  // Quantas este voluntário já aplicou no evento: um incentivo na tela.
  const [{ mine }] = await db
    .select({ mine: count() })
    .from(surveyResponses)
    .where(
      and(
        eq(surveyResponses.userId, user.id),
        event ? eq(surveyResponses.eventId, event.id) : undefined,
      ),
    );

  return { savedId: row.id, mine };
}
