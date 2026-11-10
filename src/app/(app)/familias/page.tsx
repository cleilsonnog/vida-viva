import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Input, Loading, PageHeader } from "@/components/ui";
import { PresenceControl } from "@/components/presence-control";
import { requireUser } from "@/lib/auth";
import { getPresenceMap } from "@/lib/data/attendance";
import { getActiveEvent } from "@/lib/data/events";
import { searchFamilies } from "@/lib/data/families";
import { searchSchema } from "@/lib/validations";

export const metadata: Metadata = { title: "Famílias" };

export default function FamiliesPage({ searchParams }: PageProps<"/familias">) {
  return (
    <>
      <PageHeader
        title="Famílias"
        description="Busque por nome, CPF, telefone ou número da ficha."
        actions={<ButtonLink href="/familias/nova">Novo cadastro</ButtonLink>}
      />
      <Suspense fallback={<Loading />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/familias">["searchParams"] }) {
  await requireUser();
  const { q } = searchSchema.parse(await searchParams);
  const [results, event] = await Promise.all([searchFamilies(q), getActiveEvent()]);
  // Com evento ativo, a busca vira a recepção: cada família tem o botão de presença.
  const presence = event ? await getPresenceMap(event.id, results.map((f) => f.id)) : null;

  return (
    <>
      <form className="mb-4 flex gap-2" role="search">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Ex.: Maria Silva, 123.456.789-00, 42"
          aria-label="Buscar família"
          autoFocus
        />
        <Button type="submit">Buscar</Button>
      </form>

      {results.length === 0 ? (
        <p className="py-6 text-center text-stone-600">
          Nenhuma família encontrada.{" "}
          <Link href="/familias/nova" className="text-brand-800 underline">
            Fazer cadastro
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {results.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 hover:bg-stone-50">
              {/* No celular a presença desce para a linha de baixo; o nome fica com a largura toda. */}
              <Link href={`/familias/${f.id}`} className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="truncate">{f.responsibleName ?? "Sem responsável"}</span>
                  {f.status === "RAPIDO" && <Badge tone="amber">Ficha incompleta</Badge>}
                </p>
                <p className="text-sm text-stone-600">
                  Ficha nº {f.code} · {f.members} {f.members === 1 ? "pessoa" : "pessoas"}
                  {f.neighborhood && ` · ${f.neighborhood}`}
                </p>
              </Link>
              {presence && (
                <div className="ml-auto">
                  <PresenceControl familyId={f.id} members={f.members} present={presence.get(f.id)} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
