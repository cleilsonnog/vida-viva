// Pesquisa de satisfação: anônima (sem nome, CPF ou ficha), feita pelos voluntários no meio do público.
// As respostas ficam como texto no banco (validadas aqui), então mudar um rótulo não pede migration;
// trocar uma CHAVE deixa as respostas antigas com a chave velha (o relatório mostra a chave crua).

export const SURVEY_HEARD_FROM = {
  IGREJA: "Igreja",
  AMIGO: "Amigo ou vizinho",
  REDES: "WhatsApp ou redes sociais",
  ESCOLA_SAUDE: "Escola ou posto de saúde",
  JA_PARTICIPOU: "Já participei antes",
  OUTRO: "Outro",
} as const;

export const SURVEY_AGE = {
  ATE_17: "Até 17",
  "18_29": "18 a 29",
  "30_44": "30 a 44",
  "45_59": "45 a 59",
  "60_MAIS": "60 ou mais",
} as const;

export const SURVEY_RATING = {
  "1": "Muito ruim",
  "2": "Ruim",
  "3": "Regular",
  "4": "Bom",
  "5": "Ótimo",
} as const;

// Carinhas da nota (só enfeite: o rótulo vai junto, nunca só o emoji).
export const SURVEY_RATING_FACES = { "1": "😞", "2": "🙁", "3": "😐", "4": "🙂", "5": "😄" } as const;

export const SURVEY_HELPED = {
  ROUPAS: "Roupas",
  KIDS: "Kids",
  CESTAS: "Cestas",
  SAUDE: "Saúde",
  JURIDICO: "Jurídico",
  BELEZA: "Espaço Beleza",
  SOCIAL: "Espaço Social",
} as const;

export const SURVEY_WAIT = { RAPIDA: "Rápida", NORMAL: "Normal", DEMORADA: "Demorada" } as const;

export const SURVEY_YES_NO = { SIM: "Sim", TALVEZ: "Talvez", NAO: "Não" } as const;

// Religião é dado sensível (LGPD), por isso só aqui, na pesquisa anônima, e sempre com "Prefiro não responder".
// Na ficha da família a igreja NÃO é guardada.
export const SURVEY_CHURCH = {
  EVANGELICA: "Evangélica",
  CATOLICA: "Católica",
  OUTRA: "Outra",
  NAO: "Não frequento",
  NAO_INFORMA: "Prefiro não responder",
} as const;

type Keys<T> = [keyof T & string, ...(keyof T & string)[]];
export const keysOf = <T extends Record<string, string>>(o: T) => Object.keys(o) as Keys<T>;
