import { joinBenefits } from "./benefits";
import type { SocialInput } from "./validations";

type SocialColumns = {
  incomeRange: SocialInput["incomeRange"];
  housing: SocialInput["housing"];
  governmentBenefits: string | null;
  socialNotes: string | null;
};

// Colunas da família a partir do formulário da situação social.
export function socialColumns(input: SocialInput): SocialColumns {
  return {
    incomeRange: input.incomeRange,
    housing: input.housing,
    governmentBenefits: joinBenefits(input.benefits, input.benefitsOther),
    socialNotes: input.socialNotes,
  };
}

// Só marca "atualizada por/em" quando alguma resposta mudou de fato (salvar sem mexer não conta).
export function socialChanged(before: SocialColumns, after: SocialColumns): boolean {
  return (
    before.incomeRange !== after.incomeRange ||
    (before.housing ?? null) !== (after.housing ?? null) ||
    (before.governmentBenefits ?? null) !== (after.governmentBenefits ?? null) ||
    (before.socialNotes ?? null) !== (after.socialNotes ?? null)
  );
}
