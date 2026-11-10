import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/print-button";
import { ButtonLink, Loading } from "@/components/ui";
import { coordinatedAreas, requireUser } from "@/lib/auth";
import { getActiveEvent } from "@/lib/data/events";
import { formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Imprimir cadastro de voluntários" };

const ROWS = 12;

// Folha em branco para anotar voluntários no papel e cadastrar depois no sistema.
// Fora do layout com menu; folha deitada para caber as colunas.
export default function PrintVolunteersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PrintVolunteers />
    </Suspense>
  );
}

async function PrintVolunteers() {
  const user = await requireUser();
  // Só quem cadastra voluntário: admin e coordenadores (Minha equipe).
  if (!user.isAdmin && coordinatedAreas(user).length === 0) redirect("/sem-acesso");
  const event = await getActiveEvent();
  const back = user.isAdmin ? "/voluntarios" : "/equipe";

  return (
    <div className="mx-auto w-full max-w-6xl bg-white p-6 text-stone-900 print:max-w-none print:p-0">
      <style>{"@page { size: A4 landscape; margin: 12mm; }"}</style>
      <div className="mb-6 flex flex-wrap gap-2 print:hidden">
        <PrintButton />
        <ButtonLink href={back} variant="secondary">
          Voltar
        </ButtonLink>
      </div>

      <header className="mb-3 flex items-start justify-between gap-4 border-b-2 border-stone-800 pb-3">
        <div>
          <p className="text-sm uppercase tracking-wide text-stone-600">Vida Viva</p>
          <h1 className="text-2xl font-bold">Cadastro de voluntários</h1>
          <p className="text-sm">
            {event ? `${event.name.replace(/\s*\(demo\)$/, "")} · ${formatDate(event.date)}` : "Data: ____/____/______"}
            {" · "}Responsável: ______________________________
          </p>
        </div>
        <Image src="/brand/semeando-familia.png" alt="Igreja Semeando Família" width={634} height={226} className="h-auto w-36" />
      </header>

      <p className="mb-3 text-xs text-stone-600">
        <strong>Sem e-mail:</strong> deixe o e-mail em branco — o login será <em>nome.sobrenome</em>, anote-o no lugar
        do e-mail depois de cadastrar. <strong>Função:</strong> área e se é voluntário ou coordenador.{" "}
        <strong>Senha temporária:</strong> anote a que o sistema mostrar ao salvar; no primeiro acesso a pessoa cria a
        dela.
      </p>

      <table className="w-full table-fixed border-collapse text-sm">
        <colgroup>
          <col className="w-8" />
          <col className="w-[24%]" />
          <col className="w-[24%]" />
          <col className="w-[14%]" />
          <col className="w-[18%]" />
          <col />
        </colgroup>
        <thead>
          <tr className="border-b-2 border-stone-800 text-left">
            <th className="py-1.5 pr-2">Nº</th>
            <th className="py-1.5 pr-2">Nome completo</th>
            <th className="py-1.5 pr-2">E-mail (ou login)</th>
            <th className="py-1.5 pr-2">Telefone</th>
            <th className="py-1.5 pr-2">Função</th>
            <th className="py-1.5">Senha temporária</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: ROWS }, (_, i) => (
            <tr key={i} className="h-11 border-b border-stone-400">
              <td className="pr-2 text-stone-500 tabular-nums">{i + 1}</td>
              <td className="border-l border-stone-300" />
              <td className="border-l border-stone-300" />
              <td className="border-l border-stone-300" />
              <td className="border-l border-stone-300" />
              <td className="border-l border-stone-300" />
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-3 text-xs text-stone-500">
        Esta folha tem dados pessoais e senhas: depois de cadastrar e entregar as senhas, guarde com a coordenação ou
        destrua (LGPD).
      </p>
    </div>
  );
}
