import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

// Áreas da ação. ROUPAS/KIDS/CESTAS usam o estoque; SAUDE/JURIDICO/BELEZA/SOCIAL registram atendimentos.
// ACOMPANHAMENTO (nov/2026): visitas, ligações e situação social, separado do CADASTRO (que só cadastra).
export const areaEnum = pgEnum("area", ["CADASTRO", "ROUPAS", "KIDS", "CESTAS", "SAUDE", "JURIDICO", "BELEZA", "SOCIAL", "ACOMPANHAMENTO"]);
export const areaRoleEnum = pgEnum("area_role", ["COORDENADOR", "VOLUNTARIO"]);

export const registrationStatusEnum = pgEnum("registration_status", [
  "RAPIDO", // feito no dia, só o essencial
  "COMPLETO",
]);
export const incomeRangeEnum = pgEnum("income_range", [
  "SEM_RENDA",
  "ATE_MEIO_SM",
  "MEIO_A_1_SM",
  "1_A_2_SM",
  "ACIMA_2_SM",
  "NAO_INFORMADO",
]);
export const housingEnum = pgEnum("housing", [
  "PROPRIA",
  "ALUGADA",
  "CEDIDA",
  "OCUPACAO",
  "SITUACAO_DE_RUA",
  "OUTRO",
]);
export const genderEnum = pgEnum("gender", ["FEMININO", "MASCULINO"]);
// Como o nascimento foi informado (dez/2026). Vazio = data exata (ou não preenchida em ficha antiga).
// IDADE: só a idade, birth_date é estimada. NAO_SABE: a pessoa não soube informar.
export const birthDateKindEnum = pgEnum("birth_date_kind", ["IDADE", "NAO_SABE"]);
export const relationshipEnum = pgEnum("relationship", [
  "RESPONSAVEL",
  "CONJUGE",
  "FILHO",
  "ENTEADO",
  "NETO",
  "PAI_MAE",
  "IRMAO",
  "OUTRO",
]);
export const followUpTypeEnum = pgEnum("follow_up_type", [
  "VISITA",
  "LIGACAO",
  "ATENDIMENTO",
  "OUTRO",
]);

export const itemGenderEnum = pgEnum("item_gender", ["FEMININO", "MASCULINO", "UNISSEX"]);
// JUVENIL aparece como "Adolescente"; INFANTO_JUVENIL veio com as abas da ficha de estoque (nov/2026).
export const ageGroupEnum = pgEnum("age_group", ["BEBE", "INFANTIL", "INFANTO_JUVENIL", "JUVENIL", "ADULTO", "TODAS"]);
export const sizeTypeEnum = pgEnum("size_type", ["ROUPA", "ROUPA_INFANTIL", "CALCADO", "NENHUM"]);
export const movementTypeEnum = pgEnum("movement_type", [
  "ENTRADA_DOACAO",
  "ENTRADA_COMPRA",
  "SAIDA_ENTREGA",
  "AJUSTE_CONTAGEM",
  "DESCARTE",
  "SAIDA_DOACAO", // saída avulsa; o destinatário pode ser informado depois
  "SAIDA_BARRACA", // brindes levados para uma barraca (Kids), sem registrar quem ganhou
  "DEVOLUCAO_BARRACA", // o que sobrou na barraca e voltou ao estoque
]);
export const enrollmentStatusEnum = pgEnum("enrollment_status", [
  "EM_AVALIACAO",
  "ATIVA",
  "PAUSADA",
  "ENCERRADA",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------------------
// Voluntários e acesso
// ---------------------------------------------------------------------------

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  // Só dígitos, com DDD: para a coordenação acionar o voluntário. Contas antigas ficam sem.
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  isAdmin: boolean("is_admin").notNull().default(false),
  // Sobe ao trocar/resetar a senha: invalida as sessões abertas (ver lib/session.ts).
  sessionVersion: integer("session_version").notNull().default(0),
  active: boolean("active").notNull().default(true),
  // Senha temporária (gerada pelo sistema): troca obrigatória no próximo acesso.
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  ...timestamps,
});

