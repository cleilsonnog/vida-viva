import { notFound } from "next/navigation";
import { requireArea } from "@/lib/auth";
import { parseStockArea, stockAreaSlug } from "@/lib/constants";
import { hit, LIMITS, waitMessage } from "@/lib/rate-limit";
import { buildStockReport } from "@/lib/reports";
import { todayIso } from "@/lib/text";
import { reportToXlsx } from "@/lib/xlsx-report";

// Saldo da área em planilha .xlsx. Qualquer voluntário da área pode baixar: é o mesmo que ele vê na tela.
export async function GET(_request: Request, ctx: RouteContext<"/estoque/[area]/planilha">) {
  const { area: slug } = await ctx.params;
  const area = parseStockArea(slug);
  if (!area) notFound();
  const user = await requireArea(area);
  const rate = await hit(`report-download:${user.id}`, LIMITS.reportDownload);
  if (!rate.ok) {
    return new Response(waitMessage(rate.retryAfter), {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfter), "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const file = await reportToXlsx(await buildStockReport(user, area));
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="estoque-${stockAreaSlug(area)}-${todayIso()}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
