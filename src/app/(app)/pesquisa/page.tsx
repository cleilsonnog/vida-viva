import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink, Loading, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getActiveEvent } from "@/lib/data/events";
import { SurveyForm } from "./survey-form";

export const metadata: Metadata = { title: "Pesquisa de satisfação" };

export default function SurveyPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Survey />
    </Suspense>
  );
}

async function Survey() {
  const [, event] = await Promise.all([requireUser(), getActiveEvent()]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title="Pesquisa de satisfação"
        description="Anônima: não pergunte nome nem CPF. Leia as perguntas e toque na resposta; pode pular a que a pessoa não quiser responder."
        actions={
          <ButtonLink href="/imprimir/pesquisa" variant="secondary">
            Imprimir folha
          </ButtonLink>
        }
      />
      {!event && (
        <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-amber-900">
          Nenhum evento ativo: as respostas ficam sem evento e só aparecem no relatório em &quot;Sem evento&quot;.
        </p>
      )}
      <SurveyForm />
    </div>
  );
}
