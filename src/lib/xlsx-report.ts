import "server-only";
import writeXlsxFile, { type Cell as XCell, type Row, type Sheet } from "write-excel-file/node";

import type { Cell, Report, ReportTable } from "./reports";

// O pacote não exporta o tipo do conteúdo de imagem do Node; não usamos imagens.
type FileContent = Buffer;

// Relatório em .xlsx: aba "Resumo" (números) e uma aba por tabela.
// Texto vai sempre como String (célula de texto compartilhado): "1/2" não vira data e
// "=..." digitado não vira fórmula — o Excel só calcula célula do tipo fórmula.

const bold = (value: string): XCell => ({ value, type: String, fontWeight: "bold" });

// "—" é só enfeite da tela: na planilha, número ausente fica vazio.
function toCell(value: Cell, numeric: boolean | undefined, strong: boolean): XCell {
  const style = strong ? { fontWeight: "bold" as const } : {};
  if (typeof value === "number") {
    return numeric ? { value, type: Number, ...style } : { value: String(value), type: String, ...style };
  }
  if (value === "" || (numeric && value === "—")) return null;
  return { value, type: String, ...style };
}

// Excel: até 31 caracteres, sem []:*?/\, sem apóstrofo nas pontas, únicos sem diferenciar maiúsculas.
function sheetNamer() {
  const used = new Set<string>();
  return (title: string) => {
    const base = title.replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().replace(/^'+|'+$/g, "") || "Tabela";
    let name = base.slice(0, 31).trim();
    for (let i = 2; used.has(name.toLowerCase()); i++) {
      const suffix = ` (${i})`;
      name = base.slice(0, 31 - suffix.length).trim() + suffix;
    }
    used.add(name.toLowerCase());
    return name;
  };
}

// Largura em caracteres pelo maior conteúdo da coluna, com limites.
function widths(rows: Row[]): { width: number }[] {
  const out: number[] = [];
  for (const row of rows) {
    row.forEach((c, i) => {
      const v = c && typeof c === "object" && "value" in c ? c.value : c;
      const len = v === null || v === undefined ? 0 : String(v).length;
      out[i] = Math.max(out[i] ?? 8, len + 2);
    });
  }
  return out.map((w) => ({ width: Math.min(w, 50) }));
}

function tableSheet(t: ReportTable, name: string): Sheet<FileContent> {
  const data: Row[] = [t.columns.map((c) => bold(c.label))];
  if (!t.rows.length) {
    data.push([{ value: t.empty ?? "Sem dados.", type: String }]);
  } else {
    for (const r of t.rows) data.push(r.map((v, i) => toCell(v, t.columns[i]?.numeric, false)));
    if (t.total) data.push(t.total.map((v, i) => toCell(v, t.columns[i]?.numeric, true)));
  }
  // A frase de "vazio" não deve alargar a primeira coluna.
  return { data, sheet: name, columns: widths(t.rows.length ? data : data.slice(0, 1)) };
}

export async function reportToXlsx(report: Report): Promise<Buffer> {
  const name = sheetNamer();
  const summary: Row[] = [
    [{ value: report.title, type: String, fontWeight: "bold", fontSize: 14 }],
    [{ value: report.subtitle, type: String }],
    [],
    ...report.tiles.map((t): Row => [{ value: t.label, type: String }, { value: t.value, type: Number }]),
  ];
  const sheets: Sheet<FileContent>[] = [
    { data: summary, sheet: name("Resumo"), columns: widths(summary.slice(3)) },
    ...report.tables.map((t) => tableSheet(t, name(t.title))),
  ];
  return writeXlsxFile(sheets).toBuffer();
}
