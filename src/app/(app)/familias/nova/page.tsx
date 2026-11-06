import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, PageHeader } from "@/components/ui";
import { hasArea, requireUser } from "@/lib/auth";
import { RegistrationForm } from "./registration-form";

export const metadata: Metadata = { title: "Cadastro" };

export default function RegistrationPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Registration />
    </Suspense>
  );
}

async function Registration() {
  const user = await requireUser();
  const canComplete = hasArea(user, "CADASTRO");

  return (
    <>
      <PageHeader
        title="Cadastro"
        description={
          canComplete
            ? "Escolha o rápido para atender hoje ou o completo para já preencher a ficha toda."
            : "O essencial para atender hoje. A equipe de cadastro completa a ficha depois."
        }
      />
      <RegistrationForm canComplete={canComplete} />
    </>
  );
}
