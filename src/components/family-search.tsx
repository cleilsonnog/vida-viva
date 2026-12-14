import Link from "next/link";
import { Badge, Button, Input } from "@/components/ui";
import { searchFamilies } from "@/lib/data/families";

// Busca de família usada na entrega e na doação avulsa. O link leva `familia=<id>`.
export async function FamilySearch({ q, href }: { q: string; href: (familyId: string) => string }) {
  const results = q ? await searchFamilies(q) : [];
  return (
    <>
      <form className="flex gap-2" role="search">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Nome, CPF, telefone ou nº da ficha"
          aria-label="Buscar família"
          autoFocus
        />
        <Button type="submit">Buscar</Button>
      </form>
      {q && results.length === 0 && (
        <p className="py-6 text-center text-stone-600">
          Nenhuma família encontrada.{" "}
          <Link href="/familias/nova" className="text-brand-800 underline">
            Fazer cadastro
          </Link>
        </p>
      )}
      {results.length > 0 && (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {results.map((f) => (
            <li key={f.id}>
              <Link href={href(f.id)} className="block px-4 py-3 hover:bg-stone-50">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {f.responsibleName ?? "Sem responsável"}
                  {f.churchMember && <Badge tone="sky">Membro</Badge>}
                </p>
                <p className="text-sm text-stone-600">
                  Ficha nº {f.code} · {f.members} {f.members === 1 ? "pessoa" : "pessoas"}
                  {f.neighborhood && ` · ${f.neighborhood}`}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