export const userAreas = pgTable(
  "user_areas",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    area: areaEnum("area").notNull(),
    role: areaRoleEnum("role").notNull().default("VOLUNTARIO"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.area] })],
);

// ---------------------------------------------------------------------------
// Eventos (cada edição da ação social, ex.: 12/12/2026)
// ---------------------------------------------------------------------------

export const events = pgTable("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  date: date("date").notNull(),
  // Horário da ação (opcional): a escala usa para achar horários sem ninguém no começo e no fim.
  startTime: time("start_time"),
  endTime: time("end_time"),
  notes: text("notes"),
  active: boolean("active").notNull().default(false),
  ...timestamps,
});

// ---------------------------------------------------------------------------
// Famílias e membros
// ---------------------------------------------------------------------------

export const families = pgTable(
  "families",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Número curto da ficha, para escrever no cartão / QR code.
    code: serial("code").notNull().unique(),
    status: registrationStatusEnum("status").notNull().default("RAPIDO"),
    phone: text("phone"),
    street: text("street"),
    number: text("number"),
    neighborhood: text("neighborhood"),
    city: text("city"),
    reference: text("reference"),
    incomeRange: incomeRangeEnum("income_range").notNull().default("NAO_INFORMADO"),
    housing: housingEnum("housing"),
    governmentBenefits: text("government_benefits"),
    // Notas sociais: visíveis só para CADASTRO e Espaço Social.
    socialNotes: text("social_notes"),
    // Última mudança na situação social (renda, moradia, benefícios, notas): guarda só a mais recente.
    socialUpdatedAt: timestamp("social_updated_at", { withTimezone: true }),
    socialUpdatedBy: uuid("social_updated_by").references(() => users.id),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    consentVersion: text("consent_version"),
    consentCollectedBy: uuid("consent_collected_by").references(() => users.id),
    firstEventId: uuid("first_event_id").references(() => events.id),
    createdBy: uuid("created_by").references(() => users.id),
    // Membro da igreja (dez/2026): separa membros de visitantes nos relatórios. Vazio = visitante.
    // Revela religião (dado sensível, LGPD): só marca quem declarou e autorizou; quem marcou fica gravado.
    churchMemberAt: timestamp("church_member_at", { withTimezone: true }),
    churchMemberBy: uuid("church_member_by").references(() => users.id),
    // Dados pessoais apagados a pedido da família (LGPD): a ficha fica só com números (entregas, presenças).
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true }),
    anonymizedBy: uuid("anonymized_by").references(() => users.id),
    ...timestamps,
  },
  (t) => [index("families_phone_idx").on(t.phone)],
);

// Presença da família no evento (check-in). Uma por família por evento. Vem da recepção ("Marcar
// presença") ou sozinha quando há cadastro, entrega ou atendimento no evento.
export const attendances = pgTable(
  "attendances",
  {
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    // Quantas pessoas da família vieram (opcional; família de uma pessoa já entra com 1).
    peopleCount: integer("people_count"),
    // RECEPCAO | CADASTRO | ENTREGA | ATENDIMENTO: por onde a presença foi marcada primeiro.
    via: text("via").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.familyId, t.eventId] }),
    index("attendances_event_idx").on(t.eventId),
    check("attendances_people_count_range", sql`${t.peopleCount} between 1 and 99`),
  ],
);

