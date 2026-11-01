import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { isCoordinator, requireArea } from "@/lib/auth";
import { AREA_LABELS, parseServiceArea } from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { countServicesByType, listRecentServices } from "@/lib/data/services";

export const metadata: Metadata = { title: "Atendimentos" };

export default function ServicesPage(props: PageProps<"/atendimentos/[area]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Services {...props} />
    </Suspense>
  );
}

async function Services({ params }: PageProps<"/atendimentos/[area]">) {
  const { area: slug } = await params;
  const area = parseServiceArea(slug);
  if (!area) notFound();
  const user = await requireArea(area);
  const event = await getActiveEvent();
  const [counts, recent] = await Promise.all([countServicesByType(area, event?.id ?? null), listRecentServices(area)]);
  const today = counts.reduce((s, c) => s + c.today, 0);
  const inEvent = counts.reduce((s, c) => s + c.event, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={AREA_LABELS[area]}
        description="Registre cada pessoa atendida. As observações só aparecem para quem é desta área."
        actions={
          <>
            <ButtonLink href={`/atendimentos/${slug}/novo`}>Registrar atendimento</ButtonLink>
            {isCoordinator(user, area) && (
              <ButtonLink href={`/atendimentos/${slug}/tipos`} variant="secondary">
                Serviços
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <p className="text-sm text-stone-600">Atendimentos hoje</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{today}</p>
        </Card>
        <Card>
          <p className="text-sm text-stone-600">No evento ativo</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{event ? inEvent : "—"}</p>
          {!event && <p className="text-xs text-stone-500">Nenhum evento ativo</p>}
        </Card>
      </div>

      {counts.length > 0 && (
        <Card className="p-0 sm:p-0">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-stone-600">
              <tr>
                <th className="px-4 py-2 font-medium">Serviço</th>
                <th className="px-4 py-2 text-right font-medium">Hoje</th>
                <th className="px-4 py-2 text-right font-medium">No evento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {counts.map((c) => (
                <tr key={c.typeName}>
                  <td className="px-4 py-2">{c.typeName}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.today}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{event ? c.event : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <section>
        <h2 className="mb-3 text-lg font-medium">Últimos atendimentos</h2>
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {recent.length === 0 && <li className="px-4 py-3 text-stone-600">Nenhum atendimento registrado.</li>}
          {recent.map((s) => (
            <li key={s.id} className="space-y-1 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  {s.personName ?? "Pessoa removida"} · <span className="font-normal text-stone-700">{s.typeName}</span>
                </p>
                <Link href={`/familias/${s.familyId}`} className="text-sm text-brand-800 underline">
                  ficha nº {s.familyCode}
                </Link>
              </div>
              <p className="text-sm text-stone-600">
                {s.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {s.userName}
              </p>
              {s.notes && <p className="whitespace-pre-line text-sm text-stone-800">{s.notes}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
