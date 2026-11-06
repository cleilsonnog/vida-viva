import { normalizeName } from "@/lib/text";

// Programas mais comuns entre as famílias atendidas (nov/2026). A família pode ter vários.
// Gravados em `families.government_benefits` (texto) como rótulos separados por "; ", para a ficha
// e os relatórios lerem sem tradução e sem migration. O que não está na lista vai em "Outro: ...".
export const GOVERNMENT_BENEFITS = {
  BOLSA_FAMILIA: { label: "Bolsa Família", aliases: ["bolsa familia", "bf"] },
  BPC: { label: "BPC/LOAS", hint: "idoso ou pessoa com deficiência", aliases: ["bpc", "loas", "bpc loas"] },
  GAS_DO_POVO: { label: "Gás do Povo", hint: "antigo Auxílio Gás", aliases: ["gas do povo", "auxilio gas", "vale gas"] },
  PE_DE_MEIA: { label: "Pé-de-Meia", hint: "estudante do ensino médio", aliases: ["pe de meia", "pe-de-meia"] },
  TARIFA_SOCIAL: { label: "Tarifa Social de Energia", aliases: ["tarifa social", "tarifa social de energia"] },
  INSS: { label: "Aposentadoria ou pensão do INSS", aliases: ["aposentadoria", "pensao", "inss"] },
  LOCAL: { label: "Programa do estado ou município", aliases: [] },
  NENHUM: { label: "Nenhum", aliases: ["nenhum", "nao", "nao recebe"] },
} as const satisfies Record<string, { label: string; hint?: string; aliases: readonly string[] }>;

export type BenefitKey = keyof typeof GOVERNMENT_BENEFITS;
export const BENEFIT_KEYS = Object.keys(GOVERNMENT_BENEFITS) as [BenefitKey, ...BenefitKey[]];

const OTHER_PREFIX = "Outro: ";

export function joinBenefits(keys: BenefitKey[], other: string | null): string | null {
  const unique = [...new Set(keys)];
  // "Nenhum" marcado junto com algum benefício não faz sentido: vale o benefício.
  const real = unique.filter((k) => k !== "NENHUM");
  const parts: string[] = (real.length > 0 || other ? real : unique).map((k) => GOVERNMENT_BENEFITS[k].label);
  if (other) parts.push(OTHER_PREFIX + other);
  return parts.length > 0 ? parts.join("; ") : null;
}

// Para a edição: separa o texto gravado em caixas marcadas + "Outro". Aceita o texto livre antigo
// ("Bolsa Família, BPC"): o que for reconhecido marca a caixa, o resto vai para "Outro".
export function splitBenefits(text: string | null): { keys: BenefitKey[]; other: string } {
  const keys: BenefitKey[] = [];
  const rest: string[] = [];
  for (const raw of (text ?? "").split(/[;,]/)) {
    const piece = raw.trim();
    if (!piece) continue;
    if (piece.startsWith(OTHER_PREFIX)) {
      rest.push(piece.slice(OTHER_PREFIX.length));
      continue;
    }
    const norm = normalizeName(piece);
    const key = BENEFIT_KEYS.find(
      (k) =>
        normalizeName(GOVERNMENT_BENEFITS[k].label) === norm ||
        (GOVERNMENT_BENEFITS[k].aliases as readonly string[]).includes(norm),
    );
    if (key) keys.push(key);
    else rest.push(piece);
  }
  return { keys, other: rest.join(", ") };
}
