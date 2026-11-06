import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { ButtonLink, Loading } from "@/components/ui";
import { hasArea, isCoordinator, requireUser } from "@/lib/auth";
import { AREA_LABELS, AREAS, areaSlug, parseArea } from "@/lib/constants";
import { coverage, eventWindow, listSchedule, summarize } from "@/lib/data/schedule";
import { formatDate, formatPhone, formatTimeRange } from "@/lib/text";
import { resolveEvent } from "../../(app)/escala/shared";
import { PrintButton } from "@/components/print-button";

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
  const window = event ? eventWindow(event) : null;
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
            const mine = slots.filter((s) => s.area === area);
            const sum = summarize(mine, window);
            const phones = withPhones && isCoordinator(user, area);
            return (
              <section key={area} className={i > 0 ? "mt-10 break-before-page print:mt-0" : ""}>
                <header className="mb-4 flex items-start justify-between gap-4 border-b-2 border-stone-800 pb-3">
                  <div>
                    <p className="text-sm uppercase tracking-wide text-stone-600">Escala de voluntários</p>
                    <h1 className="text-2xl font-bold">{AREA_LABELS[area]}</h1>
                    <p className="text-sm">
                      {event.name.replace(/\s*\(demo\)$/, "")} · {formatDate(event.date)}
                      {window && ` · ${window.start}–${window.end}`} · {sum.people} escalados
                      {sum.missing > 0 && ` · faltam ${sum.missing}`}
                    </p>
                  </div>
                  <Image src="/brand/semeando-familia.png" alt="Igreja Semeando Família" width={634} height={226} className="h-auto w-36" />
                </header>
                <div className="space-y-5">
                  {mine.map((s) => {
                    const cov = coverage(s.people, s.needed, window);
                    return (
                      <div key={s.id} className="break-inside-avoid">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-stone-400 pb-1">
                          <h2 className="text-base font-bold">{s.name}</h2>
                          <p className="text-xs text-stone-600">
                            {s.needed} ao mesmo tempo
                            {cov.segments.length > 0 &&
                              ` · ${cov.segments.map((g) => `${g.start}–${g.end}: ${g.count}/${s.needed}`).join(" · ")}`}
                          </p>
                        </div>
                        <table className="w-full border-collapse text-sm">
                          <tbody>
                            {s.people.map((p) => (
                              <tr key={p.id} className="border-b border-stone-200">
                                <td className="w-28 py-1.5 pr-2 font-semibold tabular-nums">
                                  {formatTimeRange(p.startTime, p.endTime)}
                                </td>
                                <td className="py-1.5 pr-2">{p.name}</td>
                                {phones && <td className="w-36 py-1.5 text-stone-600">{p.phone ? formatPhone(p.phone) : ""}</td>}
                              </tr>
                            ))}
                            {/* Vagas em aberto (no horário mais vazio): linhas para preencher à mão no dia. */}
                            {Array.from({ length: cov.missing }, (_, k) => (
                              <tr key={`vaga-${k}`} className="border-b border-stone-200 text-stone-400">
                                <td className="w-28 py-2 pr-2 tabular-nums">__:__ às __:__</td>
                                <td className="py-2 pr-2" colSpan={phones ? 2 : 1}>
                                  <span className="inline-block w-64 border-b border-dotted border-stone-400">&nbsp;</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {s.people.length === 0 && cov.missing === 0 && <p className="py-1 text-sm text-stone-500">Ninguém escalado.</p>}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-stone-500">Impresso em {printedAt} por {user.name}.</p>
              </section>
            );
          })
      )}
      {event && !slots.length && <p>Nenhum posto definido para este evento.</p>}
    </div>
  );
}
