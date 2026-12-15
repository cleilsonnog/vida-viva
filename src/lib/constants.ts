// Rótulos em português para os enums do banco. Mantém as telas consistentes.

export const AREAS = ["CADASTRO", "ACOMPANHAMENTO", "ROUPAS", "KIDS", "CESTAS", "SAUDE", "JURIDICO", "BELEZA", "SOCIAL"] as const;
export type Area = (typeof AREAS)[number];

export const AREA_LABELS: Record<Area, string> = {
  CADASTRO: "Cadastro",
  ACOMPANHAMENTO: "Acompanhamento",
  ROUPAS: "Roupas (loja)",
  KIDS: "Espaço Kids",
  CESTAS: "Cestas básicas",
  SAUDE: "Saúde",
  JURIDICO: "Assistência jurídica",
  BELEZA: "Espaço Beleza",
  SOCIAL: "Espaço Social",
};

// Áreas de atendimento (sem estoque). A URL usa o nome em minúsculas.
export const SERVICE_AREAS = ["SAUDE", "JURIDICO", "BELEZA", "SOCIAL"] as const;
export type ServiceArea = (typeof SERVICE_AREAS)[number];

export function parseServiceArea(slug: string): ServiceArea | null {
  const area = slug.toUpperCase();
  return (SERVICE_AREAS as readonly string[]).includes(area) ? (area as ServiceArea) : null;
}

// Qualquer área pela URL (escala de voluntários): nome em minúsculas.
export function areaSlug(area: Area): string {
  return area.toLowerCase();
}

export function parseArea(slug: string): Area | null {
  const area = slug.toUpperCase();
  return (AREAS as readonly string[]).includes(area) ? (area as Area) : null;
}

export const AREA_ROLES = ["COORDENADOR", "VOLUNTARIO"] as const;
export type AreaRole = (typeof AREA_ROLES)[number];

export const AREA_ROLE_LABELS: Record<AreaRole, string> = {
  COORDENADOR: "Coordenador",
  VOLUNTARIO: "Voluntário",
};

export const INCOME_RANGES = [
  "NAO_INFORMADO",
  "SEM_RENDA",
  "ATE_MEIO_SM",
  "MEIO_A_1_SM",
  "1_A_2_SM",
  "ACIMA_2_SM",
] as const;

export const INCOME_LABELS: Record<(typeof INCOME_RANGES)[number], string> = {
  NAO_INFORMADO: "Não informado",
  SEM_RENDA: "Sem renda",
  ATE_MEIO_SM: "Até ½ salário mínimo",
  MEIO_A_1_SM: "De ½ a 1 salário mínimo",
  "1_A_2_SM": "De 1 a 2 salários mínimos",
  ACIMA_2_SM: "Acima de 2 salários mínimos",
};

export const HOUSING = [
  "PROPRIA",
  "ALUGADA",
  "CEDIDA",
  "OCUPACAO",
  "SITUACAO_DE_RUA",
  "OUTRO",
] as const;

export const HOUSING_LABELS: Record<(typeof HOUSING)[number], string> = {
  PROPRIA: "Própria",
  ALUGADA: "Alugada",
  CEDIDA: "Cedida",
  OCUPACAO: "Ocupação",
  SITUACAO_DE_RUA: "Situação de rua",
  OUTRO: "Outro",
};

// Nascimento sem a data (dez/2026): só a idade (data estimada) ou "não sabe". Vale como resposta no obrigatório.
export const BIRTH_DATE_KINDS = ["IDADE", "NAO_SABE"] as const;
export type BirthDateKind = (typeof BIRTH_DATE_KINDS)[number];

export const GENDERS = ["FEMININO", "MASCULINO"] as const;
export const GENDER_LABELS: Record<(typeof GENDERS)[number], string> = {
  FEMININO: "Feminino",
  MASCULINO: "Masculino",
};

export const RELATIONSHIPS = [
  "RESPONSAVEL",
  "CONJUGE",
  "FILHO",
  "ENTEADO",
  "NETO",
  "PAI_MAE",
  "IRMAO",
  "OUTRO",
] as const;

export const RELATIONSHIP_LABELS: Record<(typeof RELATIONSHIPS)[number], string> = {
  RESPONSAVEL: "Responsável",
  CONJUGE: "Cônjuge",
  FILHO: "Filho(a)",
  ENTEADO: "Enteado(a)",
  NETO: "Neto(a)",
  PAI_MAE: "Pai / Mãe",
  IRMAO: "Irmão(ã)",
  OUTRO: "Outro",
};

