import "server-only";
import { createHash } from "node:crypto";
import { eq, lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

// Contador no Postgres: na Vercel cada requisição pode cair numa instância diferente,
// então memória local não serve. A chave é um hash (sem e-mail ou IP em claro).
const hashKey = (key: string) => createHash("sha256").update(key).digest("base64url");

export type RateLimit = { limit: number; windowSeconds: number };

export const LIMITS = {
  // Erros de login por e-mail: protege a senha de cada conta (inclusive a temporária).
  loginEmail: { limit: 5, windowSeconds: 15 * 60 },
  // Erros de login por IP: no dia, ~40 voluntários saem pelo mesmo IP do Wi-Fi da igreja e, na abertura,
  // erram senha temporária e login. Com 30, os erros de todos somados travavam o login de todo mundo
  // por 15 min. A força bruta já é contida pelo limite por e-mail e pelo firewall da Vercel (60/min por IP).
  loginIp: { limit: 150, windowSeconds: 15 * 60 },
  // Senha atual errada em "Alterar minha senha".
  passwordCheck: { limit: 5, windowSeconds: 15 * 60 },
  // Operações pesadas por usuário.
  import: { limit: 20, windowSeconds: 10 * 60 },
  reportDownload: { limit: 30, windowSeconds: 60 },
} satisfies Record<string, RateLimit>;

// Já passou do limite? Não conta nada (use `hit` para contar).
export async function isLimited(key: string, { limit }: RateLimit): Promise<{ limited: boolean; retryAfter: number }> {
  const [row] = await db
    .select({ count: rateLimits.count, resetAt: rateLimits.resetAt })
    .from(rateLimits)
    .where(eq(rateLimits.key, hashKey(key)));
  if (!row || row.resetAt <= new Date() || row.count < limit) return { limited: false, retryAfter: 0 };
  return { limited: true, retryAfter: Math.ceil((row.resetAt.getTime() - Date.now()) / 1000) };
}

// Conta uma ocorrência e diz se ainda está dentro do limite (atômico: um único upsert).
export async function hit(key: string, { limit, windowSeconds }: RateLimit) {
  const window = sql`now() + make_interval(secs => ${windowSeconds})`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key: hashKey(key), count: 1, resetAt: window })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetAt} <= now() then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} <= now() then ${window} else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });
  // Limpeza de vez em quando, para a tabela não crescer.
  if (Math.random() < 0.02) await db.delete(rateLimits).where(lt(rateLimits.resetAt, new Date()));
  return {
    ok: row.count <= limit,
    retryAfter: Math.max(0, Math.ceil((row.resetAt.getTime() - Date.now()) / 1000)),
  };
}

export async function clearLimit(key: string) {
  await db.delete(rateLimits).where(eq(rateLimits.key, hashKey(key)));
}

// IP de quem chamou. Na Vercel o x-forwarded-for é reescrito pela borda (não dá para forjar).
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

export function waitMessage(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Muitas tentativas. Tente de novo em ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`;
}
