import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/print-button";
import { ButtonLink, Loading } from "@/components/ui";
import { requireReports } from "@/lib/auth";
import { REPORT_TYPES, resolveReport, type ReportParams, type ReportTable, type ReportType } from "@/lib/reports";

export const metadata: Metadata = { title: "Imprimir relatório" };

// Qualquer relatório no papel (para levar a uma reunião ou prestar contas), com os mesmos filtros da tela.
// Fora do layout com menu. Mesmo acesso da tela de relatórios.
export default function PrintReportPage(props: PageProps<"/imprimir/relatorio">) {
  return (
    <Suspense fallback={<Loading />}>
      <PrintReport {...props} />
    </Suspense>
  );
}

async function PrintReport({ searchParams }: PageProps<"/imprimir/relatorio">) {
  const query = await searchParams;
  const tipo = typeof query.tipo === "string" ? query.tipo : "";
  if (!Object.hasOwn(REPORT_TYPES, tipo)) notFound();
  const type = tipo as ReportType;
  const user = await requireReports();
  const filters = Object.fromEntries(
    Object.entries(query).filter(([k, v]) => k !== "tipo" && typeof v === "string"),
  ) as ReportParams;
  const { report } = await resolveReport(user, type, filters);
  if (!report) notFound();

  const back = `/relatorios/${type}?${new URLSearchParams(filters as Record<string, string>)}`;
  const printedAt = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  const fmt = (v: string | number) => (typeof v === "number" ? v.toLocaleString("pt-BR") : v);

  return (
    <div className="mx-auto w-full max-w-4xl bg-white p-6 text-stone-900 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap gap-2 print:hidden">
        <PrintButton />
        <ButtonLink href={back} variant="secondary">
          Voltar
        </ButtonLink>
      </div>

      <header className="mb-4 flex items-start justify-between gap-4 border-b-2 border-stone-800 pb-3">
        <div>
          <p className="text-sm uppercase tracking-wide text-stone-600">Relatório</p>
          <h1 className="text-2xl font-bold">{report.title}</h1>
          <p className="text-sm">{report.subtitle}</p>
        </div>
        <Image src="/brand/semeando-familia.png" alt="Igreja Semeando Família" width={634} height={226} className="h-auto w-36" />
      </header>

      <dl className="mb-5 grid grid-cols-4 gap-2">
        {report.tiles.map((t) => (
          <div key={t.label} className="rounded border border-stone-300 px-3 py-2">
            <dt className="text-xs text-stone-600">{t.label}</dt>
            <dd className="text-xl font-bold tabular-nums">{fmt(t.value)}</dd>
          </div>
        ))}
      </dl>

      <div className="space-y-5">
        {report.tables.map((t) => (
          <PrintTable key={t.title} table={t} fmt={fmt} />
        ))}
      </div>
      <p className="mt-4 text-xs text-stone-500">
        Impresso em {printedAt} por {user.name}.
      </p>
    </div>
  );
}

function PrintTable({ table: t, fmt }: { table: ReportTable; fmt: (v: string | number) => string }) {
  // Tabela curta não se parte entre folhas; a longa (ex.: por família) segue, repetindo o cabeçalho.
  return (
    <section className={t.rows.length <= 25 ? "break-inside-avoid" : ""}>
      <h2 className="mb-1 border-b border-stone-400 pb-1 text-base font-bold">{t.title}</h2>
      {t.rows.length === 0 ? (
        <p className="py-1 text-sm text-stone-500">{t.empty ?? "Sem dados."}</p>
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-stone-300 text-left text-xs text-stone-600">
              {t.columns.map((c) => (
                <th key={c.label} className={`py-1 pr-2 font-medium ${c.numeric ? "text-right" : ""}`}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i} className="border-b border-stone-200">
                {r.map((v, j) => (
                  <td key={j} className={`py-1 pr-2 ${t.columns[j]?.numeric ? "text-right tabular-nums" : ""}`}>
                    {t.bar === j && typeof v === "number" ? (
                      <span className="flex items-center justify-end gap-2">
                        {/* print-color-adjust: sem isso o navegador não imprime o fundo da barra. */}
                        <span className="h-2 w-28 overflow-hidden rounded-full bg-stone-200 [print-color-adjust:exact]" aria-hidden>
                          <span
                            className="block h-full rounded-r bg-chart-1 [print-color-adjust:exact]"
                            style={{ width: `${Math.min(100, Math.max(0, v))}%` }}
                          />
                        </span>
                        <span className="w-10">{v}%</span>
                      </span>
                    ) : (
                      fmt(v)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {t.total && (
            <tfoot>
              <tr className="font-semibold">
                {t.total.map((v, j) => (
                  <td key={j} className={`py-1 pr-2 ${t.columns[j]?.numeric ? "text-right tabular-nums" : ""}`}>
                    {fmt(v)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      )}
    </section>
  );
}
