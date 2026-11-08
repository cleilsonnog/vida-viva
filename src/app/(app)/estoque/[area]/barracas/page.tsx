import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { isCoordinator, requireArea } from "@/lib/auth";
import { AREA_LABELS, isBoothArea, parseStockArea } from "@/lib/constants";
import { getBoothSummary, listBooths } from "@/lib/data/booths";
import { getActiveEvent } from "@/lib/data/events";
import { createBooth, setBoothActive } from "./actions";
import { BoothForm } from "./booth-form";

export const metadata: Metadata = { title: "Barracas" };

export default function BoothsPage(props: PageProps<"/estoque/[area]/barracas">) {
  return (
    <Suspense fallback={<Loading />}>
      <Booths {...props} />
    </Suspense>
  );
}

const OK_MESSAGES: Record<string, string> = {
  saida: "Saída registrada: os brindes já saíram do estoque.",
  devolucao: "Devolução registrada: o que sobrou voltou ao estoque.",
};

async function Booths({ params, searchParams }: PageProps<"/estoque/[area]/barracas">) {
  const [{ area: slug }, query] = await Promise.all([params, searchParams]);
  const area = parseStockArea(slug);
  if (!area || !isBoothArea(area)) notFound();
  const user = await requireArea(area);
  const coordinator = isCoordinator(user, area);
  const event = await getActiveEvent();
  const [summary, all] = await Promise.all([
    event ? getBoothSummary(area, event.id) : Promise.resolve([]),
    coordinator ? listBooths(area, { includeInactive: true }) : Promise.resolve([]),
  ]);
  const ok = typeof query.ok === "string" && Object.hasOwn(OK_MESSAGES, query.ok) ? OK_MESSAGES[query.ok] : null;
  const totals = summary.reduce(
    (t, b) => ({ sent: t.sent + b.sent, back: t.back + b.back, given: t.given + b.given, children: t.children + b.children }),
    { sent: 0, back: 0, given: 0, children: 0 },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Barracas — ${AREA_LABELS[area]}`}
        description="Os brindes saem do estoque em quantidade para cada barraca; no fim, o que sobrou volta. Ninguém precisa registrar cada criança."
        actions={
          <ButtonLink href={`/estoque/${slug}`} variant="secondary">
            Voltar ao estoque
          </ButtonLink>
        }
      />

      {ok && (
        <p role="status" className="rounded-lg bg-brand-50 px-4 py-3 text-brand-900">
          {ok}
        </p>
      )}

      {!event ? (
        <Card>
          <p className="text-stone-700">
            Sem evento ativo. Saídas, devoluções e o contador ficam ligados ao evento do dia: peça ao administrador para ativá-lo.
          </p>
        </Card>
      ) : summary.length === 0 ? (
        <Card>
          <p className="text-stone-700">
            Nenhuma barraca ainda.{coordinator ? " Crie as barracas abaixo (pescaria, inflável...)." : " Peça a um coordenador para criar."}
          </p>
        </Card>
      ) : (
        <section className="space-y-3">
          <p className="text-sm text-stone-600">
            {event.name}: {totals.given} brindes distribuídos · {totals.children} crianças no contador
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {summary.map((b) => (
              <li key={b.id}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-lg font-medium">{b.name}</h2>
                    {!b.active && <Badge>Desativada</Badge>}
                  </div>
                  <dl className="grid grid-cols-4 gap-2 text-center text-sm">
                    <Stat label="Saíram" value={b.sent} />
                    <Stat label="Voltaram" value={b.back} />
                    <Stat label="Distribuídos" value={b.given} strong />
                    <Stat label="Crianças" value={b.children} />
                  </dl>
                  {b.active && (
                    <div className="flex flex-wrap gap-2">
                      <ButtonLink href={`/estoque/${slug}/barracas/${b.id}/contador`} variant="accent">
                        Contador
                      </ButtonLink>
                      <ButtonLink href={`/estoque/${slug}/barracas/${b.id}/saida`} variant="secondary">
                        Levar brindes
                      </ButtonLink>
                      {b.given > 0 && (
                        <ButtonLink href={`/estoque/${slug}/barracas/${b.id}/devolucao`} variant="secondary">
                          Devolver sobra
                        </ButtonLink>
                      )}
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {coordinator && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Gerenciar barracas</h2>
          <Card>
            <BoothForm action={createBooth.bind(null, area)} />
          </Card>
          {all.length > 0 && (
            <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
              {all.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <p className="font-medium">
                    {b.name} {!b.active && <Badge>Desativada</Badge>}
                  </p>
                  <form action={setBoothActive.bind(null, area, b.id, !b.active)}>
                    <Button type="submit" variant="secondary">
                      {b.active ? "Desativar" : "Reativar"}
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="rounded-lg bg-stone-50 px-1 py-2">
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className={`text-lg tabular-nums ${strong ? "font-semibold text-brand-800" : ""}`}>{value}</dd>
    </div>
  );
}
