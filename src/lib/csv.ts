// CSV com ";" e BOM: o Excel em português abre direto, com acentos.
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    // Texto digitado começando com = + - @ viraria fórmula no Excel (ex.: =HYPERLINK(...)).
    // O apóstrofo faz o Excel tratar como texto. Números de verdade (ex.: -3) passam direto.
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return `﻿${rows.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}
