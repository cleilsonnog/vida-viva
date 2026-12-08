import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";

const COOKIE_NAME = "vv_session";
// O dia de ação inteiro, de quem entra cedo (ou na véspera, para testar) até o fim da tarde. Com 12 h,
// a sessão vencia no meio do evento e o voluntário perdia o que estava digitando ao salvar.
const SESSION_HOURS = 18;

// `v` = users.session_version no login. Trocar/resetar a senha (ou "sair de todos os aparelhos")
// sobe a versão e derruba os cookies antigos, que de outro modo valeriam até expirar.
type SessionPayload = { userId: string; v: number };

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET ausente ou curto (mínimo 32 caracteres).");
  }
  return new TextEncoder().encode(secret);
}

export async function createSession(userId: string, version: number) {
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);
  const token = await new SignJWT({ userId, v: version } satisfies SessionPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(secretKey());

  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function readSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function verifySessionToken(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify<SessionPayload>(token, secretKey(), {
      algorithms: ["HS256"],
    });
    // Cookie de antes da versão (sem `v`) não vale: obriga a entrar de novo.
    return payload.userId && typeof payload.v === "number" ? { userId: payload.userId, v: payload.v } : null;
  } catch {
    return null;
  }
}

export async function deleteSession() {
  (await cookies()).delete(COOKIE_NAME);
}

export const SESSION_COOKIE = COOKIE_NAME;