export const people = pgTable(
  "people",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    // Nome sem acento e minúsculo, usado na busca.
    searchName: text("search_name").notNull(),
    cpf: text("cpf").unique(),
    // RG (opcional; nov/2026): só letras e números, maiúsculo. Não é único: o mesmo número pode existir em
    // estados diferentes. Mesmo cuidado do CPF: inteiro só o Cadastro vê.
    rg: text("rg"),
    birthDate: date("birth_date"),
    birthDateKind: birthDateKindEnum("birth_date_kind"),
    gender: genderEnum("gender"),
    relationship: relationshipEnum("relationship").notNull().default("OUTRO"),
    isResponsible: boolean("is_responsible").notNull().default(false),
    // Tamanhos: ajudam a separar roupas e prever demanda.
    shirtSize: text("shirt_size"),
    pantsSize: text("pants_size"),
    shoeSize: text("shoe_size"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [
    index("people_family_idx").on(t.familyId),
    index("people_search_name_idx").on(t.searchName),
    index("people_rg_idx").on(t.rg),
    // No máximo um responsável por família.
    uniqueIndex("people_one_responsible_idx").on(t.familyId).where(sql`${t.isResponsible}`),
  ],
);

export const followUps = pgTable(
  "follow_ups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    type: followUpTypeEnum("type").notNull(),
    date: date("date").notNull(),
    notes: text("notes").notNull(),
    nextStep: text("next_step"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamps.createdAt,
  },
  (t) => [index("follow_ups_family_idx").on(t.familyId)],
);

// ---------------------------------------------------------------------------
// Estoque (mesmo motor para ROUPAS, KIDS e CESTAS)
// ---------------------------------------------------------------------------

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    area: areaEnum("area").notNull(),
    name: text("name").notNull(),
    sizeType: sizeTypeEnum("size_type").notNull().default("NENHUM"),
    // Abaixo disso a categoria aparece como "acabando". Nulo = sem alerta.
    minStock: integer("min_stock"),
    active: boolean("active").notNull().default(true),
  },
  (t) => [
    uniqueIndex("categories_area_name_idx").on(t.area, t.name),
    check("categories_min_stock_positive", sql`${t.minStock} is null or ${t.minStock} > 0`),
  ],
);

// Variante controlada no estoque: "Camiseta / Feminino / Adulto / M".
export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id),
    gender: itemGenderEnum("gender").notNull().default("UNISSEX"),
    ageGroup: ageGroupEnum("age_group").notNull().default("TODAS"),
    size: text("size").notNull().default(""),
    active: boolean("active").notNull().default(true),
  },
  (t) => [
    uniqueIndex("items_variant_idx").on(t.categoryId, t.gender, t.ageGroup, t.size),
  ],
);

export const donationBatches = pgTable("donation_batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  area: areaEnum("area").notNull(),
  receivedAt: date("received_at").notNull(),
  donor: text("donor"),
  notes: text("notes"),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  createdAt: timestamps.createdAt,
});

// Entrega para uma pessoa (roupas/brinquedos) ou família (cesta).
export const distributions = pgTable(
  "distributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    area: areaEnum("area").notNull(),
    eventId: uuid("event_id").references(() => events.id),
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id),
    personId: uuid("person_id").references(() => people.id),
    // Só para CESTAS: primeiro dia do mês de referência.
    referenceMonth: date("reference_month"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    // Exceção ao limite liberada por um coordenador.
    overrideBy: uuid("override_by").references(() => users.id),
    overrideReason: text("override_reason"),
    notes: text("notes"),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("distributions_person_event_idx").on(t.personId, t.eventId),
    // Uma cesta por família por mês, garantido pelo banco.
    uniqueIndex("distributions_basket_month_idx")
      .on(t.familyId, t.referenceMonth)
      .where(sql`${t.area} = 'CESTAS'`),
  ],
);

export const distributionLines = pgTable(
  "distribution_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    distributionId: uuid("distribution_id")
      .notNull()
      .references(() => distributions.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    quantity: integer("quantity").notNull(),
  },
  (t) => [check("distribution_lines_quantity_positive", sql`${t.quantity} > 0`)],
);

// Barracas do Kids (pescaria, inflável...): os brindes saem do estoque em quantidade para a barraca,
// sem registrar cada criança. Ficam de um evento para o outro, como as categorias.
export const booths = pgTable(
  "booths",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    area: areaEnum("area").notNull(),
    name: text("name").notNull(),
    active: boolean("active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamps.createdAt,
  },
  (t) => [uniqueIndex("booths_area_name_idx").on(t.area, t.name)],
);

