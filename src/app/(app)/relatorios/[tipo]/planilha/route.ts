import { notFound } from "next/navigation";
import { requireReports } from "@/lib/auth";
import { hit, LIMITS, waitMessage } from "@/lib/rate-limit";
import { REPORT_TYPES, resolveReport, type ReportType } from "@/lib/reports";
import { todayIso } from "@/lib/text";
import { reportToXlsx } from "@/lib/xlsx-report";

// Mesmo relatório da tela, em planilha .xlsx.
export async function GET(request: Request, ctx: RouteContext<"/relatorios/[tipo]/planilha">) {
  const { tipo } = await ctx.params;
  if (!Object.hasOwn(REPORT_TYPES, tipo)) notFound();
  const user = await requireReports();
  // Relatório é consulta pesada: evita alguém (ou um script) baixar sem parar.
  const rate = await hit(`report-download:${user.id}`, LIMITS.reportDownload);
  if (!rate.ok) {
    return new Response(waitMessage(rate.retryAfter), {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfter), "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const { report } = await resolveReport(user, tipo as ReportType, params);
  if (!report) notFound();

  const file = await reportToXlsx(report);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="relatorio-${tipo}-${todayIso()}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
