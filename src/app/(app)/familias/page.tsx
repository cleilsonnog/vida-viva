import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Input, Loading, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { searchFamilies } from "@/lib/data/families";
import { searchSchema } from "@/lib/validations";

export const metadata: Metadata = { title: "Famílias" };

export default function FamiliesPage({ searchParams }: PageProps<"/familias">) {
  return (
    <>
      <PageHeader
        title="Famílias"
        description="Busque por nome, CPF, telefone ou número da ficha."
        actions={<ButtonLink href="/familias/nova">Cadastro rápido</ButtonLink>}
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
  const results = await searchFamilies(q);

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
          <Link href="/familias/nova" className="text-emerald-800 underline">
            Fazer cadastro rápido
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {results.map((f) => (
            <li key={f.id}>
              <Link
                href={`/familias/${f.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-stone-50"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{f.responsibleName ?? "Sem responsável"}</p>
                  <p className="text-sm text-stone-600">
                    Ficha nº {f.code} · {f.members} {f.members === 1 ? "pessoa" : "pessoas"}
                    {f.neighborhood && ` · ${f.neighborhood}`}
                  </p>
                </div>
                {f.status === "RAPIDO" && <Badge tone="amber">Completar cadastro</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
