import { notFound } from "next/navigation";
import { requireReports } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { REPORT_TYPES, reportToRows, resolveReport, type ReportType } from "@/lib/reports";
import { todayIso } from "@/lib/text";

// Mesmo relatório da tela, em planilha.
export async function GET(request: Request, ctx: RouteContext<"/relatorios/[tipo]/csv">) {
  const { tipo } = await ctx.params;
  if (!(tipo in REPORT_TYPES)) notFound();
  const user = await requireReports();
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