// Contador de crianças por barraca no evento (só o número, sem nomes).
export const boothTallies = pgTable(
  "booth_tallies",
  {
    boothId: uuid("booth_id")
      .notNull()
      .references(() => booths.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    count: integer("count").notNull().default(0),
    updatedAt: timestamps.updatedAt,
  },
  (t) => [primaryKey({ columns: [t.boothId, t.eventId] }), check("booth_tallies_count_not_negative", sql`${t.count} >= 0`)],
);

// O saldo do estoque é a soma destas movimentações. Nunca se edita um saldo.
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    quantity: integer("quantity").notNull(), // + entrada, - saída
    type: movementTypeEnum("type").notNull(),
    eventId: uuid("event_id").references(() => events.id),
    batchId: uuid("batch_id").references(() => donationBatches.id),
    distributionId: uuid("distribution_id").references(() => distributions.id, {
      onDelete: "cascade",
    }),
    // SAIDA_DOACAO para quem não tem ficha (outra instituição, pessoa de fora).
    recipient: text("recipient"),
    // SAIDA_BARRACA / DEVOLUCAO_BARRACA: de qual barraca.
    boothId: uuid("booth_id").references(() => booths.id),
    notes: text("notes"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("stock_movements_item_idx").on(t.itemId),
    index("stock_movements_booth_event_idx").on(t.boothId, t.eventId),
    check("stock_movements_quantity_not_zero", sql`${t.quantity} <> 0`),
  ],
);

// Limite por pessoa num evento. categoryId nulo = limite total da área.
export const distributionRules = pgTable(
  "distribution_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    area: areaEnum("area").notNull(),
    categoryId: uuid("category_id").references(() => categories.id),
    maxPerPerson: integer("max_per_person").notNull(),
  },
  (t) => [
    // Sem duplicar regra, inclusive a de total (categoryId nulo).
    unique("distribution_rules_unique").on(t.eventId, t.area, t.categoryId).nullsNotDistinct(),
    check("distribution_rules_max_positive", sql`${t.maxPerPerson} > 0`),
  ],
);

// ---------------------------------------------------------------------------
// Programa de cestas básicas
// ---------------------------------------------------------------------------

export const basketEnrollments = pgTable(
  "basket_enrollments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    status: enrollmentStatusEnum("status").notNull().default("EM_AVALIACAO"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    reason: text("reason"),
    approvedBy: uuid("approved_by").references(() => users.id),
    ...timestamps,
  },
  (t) => [
    // Uma inscrição em aberto por família.
    uniqueIndex("basket_enrollments_open_idx")
      .on(t.familyId)
      .where(sql`${t.status} <> 'ENCERRADA'`),
  ],
);

// ---------------------------------------------------------------------------
// Atendimentos (Saúde, Jurídico, Espaço Beleza): sem estoque, só o registro
// ---------------------------------------------------------------------------

export const serviceTypes = pgTable(
  "service_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    area: areaEnum("area").notNull(),
    name: text("name").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("service_types_area_name_idx").on(t.area, t.name)],
);

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    area: areaEnum("area").notNull(),
    serviceTypeId: uuid("service_type_id")
      .notNull()
      .references(() => serviceTypes.id),
    eventId: uuid("event_id").references(() => events.id),
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    personId: uuid("person_id").references(() => people.id, { onDelete: "set null" }),
    // Sigilo: só quem é da área vê (saúde é dado sensível pela LGPD).
    notes: text("notes"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("services_family_idx").on(t.familyId),
    index("services_area_created_idx").on(t.area, t.createdAt),
  ],
);

// ---------------------------------------------------------------------------
// Escala de voluntários: postos por setor em cada evento, com quantas pessoas precisam estar
// lá AO MESMO TEMPO. O horário é de cada pessoa escalada (os turnos se revezam ao longo do dia)
// ---------------------------------------------------------------------------

