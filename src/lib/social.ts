import { joinBenefits } from "./benefits";
import { normalizeName } from "./text";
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

// Tipo de atendimento do Espaço Social que indica a família ao programa de cestas
// (no seed: "Indicação ao programa de cestas"). Pelo nome, porque o coordenador cria os tipos.
export function isBasketReferral(typeName: string): boolean {
  const n = normalizeName(typeName);
  return n.includes("indica") && n.includes("cesta");
}
