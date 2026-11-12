import { notFound } from "next/navigation";
import { requireArea } from "@/lib/auth";
import { AGE_GROUP_LABELS, ITEM_GENDER_LABELS, parseStockArea, SIZE_SUGGESTIONS, stockAreaSlug } from "@/lib/constants";
import { listCategories } from "@/lib/data/stock";
import { IMPORT_COLUMNS } from "@/lib/stock-import";

// Modelo em CSV com ";" e BOM: o Excel em português abre direto, com acentos.
export async function GET(_request: Request, ctx: RouteContext<"/estoque/[area]/importar/modelo">) {
  const area = parseStockArea((await ctx.params).area);
  if (!area) notFound();
  await requireArea(area, { coordinator: true });
  const categories = await listCategories(area);

  // Uma linha de exemplo por categoria, com um tamanho sugerido quando precisa.
  const examples = categories.map((c) => [
    c.name,
    ITEM_GENDER_LABELS.UNISSEX,
    AGE_GROUP_LABELS.TODAS,
    SIZE_SUGGESTIONS[c.sizeType][0] ?? "",
    "0",
  ]);
  // Nome de categoria que começa com = + - @ o Excel executaria como fórmula: vai com apóstrofo na frente.
  const cell = (value: string) => {
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
    return /[;"\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const csv = [IMPORT_COLUMNS, ...examples].map((row) => row.map(cell).join(";")).join("\r\n");

  return new Response(`﻿${csv}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="modelo-estoque-${stockAreaSlug(area)}.csv"`,
    },
  });
}
