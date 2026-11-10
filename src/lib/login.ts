import { normalizeName } from "./text";

// Voluntário sem e-mail: o login vira "nome.sobrenome@vidaviva.local". O sistema nunca manda
// e-mail (a senha temporária aparece na tela), então o endereço não precisa existir.
export const INTERNAL_EMAIL_DOMAIN = "vidaviva.local";

const PARTICLES = new Set(["da", "de", "do", "das", "dos", "e"]);

// "José da Silva Júnior" -> "jose.junior"; só letras, para digitar fácil no celular.
export function loginBaseFor(name: string): string {
  const parts = normalizeName(name)
    .replace(/[^a-z ]/g, "")
    .split(" ")
    .filter((p) => p && !PARTICLES.has(p));
  if (!parts.length) return "";
  return parts.length === 1 ? parts[0] : `${parts[0]}.${parts[parts.length - 1]}`;
}

// No login a pessoa pode digitar só "joao.silva": completa com o domínio interno.
export function loginToEmail(value: string): string {
  const v = value.trim().toLowerCase();
  return v && !v.includes("@") ? `${v}@${INTERNAL_EMAIL_DOMAIN}` : v;
}

export function isInternalEmail(email: string): boolean {
  return email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`);
}
