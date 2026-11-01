// Rótulos em português para os enums do banco. Mantém as telas consistentes.

export const AREAS = ["CADASTRO", "ROUPAS", "KIDS", "CESTAS"] as const;
export type Area = (typeof AREAS)[number];

export const AREA_LABELS: Record<Area, string> = {
  CADASTRO: "Cadastro e acompanhamento",
  ROUPAS: "Roupas (loja)",
  KIDS: "Espaço Kids",
  CESTAS: "Cestas básicas",
};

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
