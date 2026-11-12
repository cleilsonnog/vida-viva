import { notFound } from "next/navigation";
import { requireReports } from "@/lib/auth";
import { downloadLimit, xlsxResponse } from "@/lib/download";
import { REPORT_TYPES, resolveReport, type ReportType } from "@/lib/reports";
import { todayIso } from "@/lib/text";
import { reportToXlsx } from "@/lib/xlsx-report";

// Mesmo relatório da tela, em planilha .xlsx.
export async function GET(request: Request, ctx: RouteContext<"/relatorios/[tipo]/planilha">) {
  const { tipo } = await ctx.params;
  if (!Object.hasOwn(REPORT_TYPES, tipo)) notFound();
  const user = await requireReports();
  const limited = await downloadLimit(user.id);
  if (limited) return limited;
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const { report } = await resolveReport(user, tipo as ReportType, params);
  if (!report) notFound();
  return xlsxResponse(await reportToXlsx(report), `relatorio-${tipo}-${todayIso()}.xlsx`);
}