export const volunteerSlots = pgTable(
  "volunteer_slots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    area: areaEnum("area").notNull(),
    name: text("name").notNull(),
    needed: integer("needed").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("volunteer_slots_event_area_name_idx").on(t.eventId, t.area, t.name),
    check("volunteer_slots_needed_positive", sql`${t.needed} > 0`),
  ],
);

// Quem está escalado: um voluntário com login ou só nome e telefone (quem vem ajudar sem conta),
// com o horário dele no posto (sem horário = o dia todo). A mesma pessoa pode voltar ao posto
// em outro horário (ex.: manhã e fim da tarde); horários que se sobrepõem são barrados na action.
export const volunteerAssignments = pgTable(
  "volunteer_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => volunteerSlots.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name"),
    phone: text("phone"),
    startTime: time("start_time"),
    endTime: time("end_time"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("volunteer_assignments_slot_idx").on(t.slotId),
    check("volunteer_assignments_who", sql`${t.userId} is not null or ${t.name} is not null`),
    check(
      "volunteer_assignments_time_range",
      sql`(${t.startTime} is null and ${t.endTime} is null) or (${t.startTime} is not null and ${t.endTime} > ${t.startTime})`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Rate limit (login, senha, importação): contador por chave numa janela de tempo.
// A chave é um hash (e-mail e IP não ficam gravados em claro).
// ---------------------------------------------------------------------------

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

// ---------------------------------------------------------------------------
// Pesquisa de satisfação: anônima (nada liga a resposta a uma família ou pessoa). As opções ficam em
// src/lib/survey.ts como texto, para mudar rótulos sem migration. Todas opcionais: a pessoa pode pular.
// ---------------------------------------------------------------------------

export const surveyResponses = pgTable(
  "survey_responses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    heardFrom: text("heard_from"),
    ageRange: text("age_range"),
    rating: integer("rating"),
    helped: text("helped").array().notNull().default(sql`'{}'::text[]`),
    wait: text("wait"),
    wouldReturn: text("would_return"),
    wouldRecommend: text("would_recommend"),
    // Frequenta igreja (SURVEY_CHURCH); só existe aqui, na pesquisa anônima.
    church: text("church"),
    impact: text("impact"),
    // Quem aplicou (voluntário), não quem respondeu.
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("survey_responses_event_idx").on(t.eventId),
    check("survey_responses_rating_check", sql`${t.rating} between 1 and 5`),
  ],
);

// ---------------------------------------------------------------------------
// Auditoria (LGPD): quem fez o quê
// ---------------------------------------------------------------------------

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details"),
    createdAt: timestamps.createdAt,
  },
  (t) => [index("audit_logs_entity_idx").on(t.entity, t.entityId)],
);

// ---------------------------------------------------------------------------
// Relações (para db.query)
// ---------------------------------------------------------------------------

export const usersRelations = relations(users, ({ many }) => ({
  areas: many(userAreas),
}));

export const userAreasRelations = relations(userAreas, ({ one }) => ({
  user: one(users, { fields: [userAreas.userId], references: [users.id] }),
}));

export const familiesRelations = relations(families, ({ many, one }) => ({
  socialUpdater: one(users, { fields: [families.socialUpdatedBy], references: [users.id] }),
  people: many(people),
  followUps: many(followUps),
  enrollments: many(basketEnrollments),
}));

export const peopleRelations = relations(people, ({ one }) => ({
  family: one(families, { fields: [people.familyId], references: [families.id] }),
}));

export const followUpsRelations = relations(followUps, ({ one }) => ({
  family: one(families, { fields: [followUps.familyId], references: [families.id] }),
  user: one(users, { fields: [followUps.userId], references: [users.id] }),
}));

export const basketEnrollmentsRelations = relations(basketEnrollments, ({ one }) => ({
  family: one(families, { fields: [basketEnrollments.familyId], references: [families.id] }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  items: many(items),
}));

export const itemsRelations = relations(items, ({ one }) => ({
  category: one(categories, { fields: [items.categoryId], references: [categories.id] }),
}));
