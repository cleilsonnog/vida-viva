import "server-only";
import { hit, LIMITS, waitMessage } from "./rate-limit";

// Planilhas são consultas pesadas: um limite por pessoa para ninguém (nem um script) baixar sem parar.
// Devolve a resposta 429 pronta quando passou do limite; null = pode baixar.
export async function downloadLimit(userId: string): Promise<Response | null> {
  const rate = await hit(`report-download:${userId}`, LIMITS.reportDownload);
  if (rate.ok) return null;
  return new Response(waitMessage(rate.retryAfter), {
    status: 429,
    headers: { "Retry-After": String(rate.retryAfter), "Content-Type": "text/plain; charset=utf-8" },
  });
}

// Planilha .xlsx para baixar, sem cache (tem dados internos).
export function xlsxResponse(file: Uint8Array | Buffer, filename: string): Response {
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
