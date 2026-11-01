import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-semibold text-emerald-800">Vida Viva</h1>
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
