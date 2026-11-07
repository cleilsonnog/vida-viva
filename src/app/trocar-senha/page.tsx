import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PasswordForm } from "@/components/password-form";
import { Card } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Crie sua senha" };

// Primeiro acesso (ou senha resetada pelo admin): fora do menu, só esta tela funciona.
export default function ForcedPasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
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
          <p className="mt-1 text-stone-600">Crie a sua senha para continuar</p>
        </div>
        <Card className="space-y-4">
          <Suspense>
            <Content />
          </Suspense>
        </Card>
      </div>
    </main>
  );
}

async function Content() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.mustChangePassword) redirect("/");
  return (
    <>
      <p className="text-sm text-stone-700">
        Olá, {user.name.split(" ")[0]}! Você entrou com uma senha temporária. Crie uma senha só sua — ninguém mais
        vai saber qual é.
      </p>
      <PasswordForm askCurrent={false} personal={[user.name]} />
    </>
  );
}
