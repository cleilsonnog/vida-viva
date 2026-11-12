import "server-only";
import { eq } from "drizzle-orm";
import type { Tx } from "@/db";
import { families } from "@/db/schema";
import { audit } from "./audit";
import { socialChanged, type SocialColumns } from "./social";

// Grava a situação social (página "Situação social" e atendimento do Espaço Social) num lugar só:
// trava a ficha, só grava e marca quem/quando se algo mudou, e audita SEM os valores (dados sociais).
// Devolve false se a família não existe.
export async function saveSocialSituation(tx: Tx, familyId: string, social: SocialColumns, userId: string): Promise<boolean> {
  const [before] = await tx
    .select({
      incomeRange: families.incomeRange,
      housing: families.housing,
      governmentBenefits: families.governmentBenefits,
      socialNotes: families.socialNotes,
    })
    .from(families)
    .where(eq(families.id, familyId))
    .for("update");
  if (!before) return false;
  if (!socialChanged(before, social)) return true;
  await tx
    .update(families)
    .set({ ...social, socialUpdatedAt: new Date(), socialUpdatedBy: userId })
    .where(eq(families.id, familyId));
  await audit({ userId, action: "UPDATE", entity: "family", entityId: familyId, details: { social: true } }, tx);
  return true;
}