export const FOLLOW_UP_TYPES = ["VISITA", "LIGACAO", "ATENDIMENTO", "OUTRO"] as const;
export const FOLLOW_UP_LABELS: Record<(typeof FOLLOW_UP_TYPES)[number], string> = {
  VISITA: "Visita",
  LIGACAO: "Ligação",
  ATENDIMENTO: "Atendimento",
  OUTRO: "Outro",
};

// Versão do termo de consentimento (LGPD). Mude quando o texto mudar.
export const CONSENT_VERSION = "2026-11-v1";
// O termo lido para a família: o mesmo no cadastro da tela e na ficha de papel.
export const CONSENT_TEXT =
  "Li para a pessoa e ela autoriza a Igreja Semeando Família a guardar estes dados para organizar as doações e o acompanhamento social do projeto Vida Viva. Os dados não são compartilhados com terceiros e podem ser apagados a pedido.";

// Membro da igreja × visitante (dez/2026). Ser membro revela religião (dado sensível, LGPD): a marca só
// vale com a declaração e a autorização da própria pessoa, lidas no cadastro.
export const CHURCH_MEMBER_TEXT =
  "A pessoa disse que é membro da Igreja Semeando Família e autoriza registrar isso. Serve só para separar membros e visitantes nos relatórios.";
// Filtro "Público" dos relatórios (sem filtro = todos).
export const REPORT_PUBLICS = { visitantes: "Só visitantes", membros: "Só membros" } as const;
export type ReportPublic = keyof typeof REPORT_PUBLICS;

// Estoque: as áreas que têm itens para entregar. A URL usa o nome em minúsculas.
export const STOCK_AREAS = ["ROUPAS", "KIDS", "CESTAS"] as const;
export type StockArea = (typeof STOCK_AREAS)[number];

export function stockAreaSlug(area: StockArea): string {
  return area.toLowerCase();
}

export function parseStockArea(slug: string): StockArea | null {
  const area = slug.toUpperCase();
  return (STOCK_AREAS as readonly string[]).includes(area) ? (area as StockArea) : null;
}

export const ITEM_GENDERS = ["UNISSEX", "FEMININO", "MASCULINO"] as const;
export const ITEM_GENDER_LABELS: Record<(typeof ITEM_GENDERS)[number], string> = {
  UNISSEX: "Unissex",
  FEMININO: "Feminino",
  MASCULINO: "Masculino",
};

export const AGE_GROUPS = ["TODAS", "BEBE", "INFANTIL", "INFANTO_JUVENIL", "JUVENIL", "ADULTO"] as const;
export const AGE_GROUP_LABELS: Record<(typeof AGE_GROUPS)[number], string> = {
  TODAS: "Todas as idades",
  BEBE: "Bebê",
  INFANTIL: "Infantil",
  INFANTO_JUVENIL: "Infanto juvenil",
  JUVENIL: "Adolescente",
  ADULTO: "Adulto",
};

export const SIZE_TYPES = ["ROUPA", "ROUPA_INFANTIL", "CALCADO", "NENHUM"] as const;
export type SizeType = (typeof SIZE_TYPES)[number];
export const SIZE_TYPE_LABELS: Record<SizeType, string> = {
  ROUPA: "Roupa (PP a GG, numeração)",
  ROUPA_INFANTIL: "Roupa de bebê (RN, meses)",
  CALCADO: "Calçado (numeração)",
  NENHUM: "Sem tamanho",
};

// Sugestões de tamanho. O campo aceita outro valor, gravado em maiúsculas.
export const SIZE_SUGGESTIONS: Record<SizeType, string[]> = {
  ROUPA: ["PP", "P", "M", "G", "GG", "XG", "PLUS SIZE", "G1", "G2", "G3", "2", "4", "6", "8", "10", "12", "14", "16", "36", "38", "40", "42", "44", "46", "48"],
  ROUPA_INFANTIL: ["RN", "4-8M", "9-12M", "13-18M", "1", "2", "3"],
  CALCADO: Array.from({ length: 32 }, (_, i) => String(15 + i)),
  NENHUM: [],
};

