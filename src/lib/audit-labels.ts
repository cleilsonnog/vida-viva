import { AREA_LABELS, type Area } from "./constants";

// Textos da tela de auditoria. Ações e entidades são as que o código grava em audit().

export const AUDIT_ACTIONS: Record<string, string> = {
  LOGIN: "entrou no sistema",
  LOGOUT: "saiu do sistema",
  LOGOUT_ALL: "saiu de todos os aparelhos",
  LOGIN_FAILED: "errou a senha ao entrar",
  CREATE: "criou",
  IMPORT: "importou",
  ANONYMIZE: "apagou os dados pessoais",
  UPDATE: "alterou",
  DELETE: "excluiu",
  ACTIVATE: "ativou",
  DEACTIVATE: "desativou",
  SAIDA_DOACAO: "lançou uma saída \"Doado\"",
  DESCARTE: "lançou um descarte",
  AJUSTE_CONTAGEM: "corrigiu a contagem do estoque",
  SAIDA_BARRACA: "levou brindes para uma barraca",
  DEVOLUCAO_BARRACA: "devolveu brindes de uma barraca ao estoque",
  ASSIGN_RECIPIENT: "informou o destinatário de uma doação avulsa",
  CHANGE_PASSWORD: "trocou a própria senha",
  COPY: "copiou",
  RESET_PASSWORD: "gerou senha temporária",
  ADD_TO_TEAM: "incluiu na equipe da área",
  CHECK_IN: "marcou presença",
  UNDO_CHECK_IN: "desmarcou presença",
  REMOVE_FROM_TEAM: "tirou da equipe da área",
};

export const AUDIT_ENTITIES: Record<string, string> = {
  user: "voluntário",
  event: "evento",
  family: "família",
  person: "pessoa da família",
  follow_up: "acompanhamento",
  category: "categoria do estoque",
  donation_batch: "doação recebida",
  distribution: "entrega",
  distribution_rule: "limite por pessoa",
  stock_movement: "movimento de estoque",
  service: "atendimento",
  booth: "barraca",
  service_type: "serviço",
  basket_enrollment: "inscrição no programa de cestas",
  volunteer_slot: "posto da escala",
  volunteer_assignment: "voluntário na escala",
};

type Entry = { action: string; entity: string; details: unknown; targetUserName: string | null };

// Frase sem o nome de quem fez: "registrou uma entrega em Roupas (loja)".
export function describeAudit(e: Entry): string {
  const d = (e.details ?? {}) as Record<string, unknown>;
  const area = typeof d.area === "string" && Object.hasOwn(AREA_LABELS, d.area) ? AREA_LABELS[d.area as Area] : null;
  const what = AUDIT_ENTITIES[e.entity] ?? e.entity;

  if (["LOGIN", "LOGOUT", "LOGOUT_ALL", "LOGIN_FAILED", "CHANGE_PASSWORD"].includes(e.action)) {
    return e.action === "LOGIN_FAILED" && typeof d.email === "string"
      ? `${AUDIT_ACTIONS.LOGIN_FAILED} (${d.email})`
      : AUDIT_ACTIONS[e.action];
  }
  if (e.action === "RESET_PASSWORD") return `gerou senha temporária para ${e.targetUserName ?? "um voluntário"}`;
  if (e.action === "ADD_TO_TEAM" || e.action === "REMOVE_FROM_TEAM") {
    const who = e.targetUserName ?? "um voluntário";
    return e.action === "ADD_TO_TEAM" ? `incluiu ${who} na equipe${area ? ` de ${area}` : ""}` : `tirou ${who} da equipe${area ? ` de ${area}` : ""}`;
  }
  if (e.entity === "donation_batch" && e.action === "CREATE") {
    const origem = typeof d.import === "string" ? ` pela planilha ${d.import}` : "";
    return `registrou doação de ${d.total ?? "?"} itens${area ? ` em ${area}` : ""}${origem}`;
  }
  if (e.entity === "family" && (e.action === "ANONYMIZE" || e.action === "DELETE") && typeof d.code === "number") {
    return e.action === "ANONYMIZE"
      ? `apagou os dados pessoais da ficha nº ${d.code} (pedido da família)`
      : `excluiu a ficha nº ${d.code} (cadastro por engano)`;
  }
  if (e.entity === "family" && typeof d.churchMember === "boolean") {
    if (e.action === "CREATE") return "cadastrou uma família (membro da igreja)";
    if (e.action === "UPDATE") return d.churchMember ? "marcou uma ficha como membro da igreja" : "marcou uma ficha como visitante";
  }
  if (e.entity === "family" && e.action === "IMPORT") {
    return `importou ${d.criadas ?? "?"} famílias da planilha ${d.arquivo ?? ""}${d.evento ? ` (${d.evento})` : ""}`;
  }
  if (e.entity === "distribution" && e.action === "CREATE") {
    return `registrou uma entrega${area ? ` em ${area}` : ""}${d.override ? " (liberada acima do limite)" : ""}`;
  }
  if (e.entity === "basket_enrollment") {
    if (e.action === "CREATE") return "indicou uma família para o programa de cestas";
    const verbs: Record<string, string> = {
      ATIVA: d.from === "PAUSADA" ? "reativou" : "aprovou",
      PAUSADA: "pausou",
      ENCERRADA: d.from === "EM_AVALIACAO" ? "recusou" : "encerrou",
    };
    if (typeof d.to === "string" && verbs[d.to]) return `${verbs[d.to]} uma inscrição no programa de cestas`;
  }
  if (e.entity === "volunteer_slot" || e.entity === "volunteer_assignment") {
    const where = area ? ` em ${area}` : "";
    const slot = typeof d.slot === "string" ? d.slot : typeof d.name === "string" ? d.name : "";
    if (e.entity === "volunteer_slot" && e.action === "COPY") return `copiou ${d.total ?? ""} postos da escala de outro evento${where}`;
    if (e.entity === "volunteer_slot" && e.action === "UPDATE") return `mudou para ${d.needed} o necessário no posto "${slot}"${where}`;
    if (e.entity === "volunteer_assignment") {
      return `${e.action === "CREATE" ? "escalou alguém no" : "tirou alguém do"} posto "${slot}"${where}`;
    }
    return `${e.action === "CREATE" ? "criou" : "excluiu"} o posto "${slot}" na escala${where}`;
  }
  if (e.entity === "service" && e.action === "CREATE") return `registrou um atendimento${area ? ` de ${area}` : ""}`;
  if (e.entity === "stock_movement") {
    const qty = typeof d.quantity === "number" ? ` (${d.quantity > 0 ? "+" : ""}${d.quantity})` : "";
    return `${AUDIT_ACTIONS[e.action] ?? e.action}${qty}`;
  }
  if (e.action === "CHECK_IN" || e.action === "UNDO_CHECK_IN") {
    const n = typeof d.peopleCount === "number" ? ` (${d.peopleCount} ${d.peopleCount === 1 ? "pessoa" : "pessoas"})` : "";
    return `${e.action === "CHECK_IN" ? "marcou" : "desmarcou"} a presença de uma família${n}`;
  }
  if (e.entity === "user" && e.targetUserName) return `${AUDIT_ACTIONS[e.action] ?? e.action} o voluntário ${e.targetUserName}`;
  if (e.entity === "person" && e.action === "DELETE" && typeof d.fullName === "string") {
    return `removeu ${d.fullName} da família`;
  }
  return `${AUDIT_ACTIONS[e.action] ?? e.action.toLowerCase()} ${e.action === "CREATE" ? "um(a) " : ""}${what}`;
}
