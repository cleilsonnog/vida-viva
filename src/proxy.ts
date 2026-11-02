import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

// Checagem otimista: sem sessão válida, vai para o login.
// A permissão por área é verificada de novo em cada página e action.
// Não tira ninguém do /login: um cookie com assinatura válida pode estar revogado
// (senha trocada), e só a página, que consulta o banco, sabe. Senão vira vai-e-volta.
export async function proxy(request: NextRequest) {
  const isLogin = request.nextUrl.pathname === "/login";
  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (!session && !isLogin) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|webmanifest)$).*)"],
};