// Tamanhos de roupa de cada faixa etária, na doação: com a faixa escolhida, só aparecem os dela
// (adolescente PP a G, infantil 2 a 7...). "Todas as idades" mostra a lista inteira; calçado fica mais abaixo.
const ROUPA_BY_AGE: Partial<Record<(typeof AGE_GROUPS)[number], string[]>> = {
  ADULTO: ["PP", "P", "M", "G", "GG", "XG", "PLUS SIZE", "G1", "G2", "G3"],
  JUVENIL: ["PP", "P", "M", "G"],
  INFANTO_JUVENIL: ["8", "9", "10", "11"],
  INFANTIL: ["2", "3", "4", "5", "6", "7"],
  BEBE: ["RN", "4-8M", "9-12M", "13-18M"],
};

// Tamanhos aceitos para a faixa; null = sem filtro (calçado, sem tamanho, "Todas as idades").
// A importação de planilha usa a mesma lista para recusar tamanho de outra faixa.
export function ageSizesFor(sizeType: SizeType, ageGroup: (typeof AGE_GROUPS)[number]): string[] | null {
  if (sizeType !== "ROUPA" && sizeType !== "ROUPA_INFANTIL") return null;
  return ROUPA_BY_AGE[ageGroup] ?? null;
}

// Calçado: numeração aproximada de cada faixa (as pontas se cruzam de propósito: pé varia muito).
// Só para encurtar a lista na doação; a importação não recusa número fora da faixa.
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const CALCADO_BY_AGE: Partial<Record<(typeof AGE_GROUPS)[number], string[]>> = {
  BEBE: range(15, 20),
  INFANTIL: range(20, 30),
  INFANTO_JUVENIL: range(29, 35),
  JUVENIL: range(33, 40),
  ADULTO: range(33, 46),
};

export function sizeSuggestionsFor(sizeType: SizeType, ageGroup: (typeof AGE_GROUPS)[number]): string[] {
  const shoes = sizeType === "CALCADO" ? CALCADO_BY_AGE[ageGroup] : undefined;
  return shoes ?? ageSizesFor(sizeType, ageGroup) ?? SIZE_SUGGESTIONS[sizeType];
}

export const MOVEMENT_LABELS = {
  ENTRADA_DOACAO: "Doação",
  ENTRADA_COMPRA: "Compra",
  SAIDA_ENTREGA: "Entrega",
  AJUSTE_CONTAGEM: "Ajuste de contagem",
  DESCARTE: "Descarte",
  SAIDA_DOACAO: "Doado",
  SAIDA_BARRACA: "Para a barraca",
  DEVOLUCAO_BARRACA: "Voltou da barraca",
} as const;

// Por onde a presença da família no evento foi marcada primeiro.
export const ATTENDANCE_VIA_LABELS: Record<string, string> = {
  RECEPCAO: "Recepção (marcar presença)",
  CADASTRO: "Cadastro novo",
  ENTREGA: "Entrega",
  ATENDIMENTO: "Atendimento",
  IMPORTACAO: "Importação de planilha",
};

// Barracas (brindes saem em quantidade, sem registrar cada criança): por enquanto só no Kids.
export const BOOTH_AREAS = ["KIDS"] as const satisfies readonly StockArea[];
export type BoothArea = (typeof BOOTH_AREAS)[number];

export function isBoothArea(area: StockArea): area is BoothArea {
  return (BOOTH_AREAS as readonly string[]).includes(area);
}

type Variant = {
  gender: keyof typeof ITEM_GENDER_LABELS;
  ageGroup: keyof typeof AGE_GROUP_LABELS;
  size: string;
  sizeType?: SizeType; // da categoria; calçado mostra "Nº 37" em vez de "Tam. 37"
};

// Manequim de referência de cada tamanho, por público (ficha de estoque da equipe, nov/2026).
// Aparece junto do tamanho em todas as telas e vai para a ficha em branco. Público sem tabela: só o tamanho.
const ADULT = { P: "36-38", M: "40-42", G: "44-46", GG: "48-50", "PLUS SIZE": "52+" };
export const SIZE_REFERENCES: Partial<Record<`${Variant["gender"]}|${Variant["ageGroup"]}`, Record<string, string>>> = {
  "FEMININO|ADULTO": ADULT,
  "MASCULINO|ADULTO": ADULT, // a equipe usa o mesmo manequim no masculino
  "UNISSEX|ADULTO": ADULT,
  "UNISSEX|JUVENIL": { PP: "12 anos", P: "14 anos", M: "16 anos", G: "17 anos" },
  "UNISSEX|INFANTO_JUVENIL": ages(8, 11),
  "UNISSEX|INFANTIL": ages(2, 7),
  // Bebê: o tamanho é a faixa de meses (a equipe não usa P/M/G).
  "UNISSEX|BEBE": { RN: "0 a 3 meses", "4-8M": "4 a 8 meses", "9-12M": "9 a 12 meses", "13-18M": "13 a 18 meses" },
};

