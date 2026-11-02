import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { ButtonLink, Loading } from "@/components/ui";
import { hasArea, isCoordinator, requireUser } from "@/lib/auth";
import { AREA_LABELS, AREAS, areaSlug, parseArea } from "@/lib/constants";
import { listSchedule, summarize } from "@/lib/data/schedule";
import { formatDate, formatPhone, formatTimeRange } from "@/lib/text";
import { resolveEvent } from "../../(app)/escala/shared";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Imprimir escala" };

// Escala no papel: fica na mesa de cada setor no dia, sem precisar abrir o sistema.
// Fora do layout com menu; cada setor começa numa folha nova.
export default function PrintSchedulePage(props: PageProps<"/imprimir/escala">) {
  return (
    <Suspense fallback={<Loading />}>
      <PrintSchedule {...props} />
    </Suspense>
  );
}

async function PrintSchedule({ searchParams }: PageProps<"/imprimir/escala">) {
  const [query, user] = await Promise.all([searchParams, requireUser()]);
  const { event } = await resolveEvent(query.evento);
  const requested = typeof query.area === "string" ? parseArea(query.area) : null;
  const areas = (requested ? [requested] : [...AREAS]).filter((a) => hasArea(user, a));
  const slots = event ? await listSchedule(event.id, areas) : [];
  // Telefone é dado pessoal: só sai no papel se o coordenador pedir.
  const withPhones = query.telefones === "1";

  const params = new URLSearchParams();
  if (event) params.set("evento", event.id);
  if (requested) params.set("area", areaSlug(requested));
  const back = `/escala${requested ? `/${areaSlug(requested)}` : ""}${event ? `?evento=${event.id}` : ""}`;
  const togglePhones = new URLSearchParams(params);
  if (!withPhones) togglePhones.set("telefones", "1");
  const canShowPhones = areas.some((a) => isCoordinator(user, a));
  const printedAt = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

  return (
    <div className="mx-auto w-full max-w-4xl bg-white p-6 text-stone-900 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap gap-2 print:hidden">
        <PrintButton />
        <ButtonLink href={back} variant="secondary">
          Voltar
        </ButtonLink>
        {canShowPhones && (
          <ButtonLink href={`/imprimir/escala?${togglePhones}`} variant="secondary">
            {withPhones ? "Sem telefones" : "Com telefones"}
          </ButtonLink>
        )}
      </div>

      {!event ? (
        <p>Nenhum evento cadastrado.</p>
      ) : (
        areas
          .filter((area) => slots.some((s) => s.area === area))
          .map((area, i) => {
            // No papel, em ordem de horário (dia todo primeiro).
            const mine = slots
              .filter((s) => s.area === area)
              .sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? "") || a.name.localeCompare(b.name));
            const sum = summarize(mine);
            const phones = withPhones && isCoordinator(user, area);
            return (
              <section key={area} className={i > 0 ? "mt-10 break-before-page print:mt-0" : ""}>
                <header className="mb-4 flex items-start justify-between gap-4 border-b-2 border-stone-800 pb-3">
                  <div>
                    <p className="text-sm uppercase tracking-wide text-stone-600">Escala de voluntários</p>
                    <h1 className="text-2xl font-bold">{AREA_LABELS[area]}</h1>
                    <p className="text-sm">
                      {event.name.replace(/\s*\(demo\)$/, "")} · {formatDate(event.date)} · {sum.have} de {sum.needed}{" "}
                      escalados
                    </p>
                  </div>
                  <Image src="/brand/semeando-familia.png" alt="Igreja Semeando Família" width={634} height={226} className="h-auto w-36" />
                </header>
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-stone-400 text-left">
                      <th className="w-28 py-1 pr-2">Horário</th>
                      <th className="w-48 py-1 pr-2">Posto</th>
                      <th className="py-1">Voluntários</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mine.map((s) => (
                      <tr key={s.id} className="break-inside-avoid border-b border-stone-300 align-top">
                        <td className="py-2 pr-2 font-semibold tabular-nums">{formatTimeRange(s.startTime, s.endTime)}</td>
                        <td className="py-2 pr-2">
                          {s.name}
                          <span className="block text-xs text-stone-600">
                            {s.people.length} de {s.needed}
                          </span>
                        </td>
                        <td className="py-2">
                          <ol className="list-decimal space-y-1 pl-5">
                            {s.people.map((p) => (
                              <li key={p.id}>
                                {p.name}
                                {phones && p.phone && <span className="text-stone-600"> · {formatPhone(p.phone)}</span>}
                              </li>
                            ))}
                            {/* Vagas em aberto: linha para escrever à mão no dia. */}
                            {Array.from({ length: Math.max(0, s.needed - s.people.length) }, (_, k) => (
                              <li key={`vaga-${k}`} className="text-stone-400">
                                <span className="inline-block w-56 border-b border-dotted border-stone-400">&nbsp;</span>
                              </li>
                            ))}
                          </ol>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-stone-500">Impresso em {printedAt} por {user.name}.</p>
              </section>
            );
          })
      )}
      {event && !slots.length && <p>Nenhum posto definido para este evento.</p>}
    </div>
  );
}
