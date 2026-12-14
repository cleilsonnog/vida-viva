import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button, ButtonLink, Card, Field, Input, Loading, PageHeader, Select } from "@/components/ui";
import { requireReports } from "@/lib/auth";
import { REPORT_PUBLICS } from "@/lib/constants";
import { REPORT_TYPES, resolveReport, type Report, type ReportParams, type ReportType } from "@/lib/reports";
import { formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Relatório" };

export default function ReportPage(props: PageProps<"/relatorios/[tipo]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ReportView {...props} />
    </Suspense>
  );
}

async function ReportView({ params, searchParams }: PageProps<"/relatorios/[tipo]">) {
  const [{ tipo }, query] = await Promise.all([params, searchParams]);
  if (!Object.hasOwn(REPORT_TYPES, tipo)) notFound();
  const type = tipo as ReportType;
  const user = await requireReports();
  const filters = Object.fromEntries(
    Object.entries(query).filter(([, v]) => typeof v === "string"),
  ) as ReportParams;
  const data = await resolveReport(user, type, filters);
  if (type === "familias" && !data.report) notFound();

  const downloadQuery = new URLSearchParams({
    ...(data.from && { de: data.from }),
    ...(data.to && { ate: data.to }),
    ...("eventId" in data && data.eventId && { evento: data.eventId }),
    ...(filters.sem && { sem: filters.sem }),
    ...(filters.publico && Object.hasOwn(REPORT_PUBLICS, filters.publico) && { publico: filters.publico }),
  });
  // Membros da igreja × visitantes: estoque e pesquisa (anônima) não têm família.
  const hasPublic = type === "evento" || type === "periodo" || type === "familias";

  return (
    <div className="space-y-6">
      <PageHeader
        title={REPORT_TYPES[type]}
        description={data.report?.subtitle}
        actions={
          <>
            {data.report && (
              <a
                href={`/relatorios/${type}/planilha?${downloadQuery}`}
                className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 font-medium text-white hover:bg-brand-800"
              >
                Baixar planilha
              </a>
            )}
            {data.report && (
              <ButtonLink href={`/imprimir/relatorio?tipo=${type}&${downloadQuery}`} variant="secondary">
                Imprimir
              </ButtonLink>
            )}
            <ButtonLink href="/relatorios" variant="secondary">
              Outros relatórios
            </ButtonLink>
          </>
        }
      />

      {type !== "estoque" && (
        <Card>
          <form className="flex flex-wrap items-end gap-3">
            {(type === "evento" || type === "satisfacao") && "events" in data ? (
              <Field label="Evento" htmlFor="evento" className="min-w-64 flex-1">
                <Select
                  id="evento"
                  name="evento"
                  defaultValue={data.eventId}
                  options={{
                    ...Object.fromEntries(
                      (data.events ?? []).map((e) => [e.id, `${e.name} — ${formatDate(e.date)}${e.active ? " (ativo)" : ""}`]),
                    ),
                    ...(type === "satisfacao" && { sem: "Sem evento" }),
                  }}
                />
              </Field>
            ) : (
              <>
                <Field label="De" htmlFor="de">
                  <Input id="de" name="de" type="date" defaultValue={data.from} />
                </Field>
                <Field label="Até" htmlFor="ate">
                  <Input id="ate" name="ate" type="date" defaultValue={data.to} />
                </Field>
                {type === "familias" && (
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="sem"
                      value="1"
                      defaultChecked={filters.sem === "1"}
                      className="size-5 accent-brand-700"
                    />
                    Só sem atendimento
                  </label>
                )}
              </>
            )}
            {hasPublic && (
              <Field label="Público" htmlFor="publico" className="min-w-48">
                <Select
                  id="publico"
                  name="publico"
                  defaultValue={filters.publico ?? ""}
                  placeholder="Todos (visitantes e membros)"
                  options={REPORT_PUBLICS}
                />
              </Field>
            )}
            <Button type="submit">Ver</Button>
          </form>
        </Card>
      )}

      {data.report ? (
        <ReportBody report={data.report} />
      ) : (
        <Card>
          <p className="text-stone-600">Nenhum evento cadastrado ainda.</p>
        </Card>
      )}
    </div>
  );
}

function ReportBody({ report }: { report: Report }) {
  const fmt = (v: string | number) => (typeof v === "number" ? v.toLocaleString("pt-BR") : v);
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {report.tiles.map((t) => (
          <div key={t.label} className="rounded-xl border border-stone-200 bg-white p-4">
            <dt className="text-sm text-stone-600">{t.label}</dt>
            <dd className="mt-1 text-2xl font-semibold text-stone-900 tabular-nums">{fmt(t.value)}</dd>
          </div>
        ))}
      </dl>

      {report.tables.map((t) => (
        <section key={t.title}>
          <h2 className="mb-3 text-lg font-medium">{t.title}</h2>
          {t.rows.length === 0 ? (
            <p className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-stone-600">
              {t.empty ?? "Sem dados."}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
              <table className="w-full text-sm">
                <thead className="bg-stone-50 text-stone-600">
                  <tr>
                    {t.columns.map((c) => (
                      <th
                        key={c.label}
                        scope="col"
                        className={`whitespace-nowrap px-3 py-2 font-medium ${c.numeric ? "text-right" : "text-left"}`}
                      >
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {t.rows.map((r, i) => (
                    <tr key={i}>
                      {r.map((v, j) => (
                        <td
                          key={j}
                          className={`px-3 py-2 ${t.columns[j]?.numeric ? "text-right tabular-nums" : ""} ${
                            v === "Acabando" ? "font-medium text-amber-800" : ""
                          }`}
                        >
                          {t.bar === j && typeof v === "number" ? <PercentBar value={v} /> : fmt(v)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {t.total && (
                  <tfoot className="border-t border-stone-200 bg-stone-50 font-medium">
                    <tr>
                      {t.total.map((v, j) => (
                        <td key={j} className={`px-3 py-2 ${t.columns[j]?.numeric ? "text-right tabular-nums" : ""}`}>
                          {fmt(v)}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </section>
      ))}
    </>
  );
}

// Barra fina de uma cor (chart-1) com o número escrito ao lado: a cor nunca carrega o valor sozinha.
function PercentBar({ value }: { value: number }) {
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="hidden h-2 w-32 overflow-hidden rounded-full bg-stone-100 sm:block" aria-hidden>
        <span className="block h-full rounded-r bg-chart-1" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </span>
      <span className="w-10 tabular-nums">{value}%</span>
    </span>
  );
}