// Infantil e infanto juvenil: o tamanho é a própria idade ("8" = 8 anos).
function ages(from: number, to: number): Record<string, string> {
  return Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), `${from + i} anos`]));
}

export function sizeReference(v: Variant): string | undefined {
  // Peça de menino ou menina usa a tabela do público (sem tabela própria do gênero).
  const table = SIZE_REFERENCES[`${v.gender}|${v.ageGroup}`] ?? SIZE_REFERENCES[`UNISSEX|${v.ageGroup}`];
  return table?.[v.size];
}

// "Feminino · Adulto · Tam. M · Manequim 40-42", "Bebê · Tam. RN · 0 a 3 meses"; sem detalhes, "Único".
// `hide` tira o que a aba do público já diz (na aba "Feminino adulto", basta "Tam. M · Manequim 40-42").
export function describeVariant(v: Variant, hide: { gender?: boolean; ageGroup?: boolean } = {}): string {
  const reference = v.size && sizeReference(v);
  return (
    [
      !hide.gender && v.gender !== "UNISSEX" && ITEM_GENDER_LABELS[v.gender],
      !hide.ageGroup && v.ageGroup !== "TODAS" && AGE_GROUP_LABELS[v.ageGroup],
      v.size && `${v.sizeType === "CALCADO" ? "Nº" : "Tam."} ${v.size}`,
      // "36-38" é manequim; "12 anos" e "0 a 3 meses" já se explicam.
      reference && (/[a-z]/i.test(reference) ? reference : `Manequim ${reference}`),
    ]
      .filter(Boolean)
      .join(" · ") || "Único"
  );
}

// Ordem natural dos tamanhos: meses do bebê, números (idade, manequim, calçado), letras. O resto, alfabético.
const SIZE_ORDER = ["RN", "4-8M", "9-12M", "13-18M"];
const LETTER_ORDER = ["PP", "P", "M", "G", "GG", "XG", "G1", "G2", "G3", "PLUS SIZE"];
function sizeRank(size: string): [number, number, string] {
  if (SIZE_ORDER.includes(size)) return [0, SIZE_ORDER.indexOf(size), ""];
  if (/^\d+$/.test(size)) return [1, Number(size), ""];
  if (LETTER_ORDER.includes(size)) return [2, LETTER_ORDER.indexOf(size), ""];
  return [3, 0, size];
}
export function compareSizes(a: string, b: string): number {
  const [ra, rb] = [sizeRank(a), sizeRank(b)];
  return ra[0] - rb[0] || ra[1] - rb[1] || ra[2].localeCompare(rb[2]);
}

// Abas do estoque por público, na ordem das abas da ficha de estoque. O total de uma categoria só faz
// sentido dentro do público ("Agasalho 53" somando bebê e adulto confundia). `hide` = o que a aba já diz.
export const STOCK_AUDIENCES = [
  { key: "feminino-adulto", label: "Feminino adulto", hide: { gender: true, ageGroup: true } },
  { key: "masculino-adulto", label: "Masculino adulto", hide: { gender: true, ageGroup: true } },
  { key: "adolescente", label: "Adolescente", hide: { ageGroup: true } },
  { key: "infanto-juvenil", label: "Infanto juvenil", hide: { ageGroup: true } },
  { key: "infantil", label: "Infantil", hide: { ageGroup: true } },
  { key: "bebe", label: "Bebê", hide: { ageGroup: true } },
  // Calçado vai numa aba só (todas as idades), separado por gênero: quem procura um par pensa no número.
  { key: "calcados", label: "Calçados", hide: { gender: true } },
  { key: "outros", label: "Outros", hide: {} }, // unissex adulto e "todas as idades" (cama, acessórios...)
] as const;
export type StockAudience = (typeof STOCK_AUDIENCES)[number]["key"];

