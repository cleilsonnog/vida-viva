import { notFound } from "next/navigation";
import { requireArea } from "@/lib/auth";
import { parseStockArea, stockAreaSlug } from "@/lib/constants";
import { downloadLimit, xlsxResponse } from "@/lib/download";
import { buildStockReport } from "@/lib/reports";
import { todayIso } from "@/lib/text";
import { reportToXlsx } from "@/lib/xlsx-report";

// Saldo da área em planilha .xlsx. Qualquer voluntário da área pode baixar: é o mesmo que ele vê na tela.
export async function GET(_request: Request, ctx: RouteContext<"/estoque/[area]/planilha">) {
  const area = parseStockArea((await ctx.params).area);
  if (!area) notFound();
  const user = await requireArea(area);
  const limited = await downloadLimit(user.id);
  if (limited) return limited;
  return xlsxResponse(await reportToXlsx(await buildStockReport(user, area)), `estoque-${stockAreaSlug(area)}-${todayIso()}.xlsx`);
}
