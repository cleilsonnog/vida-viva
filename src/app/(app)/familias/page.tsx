import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Card, Input, Loading, PageHeader } from "@/components/ui";
import { PresenceControl } from "@/components/presence-control";
import { requireUser } from "@/lib/auth";
import { getPresenceMap } from "@/lib/data/attendance";
import { getActiveEvent, getEvent } from "@/lib/data/events";
import { EVENT_FAMILIES_PAGE, listEventFamilies, searchFamilies } from "@/lib/data/families";
import { formatDate, isUuid } from "@/lib/text";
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
  const query = await searchParams;
  const { q } = searchSchema.parse(query);
  const eventId = isUuid(query.evento) ? query.evento : null;
  const filterEvent = eventId ? await getEvent(eventId) : null;
  const onlyCheck = query.conferir === "1";
  const page = Math.max(1, Number.parseInt(typeof query.pagina === "string" ? query.pagina : "", 10) || 1);

  const [listing, found, event] = await Promise.all([
    filterEvent ? listEventFamilies(filterEvent.id, { q, onlyCheck, page }) : null,
    filterEvent ? null : searchFamilies(q),
    getActiveEvent(),
  ]);
  const results = listing?.rows ?? found ?? [];
  // Com evento ativo, a busca vira a recepção: cada família tem o botão de presença.
  const presence = event ? await getPresenceMap(event.id, results.map((f) => f.id)) : null;

  // Links da lista do evento mantendo os outros filtros.
  const link = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams();
    const merged = { evento: filterEvent?.id ?? null, q: q || null, conferir: onlyCheck ? "1" : null, ...changes };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    return `/familias?${params}`;
  };
  const pages = listing ? Math.max(1, Math.ceil(listing.total / EVENT_FAMILIES_PAGE)) : 1;

  // Depois de "Excluir ficha" (admin): confirma qual número saiu.
  const deleted = typeof query.excluida === "string" && /^\d{1,7}$/.test(query.excluida) ? query.excluida : null;

  return (
    <>
      {deleted && (
        <p role="status" className="mb-4 rounded-lg bg-brand-50 px-4 py-3 text-brand-900">
          Ficha nº {deleted} excluída. O número não será usado de novo.
        </p>
      )}
      {filterEvent && listing && (
        <Card className="mb-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium">
                Presentes em {filterEvent.name} · {formatDate(filterEvent.date)}
              </p>
              <p className="text-sm text-stone-600">
                {listing.present} {listing.present === 1 ? "família" : "famílias"}
                {listing.toCheck > 0 && ` · ${listing.toCheck} para conferir`}
              </p>
            </div>
            <ButtonLink href="/familias" variant="secondary">
              Tirar filtro
            </ButtonLink>
          </div>
          <nav aria-label="Filtro" className="flex flex-wrap gap-2">
            {[
              { label: "Todas", value: null, active: !onlyCheck },
              { label: `Para conferir (${listing.toCheck})`, value: "1", active: onlyCheck },
            ].map((t) => (
              <Link
                key={t.label}
                href={link({ conferir: t.value, pagina: null })}
                aria-current={t.active ? "page" : undefined}
                className={`min-h-11 rounded-full px-4 py-2 text-sm ring-1 ${
                  t.active ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-stone-800 ring-stone-300 hover:bg-stone-50"
                }`}
              >
                {t.label}
              </Link>
            ))}
          </nav>
          {onlyCheck && (
            <p className="text-sm text-stone-600">
              Abra a ficha, confira com a família e corrija os dados. Depois, em &quot;Editar&quot; na pessoa, apague a linha
              &quot;CONFERIR&quot; das observações.
            </p>
          )}
        </Card>
      )}

      <form className="mb-4 flex gap-2" role="search">
        {filterEvent && <input type="hidden" name="evento" value={filterEvent.id} />}
        {filterEvent && onlyCheck && <input type="hidden" name="conferir" value="1" />}
        <Input
          name="q"
          defaultValue={q}
          placeholder="Ex.: Maria Silva, 123.456.789-00, 42"
          aria-label="Buscar família"
          autoFocus={!filterEvent}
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
                  {f.needsCheck && <Badge tone="red">Conferir</Badge>}
                  {f.churchMember && <Badge tone="sky">Membro</Badge>}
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

      {pages > 1 && (
        <nav aria-label="Páginas" className="mt-4 flex items-center justify-between gap-2">
          {page > 1 ? (
            <ButtonLink href={link({ pagina: String(page - 1) })} variant="secondary">
              Anterior
            </ButtonLink>
          ) : (
            <span />
          )}
          <span className="text-sm text-stone-600">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <ButtonLink href={link({ pagina: String(page + 1) })} variant="secondary">
              Próxima
            </ButtonLink>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