export function stockAudienceOf(v: Pick<Variant, "gender" | "ageGroup" | "sizeType">): StockAudience {
  if (v.sizeType === "CALCADO") return "calcados";
  switch (v.ageGroup) {
    case "ADULTO":
      return v.gender === "FEMININO" ? "feminino-adulto" : v.gender === "MASCULINO" ? "masculino-adulto" : "outros";
    case "JUVENIL":
      return "adolescente";
    case "INFANTO_JUVENIL":
      return "infanto-juvenil";
    case "INFANTIL":
      return "infantil";
    case "BEBE":
      return "bebe";
    default:
      return "outros";
  }
}

// Saldo separado por público, na ordem das abas; dentro de cada um, categoria, gênero e tamanho em ordem natural.
// Usado pela tela do estoque, pela impressão e pelo relatório/planilha, para os três baterem.
export function groupByAudience<T extends Variant & { categoryName: string }>(lines: T[]) {
  const sorted = lines.toSorted(
    (a, b) =>
      a.categoryName.localeCompare(b.categoryName) || a.gender.localeCompare(b.gender) || compareSizes(a.size, b.size),
  );
  const groups = STOCK_AUDIENCES.map((a) => ({ ...a, lines: sorted.filter((l) => stockAudienceOf(l) === a.key) }));
  return groups.filter((g) => g.lines.length > 0);
}

// Blocos dentro de uma aba: por categoria; nos calçados, por categoria e gênero ("Calçado · Feminino"),
// já com a numeração em ordem (groupByAudience ordena categoria, gênero e tamanho).
export function audienceSections<T extends Variant & { categoryName: string }>(
  audience: { key: StockAudience; lines: T[] },
): [string, T[]][] {
  const key =
    audience.key === "calcados"
      ? (l: T) => `${l.categoryName} · ${ITEM_GENDER_LABELS[l.gender]}`
      : (l: T) => l.categoryName;
  return [...Map.groupBy(audience.lines, key)];
}

// Cor de cada área (tokens em globals.css): a mesma nos cartões e nos gráficos.
export const AREA_COLORS: Record<Area, string> = {
  CADASTRO: "var(--color-area-cadastro)",
  ROUPAS: "var(--color-area-roupas)",
  KIDS: "var(--color-area-kids)",
  CESTAS: "var(--color-area-cestas)",
  SAUDE: "var(--color-area-saude)",
  JURIDICO: "var(--color-area-juridico)",
  BELEZA: "var(--color-area-beleza)",
  SOCIAL: "var(--color-area-social)",
  ACOMPANHAMENTO: "var(--color-area-acompanhamento)",
};

// Programa de cestas: a família é indicada (em avaliação) e o coordenador ativa, pausa ou encerra.
export const ENROLLMENT_STATUSES = ["EM_AVALIACAO", "ATIVA", "PAUSADA", "ENCERRADA"] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const ENROLLMENT_LABELS: Record<EnrollmentStatus, string> = {
  EM_AVALIACAO: "Em avaliação",
  ATIVA: "Ativa",
  PAUSADA: "Pausada",
  ENCERRADA: "Encerrada",
};

export const ENROLLMENT_TONES: Record<EnrollmentStatus, "stone" | "emerald" | "amber" | "red"> = {
  EM_AVALIACAO: "amber",
  ATIVA: "emerald",
  PAUSADA: "stone",
  ENCERRADA: "red",
};

// Mudanças permitidas a partir de cada status (o botão mostra o verbo).
export const ENROLLMENT_TRANSITIONS: Record<EnrollmentStatus, { to: EnrollmentStatus; label: string }[]> = {
  EM_AVALIACAO: [
    { to: "ATIVA", label: "Aprovar" },
    { to: "ENCERRADA", label: "Recusar" },
  ],
  ATIVA: [
    { to: "PAUSADA", label: "Pausar" },
    { to: "ENCERRADA", label: "Encerrar" },
  ],
  PAUSADA: [
    { to: "ATIVA", label: "Reativar" },
    { to: "ENCERRADA", label: "Encerrar" },
  ],
  ENCERRADA: [],
};

// Por que a cesta não pode sair sem liberação do coordenador.
export function basketBlockReason(status: EnrollmentStatus | undefined): string {
  if (status === "EM_AVALIACAO") return "A inscrição no programa de cestas ainda está em avaliação.";
  if (status === "PAUSADA") return "A inscrição no programa de cestas está pausada.";
  return "A família não está inscrita no programa de cestas.";
}
