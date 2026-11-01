import * as z from "zod";
import {
  AREA_ROLES,
  AREAS,
  FOLLOW_UP_TYPES,
  GENDERS,
  HOUSING,
  INCOME_RANGES,
  RELATIONSHIPS,
} from "./constants";
import { isValidCpf, onlyDigits } from "./text";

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
  .refine((v) => !v || v <= new Date().toISOString().slice(0, 10), "Data no futuro");

const cpf = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? onlyDigits(v) : null))
  .refine((v) => !v || isValidCpf(v), "CPF inválido");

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

export const loginSchema = z.object({
  email: z.email("E-mail inválido").trim().toLowerCase(),
  password: z.string().min(1, "Informe a senha"),
});

export const personSchema = z.object({
  fullName,
  cpf,
  birthDate: optionalDate,
  gender: optionalEnum(GENDERS),
  relationship: z.enum(RELATIONSHIPS).default("OUTRO"),
  shirtSize: optionalText(10),
  pantsSize: optionalText(10),
  shoeSize: optionalText(10),
  notes: optionalText(500),
});
export type PersonInput = z.infer<typeof personSchema>;

// Membro no cadastro rápido: só o necessário para a loja e o Kids.
export const quickMemberSchema = personSchema.pick({
  fullName: true,
  birthDate: true,
  gender: true,
  relationship: true,
});

export const quickRegistrationSchema = z.object({
  responsible: personSchema.pick({ fullName: true, cpf: true, birthDate: true, gender: true }),
  phone,
  neighborhood: optionalText(80),
  consent: z.literal(true, { error: "É preciso registrar o consentimento" }),
  members: z.array(quickMemberSchema).max(20, "Máximo de 20 membros"),
});
export type QuickRegistrationInput = z.infer<typeof quickRegistrationSchema>;

export const familySchema = z.object({
  phone,
  street: optionalText(120),
  number: optionalText(20),
  neighborhood: optionalText(80),
  city: optionalText(80),
  reference: optionalText(200),
  incomeRange: z.enum(INCOME_RANGES).default("NAO_INFORMADO"),
  housing: optionalEnum(HOUSING),
  governmentBenefits: optionalText(200),
  socialNotes: optionalText(2000),
  markComplete: checkbox,
});
export type FamilyInput = z.infer<typeof familySchema>;

export const followUpSchema = z.object({
  type: z.enum(FOLLOW_UP_TYPES),
  date: z.iso.date("Data inválida"),
  notes: z.string().trim().min(3, "Descreva o acompanhamento").max(2000),
  nextStep: optionalText(500),
});

export const userSchema = z.object({
  name: fullName,
  email: z.email("E-mail inválido").trim().toLowerCase(),
  password: z.string().min(8, "A senha precisa de pelo menos 8 caracteres").max(72),
  isAdmin: checkbox,
  areas: z.array(z.object({ area: z.enum(AREAS), role: z.enum(AREA_ROLES) })),
});

export const userUpdateSchema = userSchema.extend({
  password: z
    .string()
    .max(72)
    .refine((v) => v === "" || v.length >= 8, "A senha precisa de pelo menos 8 caracteres"),
  active: checkbox,
});

export const eventSchema = z.object({
  name: z.string().trim().min(3, "Nome muito curto").max(120),
  date: z.iso.date("Data inválida"),
  notes: optionalText(1000),
});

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
