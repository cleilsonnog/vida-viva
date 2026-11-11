import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { PrintButton } from "@/components/print-button";
import { ButtonLink, Loading } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getActiveEvent } from "@/lib/data/events";
import {
  SURVEY_AGE,
  SURVEY_CHURCH,
  SURVEY_HEARD_FROM,
  SURVEY_HELPED,
  SURVEY_RATING,
  SURVEY_WAIT,
  SURVEY_YES_NO,
} from "@/lib/survey";
import { formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Imprimir pesquisa" };

// Pesquisa no papel (dia sem internet ou celular sem bateria): mesmas perguntas e ordem da tela,
// com as opções vindas de lib/survey.ts. Duas por folha A4; depois alguém digita em /pesquisa.
export default function PrintSurveyPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PrintSurvey />
    </Suspense>
  );
}

async function PrintSurvey() {
  const [, event] = await Promise.all([requireUser(), getActiveEvent()]);
  const eventLine = event ? `${event.name.replace(/\s*\(demo\)$/, "")} · ${formatDate(event.date)}` : null;

  return (
    <div className="mx-auto w-full max-w-3xl bg-white p-6 text-stone-900 print:max-w-none print:p-0">
      <style>{"@page { size: A4 portrait; margin: 8mm 10mm; }"}</style>
      <div className="mb-6 space-y-2 print:hidden">
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          <ButtonLink href="/pesquisa" variant="secondary">
            Voltar
          </ButtonLink>
        </div>
        <p className="text-sm text-stone-600">
          Duas pesquisas por folha: imprima quantas cópias precisar e corte na linha pontilhada. Depois, digite cada uma em
          &quot;Pesquisa&quot; com o evento ainda ativo.
        </p>
      </div>

      <SurveySheet eventLine={eventLine} />
      <div className="my-3 border-t-2 border-dashed border-stone-400 print:my-[3mm]" aria-hidden />
      <SurveySheet eventLine={eventLine} />
    </div>
  );
}

// Uma pesquisa: cabe em meia folha A4 (por isso a letra pequena e as opções na mesma linha).
function SurveySheet({ eventLine }: { eventLine: string | null }) {
  const ratings = Object.fromEntries(Object.entries(SURVEY_RATING).map(([k, v]) => [k, `${k} ${v}`]));
  return (
    <section className="break-inside-avoid text-[13px] leading-snug">
      <header className="mb-1.5 flex items-center justify-between gap-4 border-b-2 border-stone-800 pb-1">
        <div>
          <h1 className="text-[16px] font-bold">Pesquisa de satisfação · Vida Viva</h1>
          <p className="text-[11px] text-stone-600">
            {eventLine ?? "Evento: ______________________ Data: ___/___/_____"} · Anônima: não escreva nome nem CPF. Todas
            as perguntas são opcionais.
          </p>
        </div>
        <Image src="/brand/semeando-familia.png" alt="Igreja Semeando Família" width={634} height={226} className="h-auto w-24" />
      </header>

      <ol className="space-y-1.5">
        <Question n={1} title="Como ficou sabendo do projeto?" options={SURVEY_HEARD_FROM} />
        <Question n={2} title="Qual a sua idade?" options={SURVEY_AGE} />
        <Question n={3} title="De 1 a 5, como está sendo o dia hoje?" options={ratings} />
        <Question n={4} title="O que mais te ajudou hoje? (pode marcar mais de um)" options={SURVEY_HELPED} />
        <Question n={5} title="A espera foi..." options={SURVEY_WAIT} />
        <Question n={6} title="Voltaria numa próxima ação?" options={SURVEY_YES_NO} />
        <Question n={7} title="Recomendaria para amigos ou família?" options={SURVEY_YES_NO} />
        <Question n={8} title="Você frequenta alguma igreja?" options={SURVEY_CHURCH} />
        <li>
          <p className="font-semibold">9. Em poucas palavras, o que este projeto trouxe para sua vida?</p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[7mm] border-b border-stone-400" />
          ))}
        </li>
      </ol>
      <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-stone-500">
        Aplicada por: ____________________ · Digitada no sistema
        <span className="inline-block size-[3mm] border border-stone-500" aria-hidden />
      </p>
    </section>
  );
}

function Question({ n, title, options }: { n: number; title: string; options: Record<string, string> }) {
  return (
    <li>
      <p className="font-semibold">
        {n}. {title}
      </p>
      <p className="flex flex-wrap gap-x-4 gap-y-0.5">
        {Object.values(options).map((label) => (
          <span key={label} className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="inline-block size-[3.6mm] border border-stone-700" aria-hidden />
            {label}
          </span>
        ))}
      </p>
    </li>
  );
}
