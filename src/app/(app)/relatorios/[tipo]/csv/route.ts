import { notFound } from "next/navigation";
import { requireReports } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { hit, LIMITS, waitMessage } from "@/lib/rate-limit";
import { REPORT_TYPES, reportToRows, resolveReport, type ReportType } from "@/lib/reports";
import { todayIso } from "@/lib/text";

// Mesmo relatório da tela, em planilha.
export async function GET(request: Request, ctx: RouteContext<"/relatorios/[tipo]/csv">) {
  const { tipo } = await ctx.params;
  if (!Object.hasOwn(REPORT_TYPES, tipo)) notFound();
  const user = await requireReports();
  // Relatório é consulta pesada: evita alguém (ou um script) baixar sem parar.
  const rate = await hit(`csv:${user.id}`, LIMITS.csv);
  if (!rate.ok) {
    return new Response(waitMessage(rate.retryAfter), {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfter), "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const { report } = await resolveReport(user, tipo as ReportType, params);
  if (!report) notFound();

  return new Response(toCsv(reportToRows(report)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="relatorio-${tipo}-${todayIso()}.csv"`,
    },
  });
}
