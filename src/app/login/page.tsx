import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Image
            src="/brand/semeando-familia.png"
            alt="Igreja Semeando Família"
            width={634}
            height={226}
            priority
            className="mx-auto h-auto w-full max-w-72"
          />
          <h1 className="mt-4 text-2xl font-semibold text-brand-800">Vida Viva</h1>
          <p className="mt-1 text-stone-600">Ação Social · Igreja Semeando Família</p>
        </div>
        <Card>
          <LoginForm />
        </Card>
        <p className="mt-4 text-center text-sm text-stone-500">
          Sem acesso? Fale com a coordenação da ação.
        </p>
      </div>
    </main>
  );
}

// Já entrou (e a sessão ainda vale no banco)? Vai direto para o sistema.
async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/trocar-senha" : "/");
  return null;
}
