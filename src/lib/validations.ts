import * as z from "zod";
import { BENEFIT_KEYS } from "@/lib/benefits";
import { checkPassword } from "@/lib/password-policy";
import {
  keysOf,
  SURVEY_AGE,
  SURVEY_CHURCH,
  SURVEY_HEARD_FROM,
  SURVEY_HELPED,
  SURVEY_RATING,
  SURVEY_WAIT,
  SURVEY_YES_NO,
} from "@/lib/survey";
import {
  AGE_GROUPS,
  AREA_ROLES,
  AREAS,
  BIRTH_DATE_KINDS,
  FOLLOW_UP_TYPES,
  GENDERS,
  HOUSING,
  INCOME_RANGES,
  ITEM_GENDERS,
  RELATIONSHIPS,
  SIZE_TYPES,
} from "./constants";
import { ageFrom, estimateBirthDate, isValidCpf, normalizeRg, onlyDigits, todayIso } from "./text";

// Mensagens padrão do Zod em português.
z.config(z.locales.ptBR());

// Campos de formulário chegam como "" quando vazios: viram null.
const optionalText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres`)
    .nullish()
    .transform((v) => v || null);

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.enum(values), z.literal("")])
    .nullish()
    .transform((v) => (v ? (v as T[number]) : null));

const optionalDate = z
  .union([z.iso.date({ error: "Data inválida" }), z.literal("")])
  .nullish()
  .transform((v) => v || null)
  .refine((v) => !v || v <= todayIso(), "Data no futuro");

// Nascimento (dez/2026): data, só a idade ou "não sabe" (a mãe que não sabe a data do filho, o filho da amiga).
// O formulário manda os três campos; a action grava só birthDate + birthDateKind (resolveBirth).
const age = z.preprocess(
  (v) => (v === "" || v == null ? null : Number(v)),
  z.number({ error: "Idade inválida" }).int("Idade em anos, sem vírgula").min(0, "Idade inválida").max(120, "Idade inválida").nullable(),
);
const birthFields = {
  birthDate: optionalDate,
  birthDateKind: optionalEnum(BIRTH_DATE_KINDS),
  age,
};
type BirthInput = { birthDate: string | null; birthDateKind: (typeof BIRTH_DATE_KINDS)[number] | null; age: number | null };

const MISSING_BIRTH = "Informe a data de nascimento (ou a idade, ou marque “Não sabe”)";

// `required`: pessoa nova precisa de uma das três respostas; "só a idade" sempre pede a idade.
function checkBirth(p: BirthInput, ctx: z.RefinementCtx, path: PropertyKey[], required: boolean) {
  if (p.birthDateKind === "IDADE" && p.age === null) {
    ctx.addIssue({ code: "custom", path: [...path, "age"], message: "Informe a idade" });
  } else if (required && !p.birthDateKind && !p.birthDate) {
    ctx.addIssue({ code: "custom", path: [...path, "birthDate"], message: MISSING_BIRTH });
  }
}

// O que vai para o banco: só a idade vira data estimada (mantém a já gravada se a idade não mudou, para
// salvar de novo não mexer no "aniversário"); "não sabe" fica sem data.
export function resolveBirth<T extends BirthInput>({ age, ...p }: T): Omit<T, "age"> {
  if (p.birthDateKind === "NAO_SABE") return { ...p, birthDate: null };
  if (p.birthDateKind === "IDADE") {
    const keep = p.birthDate && ageFrom(p.birthDate) === age;
    return { ...p, birthDate: keep ? p.birthDate : estimateBirthDate(age!) };
  }
  return { ...p, birthDateKind: null };
}

const requiredText = (label: string, max: number) =>
  z
    .string({ error: `Informe ${label}` })
    .trim()
    .min(2, `Informe ${label}`)
    .max(max, `Máximo de ${max} caracteres`);

const cpf = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? onlyDigits(v) : null))
  .refine((v) => !v || isValidCpf(v), "CPF inválido");

// RG opcional: aceita pontos, traço, o X do fim e a sigla do estado na frente (MG-12.345.678); guarda normalizado.
const rg = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? normalizeRg(v) : null))
  .refine((v) => !v || /^([A-Z]{2})?[0-9][0-9A-Z]{3,13}$/.test(v), "RG inválido");

const phone = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? onlyDigits(v) : null))
  .refine((v) => !v || v.length === 10 || v.length === 11, "Telefone com DDD (10 ou 11 dígitos)");

const fullName = z
  .string({ error: "Informe o nome" })
  .trim()
  .min(3, "Nome muito curto")
  .max(120, "Nome muito longo");

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("")])
  .nullish()
  .transform((v) => v === "on" || v === "true");

const optionalTime = z
  .union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido"), z.literal("")])
  .nullish()
  .transform((v) => v || null);

// Horário opcional, mas início e fim vêm juntos e o fim é depois do início.
function checkTimeRange(v: { startTime: string | null; endTime: string | null }, ctx: z.RefinementCtx) {
  if (v.startTime && !v.endTime) ctx.addIssue({ code: "custom", path: ["endTime"], message: "Informe até que horas" });
  if (!v.startTime && v.endTime) ctx.addIssue({ code: "custom", path: ["startTime"], message: "Informe a partir de que horas" });
  if (v.startTime && v.endTime && v.endTime <= v.startTime) {
    ctx.addIssue({ code: "custom", path: ["endTime"], message: "O fim precisa ser depois do início" });
  }
}

// Benefícios: caixas marcadas (uma ou várias, o FormData manda string ou lista) + "Outro" livre.
// A action junta tudo com joinBenefits antes de gravar.
const benefitFields = {
  benefits: z.preprocess(
    (v) => (v == null || v === "" ? [] : Array.isArray(v) ? v : [v]),
    z.array(z.enum(BENEFIT_KEYS)),
  ),
  benefitsOther: optionalText(120),
};

export const loginSchema = z.object({
  email: z.email("E-mail ou login inválido").trim().toLowerCase(),
  password: z.string().min(1, "Informe a senha").max(200, "Senha muito longa"),
});

export const personSchema = z.object({
  fullName,
  cpf,
  rg,
  ...birthFields,
  gender: optionalEnum(GENDERS),
  relationship: z.enum(RELATIONSHIPS).default("OUTRO"),
  shirtSize: optionalText(10),
  pantsSize: optionalText(10),
  shoeSize: optionalText(10),
  notes: optionalText(500),
});
export type PersonInput = z.infer<typeof personSchema>;

// Editar quem já existe: nascimento opcional (fichas antigas), mas "só a idade" pede a idade.
export const editPersonSchema = personSchema
  .superRefine((v, ctx) => checkBirth(v, ctx, [], false))
  .transform(resolveBirth);

export const REGISTRATION_MODES = ["RAPIDO", "COMPLETO"] as const;

const sizes = { shirtSize: true, pantsSize: true, shoeSize: true } as const;

// Nascimento e gênero obrigatórios para toda pessoa nova (cadastro e "Adicionar pessoa"). Na edição de quem
// já existe continuam opcionais (fichas antigas/importadas não têm e precisam poder ser corrigidas).
// O nascimento é conferido no fim (checkBirth): data, só a idade ou "não sabe" valem.
const requiredPersonFields = {
  gender: z.enum(GENDERS, { error: "Escolha o gênero" }),
};
const birth = { birthDate: true, birthDateKind: true, age: true } as const;

// Pessoa nova adicionada pela ficha.
export const newPersonSchema = personSchema
  .extend(requiredPersonFields)
  .superRefine((v, ctx) => checkBirth(v, ctx, [], true))
  .transform(resolveBirth);

// Pessoa no cadastro. CPF de membro e tamanhos só valem no modo completo (a action descarta no rápido).
export const registrationMemberSchema = personSchema
  .pick({ fullName: true, cpf: true, rg: true, relationship: true, ...birth, ...sizes })
  .extend(requiredPersonFields);

// Um schema para os dois modos: os campos da ficha completa são todos opcionais.
export const registrationSchema = z.object({
  mode: z.enum(REGISTRATION_MODES).default("RAPIDO"),
  // Responsável: nome, nascimento, gênero e bairro obrigatórios; CPF e telefone opcionais.
  responsible: personSchema.pick({ fullName: true, cpf: true, rg: true, ...birth, ...sizes }).extend(requiredPersonFields),
  phone,
  neighborhood: requiredText("o bairro", 80),
  street: optionalText(120),
  number: optionalText(20),
  city: optionalText(80),
  reference: optionalText(200),
  // Situação social não entra no cadastro: é do Acompanhamento e do Espaço Social.
  consent: z.literal(true, { error: "É preciso registrar o consentimento" }),
  // Membro da igreja: só a equipe de Cadastro marca (a action ignora para os outros).
  churchMember: checkbox,
  members: z.array(registrationMemberSchema).max(20, "Máximo de 20 membros"),
})
  // Nascimento de todos, nos dois modos: data, só a idade ou "não sabe".
  .superRefine((v, ctx) => {
    checkBirth(v.responsible, ctx, ["responsible"], true);
    v.members.forEach((m, i) => checkBirth(m, ctx, ["members", i], true));
  })
  // Cadastro completo: endereço obrigatório (só o ponto de referência é opcional).
  .superRefine((v, ctx) => {
    if (v.mode !== "COMPLETO") return;
    const missing = [
      ["street", "Informe a rua"],
      ["number", "Informe o número (sem número: S/N)"],
      ["city", "Informe a cidade"],
    ] as const;
    for (const [field, message] of missing) if (!v[field]) ctx.addIssue({ code: "custom", path: [field], message });
  })
  .transform((v) => ({ ...v, responsible: resolveBirth(v.responsible), members: v.members.map(resolveBirth) }));
export type RegistrationInput = z.infer<typeof registrationSchema>;

// Situação social: editada pelo Acompanhamento (ficha) e no atendimento do Espaço Social.
export const socialSchema = z.object({
  incomeRange: z.enum(INCOME_RANGES).default("NAO_INFORMADO"),
  housing: optionalEnum(HOUSING),
  ...benefitFields,
  socialNotes: optionalText(2000),
});
export type SocialInput = z.infer<typeof socialSchema>;

// Pessoa da casa na "Editar ficha" (só quem já existe: incluir e remover continuam na ficha).
export const familyPersonSchema = personSchema
  .pick({ fullName: true, cpf: true, rg: true, gender: true, relationship: true, ...birth, ...sizes })
  .extend({ id: z.uuid() });

// "Editar ficha" (Cadastro): contato, endereço e as pessoas da casa, como no cadastro completo.
// Tudo opcional para não travar fichas antigas; ao marcar "cadastro completo", exige o mesmo do cadastro completo.
export const familySchema = z
  .object({
    phone,
    street: optionalText(120),
    number: optionalText(20),
    neighborhood: optionalText(80),
    city: optionalText(80),
    reference: optionalText(200),
    markComplete: checkbox,
    churchMember: checkbox,
    people: z.array(familyPersonSchema).max(30).default([]),
  })
  .superRefine((v, ctx) => {
    // "Só a idade" sempre pede a idade; data (ou idade, ou "não sabe") só ao marcar o cadastro como completo.
    v.people.forEach((p, i) => checkBirth(p, ctx, ["people", i], v.markComplete));
    if (!v.markComplete) return;
    const required = [
      ["neighborhood", "Informe o bairro"],
      ["street", "Informe a rua"],
      ["number", "Informe o número (sem número: S/N)"],
      ["city", "Informe a cidade"],
    ] as const;
    for (const [field, message] of required) if (!v[field]) ctx.addIssue({ code: "custom", path: [field], message });
    v.people.forEach((p, i) => {
      if (!p.gender) ctx.addIssue({ code: "custom", path: ["people", i, "gender"], message: "Escolha o gênero" });
    });
  })
  .transform((v) => ({ ...v, people: v.people.map(resolveBirth) }));
export type FamilyInput = z.infer<typeof familySchema>;

export const followUpSchema = z.object({
  type: z.enum(FOLLOW_UP_TYPES),
  date: z.iso.date("Data inválida"),
  notes: z.string().trim().min(3, "Descreva o acompanhamento").max(2000),
  nextStep: optionalText(500),
});

export const enrollmentSchema = z.object({
  reason: optionalText(500),
});

// Voluntário novo precisa de telefone (a coordenação aciona). Na edição pode ficar vazio: contas antigas não têm.
const requiredPhone = phone.refine((v) => !!v, "Informe o telefone com DDD");

// A senha não vem do formulário: o sistema gera uma temporária (ver lib/password.ts).
export const userSchema = z.object({
  name: fullName,
  email: z.email("E-mail inválido").trim().toLowerCase(),
  phone: requiredPhone,
  isAdmin: checkbox,
  areas: z.array(z.object({ area: z.enum(AREAS), role: z.enum(AREA_ROLES) })),
});

// Coordenador incluindo alguém na equipe: nome, e-mail e telefone (sempre como voluntário da área dele).
export const teamMemberSchema = z.object({
  name: fullName,
  email: z.email("E-mail inválido").trim().toLowerCase(),
  phone: requiredPhone,
});

// Check-in: quantas pessoas da família vieram (em branco = não informado).
export const checkInSchema = z.object({
  familyId: z.uuid(),
  peopleCount: z.union([z.null(), z.number().int("Use número inteiro").min(1, "Mínimo 1").max(99, "No máximo 99")]),
});

export const userUpdateSchema = userSchema.extend({
  phone,
  active: checkbox,
});

// Troca de senha pelo próprio voluntário. A atual só não é pedida na troca obrigatória
// do primeiro acesso (quem chega lá acabou de entrar com a temporária).
export const passwordChangeSchema = z
  .object({
    current: z.string().max(72).optional(),
    // Regra completa em lib/password-policy.ts; o nome e o e-mail da pessoa a action confere depois.
    next: z.string().superRefine((v, ctx) => {
      const r = checkPassword(v);
      if (!r.ok) ctx.addIssue({ code: "custom", message: r.reason });
    }),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "As senhas não conferem" })
  .refine((v) => !v.current || v.current !== v.next, { path: ["next"], message: "Use uma senha diferente da atual" });

export const eventSchema = z
  .object({
    name: z.string().trim().min(3, "Nome muito curto").max(120),
    date: z.iso.date("Data inválida"),
    startTime: optionalTime,
    endTime: optionalTime,
    notes: optionalText(1000),
  })
  .superRefine(checkTimeRange);

// Data e horário de um evento já criado (a data de um evento importado pode chegar provisória).
export const eventHoursSchema = z
  .object({ date: z.iso.date("Data inválida"), startTime: optionalTime, endTime: optionalTime })
  .superRefine(checkTimeRange);

export const minStockSchema = z.object({
  minStock: z
    .union([z.literal(""), z.coerce.number().int("Use número inteiro").min(1, "Mínimo 1").max(100000)])
    .transform((v) => (v === "" ? null : v)),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(60),
  sizeType: z.enum(SIZE_TYPES),
});

export const donationLineSchema = z.object({
  categoryId: z.uuid("Escolha a categoria"),
  gender: z.enum(ITEM_GENDERS).default("UNISSEX"),
  ageGroup: z.enum(AGE_GROUPS).default("TODAS"),
  size: z.string().trim().toUpperCase().max(10, "Tamanho muito longo").default(""),
  quantity: z.coerce
    .number({ error: "Informe a quantidade" })
    .int("Use número inteiro")
    .min(1, "Mínimo 1")
    .max(5000, "Quantidade muito alta"),
});

export const donationSchema = z.object({
  receivedAt: z.iso
    .date("Data inválida")
    .refine((v) => v <= todayIso(), "Data no futuro"),
  donor: optionalText(120),
  notes: optionalText(500),
  lines: z.array(donationLineSchema).min(1, "Inclua pelo menos um item").max(100),
});
export type DonationInput = z.infer<typeof donationSchema>;

// Planilha confirmada na prévia: mesmas regras da doação, com mais linhas.
export const stockImportSchema = donationSchema.extend({
  fileName: z.string().trim().min(1).max(200),
  lines: z.array(donationLineSchema).min(1, "Nenhum item para importar").max(2000),
});

export const adjustmentSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("DESCARTE"),
    quantity: z.coerce.number({ error: "Informe a quantidade" }).int("Use número inteiro").min(1, "Mínimo 1"),
    notes: z.string().trim().min(3, "Explique o motivo").max(300),
  }),
  z.object({
    type: z.literal("AJUSTE_CONTAGEM"),
    // Quantidade contada na prateleira; o sistema lança a diferença.
    counted: z.coerce.number({ error: "Informe a contagem" }).int("Use número inteiro").min(0, "Mínimo 0"),
    notes: z.string().trim().min(3, "Explique o motivo").max(300),
  }),
  z.object({
    type: z.literal("SAIDA_DOACAO"),
    quantity: z.coerce.number({ error: "Informe a quantidade" }).int("Use número inteiro").min(1, "Mínimo 1"),
    // Vazio = destinatário pendente, informado depois.
    recipient: optionalText(120),
    notes: optionalText(300),
  }),
]);

// Destinatário de uma doação avulsa: família com ficha ou nome livre.
export const recipientSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("FAMILIA"),
    personId: z.union([z.uuid(), z.literal("")]).nullish().transform((v) => v || null),
  }),
  z.object({
    mode: z.literal("NOME"),
    recipient: z.string().trim().min(2, "Informe quem recebeu").max(120),
  }),
]);

export const deliverySchema = z.object({
  personId: z.union([z.uuid(), z.literal("")]).nullish().transform((v) => v || null),
  notes: optionalText(300),
  override: checkbox,
  overrideReason: optionalText(300),
  lines: z
    .array(
      z.object({
        itemId: z.uuid("Escolha o item"),
        quantity: z.coerce
          .number({ error: "Informe a quantidade" })
          .int("Use número inteiro")
          .min(1, "Mínimo 1")
          .max(100, "Quantidade muito alta"),
      }),
    )
    .min(1, "Inclua pelo menos um item")
    .max(50),
});

export const ruleSchema = z.object({
  categoryId: z.union([z.uuid(), z.literal("")]).transform((v) => v || null),
  maxPerPerson: z.coerce
    .number({ error: "Informe o limite" })
    .int("Use número inteiro")
    .min(1, "Mínimo 1")
    .max(100),
});

export const boothSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da barraca").max(60, "Máximo de 60 caracteres"),
});

// Saída para a barraca e devolução: uma quantidade por variante; linha em branco ou 0 é ignorada.
export const boothLinesSchema = z.object({
  lines: z.preprocess(
    (v) =>
      (Array.isArray(v) ? v : []).filter(
        (l): l is Record<string, unknown> => !!l && typeof l === "object" && !["", "0", undefined].includes((l as { quantity?: string }).quantity),
      ),
    z
      .array(
        z.object({
          itemId: z.uuid(),
          quantity: z.coerce.number({ error: "Informe a quantidade" }).int("Use número inteiro").min(1, "Mínimo 1").max(10000, "Quantidade alta demais"),
        }),
      )
      .min(1, "Informe a quantidade de pelo menos um item")
      .max(500),
  ),
});
export type BoothLinesInput = z.infer<typeof boothLinesSchema>;

export const serviceSchema = z.object({
  personId: z.uuid("Escolha quem foi atendido"),
  // Vários serviços na mesma pessoa (dez/2026: corte + barba, sobrancelha + manicure): um atendimento por serviço.
  serviceTypeIds: z.preprocess(
    (v) => (v == null || v === "" ? [] : Array.isArray(v) ? [...new Set(v)] : [v]),
    z.array(z.uuid("Serviço inválido")).min(1, "Escolha pelo menos um serviço").max(10, "Serviços demais"),
  ),
  notes: optionalText(2000),
  // Só no Espaço Social, com o tipo "Indicação ao programa de cestas": vai para quem avalia.
  basketReason: optionalText(500),
});

export const serviceTypeSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(80),
});

// Escala de voluntários.
const needed = z.coerce
  .number({ error: "Informe quantos precisa" })
  .int("Use número inteiro")
  .min(1, "Mínimo 1")
  .max(500, "Quantidade muito alta");

export const slotSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome ao posto").max(80, "Nome muito longo"),
  needed,
});

export const slotNeededSchema = z.object({ needed });

// Escala alguém com login (userId) ou só pelo nome, para quem vem ajudar sem conta.
// Sem horário, a pessoa fica no posto o dia todo.
export const assignmentSchema = z
  .object({
    userId: z.union([z.uuid(), z.literal("")]).nullish().transform((v) => v || null),
    name: optionalText(120),
    phone,
    startTime: optionalTime,
    endTime: optionalTime,
  })
  .refine((v) => v.userId || (v.name && v.name.length >= 3), {
    path: ["name"],
    message: "Escolha um voluntário ou escreva o nome",
  })
  .superRefine(checkTimeRange);

export const searchSchema = z.object({
  q: z.string().trim().max(100).catch(""),
});

export type FieldErrors = Record<string, string[] | undefined>;
export type FormState = { errors?: FieldErrors; message?: string; ok?: boolean } | undefined;

export function fieldErrors(error: z.ZodError): FieldErrors {
  // Caminhos aninhados viram "responsible.fullName", "members.0.fullName".
  const result: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    (result[key] ??= []).push(issue.message);
  }
  return result;
}

// Pesquisa de satisfação: tudo opcional (a pessoa pode pular perguntas), mas não salva resposta vazia.
const surveyChoice = <T extends Record<string, string>>(o: T) =>
  z
    .union([z.enum(keysOf(o)), z.literal("")])
    .nullish()
    .transform((v) => v || null);

export const surveySchema = z
  .object({
    heardFrom: surveyChoice(SURVEY_HEARD_FROM),
    ageRange: surveyChoice(SURVEY_AGE),
    rating: surveyChoice(SURVEY_RATING).transform((v) => (v ? Number(v) : null)),
    helped: z.preprocess(
      (v) => (v == null || v === "" ? [] : Array.isArray(v) ? v : [v]),
      z.array(z.enum(keysOf(SURVEY_HELPED))),
    ),
    wait: surveyChoice(SURVEY_WAIT),
    wouldReturn: surveyChoice(SURVEY_YES_NO),
    wouldRecommend: surveyChoice(SURVEY_YES_NO),
    church: surveyChoice(SURVEY_CHURCH),
    impact: optionalText(500),
  })
  .refine(
    (v) => Object.values(v).some((x) => (Array.isArray(x) ? x.length > 0 : x !== null)),
    "Nenhuma pergunta respondida.",
  );
