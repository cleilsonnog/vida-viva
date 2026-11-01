import "server-only";
import { readSheet } from "read-excel-file/node";
import type { AGE_GROUPS, ITEM_GENDERS, SizeType } from "./constants";
import { normalizeName } from "./text";

// Importação de estoque por planilha (.xlsx ou .csv), uma linha por variante.

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 2000;

export const IMPORT_COLUMNS = ["Categoria", "Gênero", "Faixa etária", "Tamanho", "Quantidade"] as const;

// Nomes aceitos no cabeçalho (sem acento, minúsculos).
const HEADER_ALIASES: Record<string, (typeof IMPORT_COLUMNS)[number]> = {
  categoria: "Categoria",
  item: "Categoria",
  produto: "Categoria",
  genero: "Gênero",
  sexo: "Gênero",
  "faixa etaria": "Faixa etária",
  faixa: "Faixa etária",
  idade: "Faixa etária",
  tamanho: "Tamanho",
  tam: "Tamanho",
  "tam.": "Tamanho",
  quantidade: "Quantidade",
  qtd: "Quantidade",
  "qtd.": "Quantidade",
  qtde: "Quantidade",
  quant: "Quantidade",
};

const GENDER_VALUES: Record<string, (typeof ITEM_GENDERS)[number]> = {
  "": "UNISSEX",
  unissex: "UNISSEX",
  unisex: "UNISSEX",
  u: "UNISSEX",
  feminino: "FEMININO",
  fem: "FEMININO",
  f: "FEMININO",
  mulher: "FEMININO",
  menina: "FEMININO",
  masculino: "MASCULINO",
  masc: "MASCULINO",
  m: "MASCULINO",
  homem: "MASCULINO",
  menino: "MASCULINO",
};

const AGE_VALUES: Record<string, (typeof AGE_GROUPS)[number]> = {
  "": "TODAS",
  todas: "TODAS",
  "todas as idades": "TODAS",
  bebe: "BEBE",
  infantil: "INFANTIL",
  crianca: "INFANTIL",
  juvenil: "JUVENIL",
  adolescente: "JUVENIL",
  adulto: "ADULTO",
};

type Cell = string | number | boolean | Date | null;

export type ImportLine = {
  row: number; // linha na planilha, para a mensagem de erro
  categoryId: string;
  categoryName: string;
  gender: (typeof ITEM_GENDERS)[number];
  ageGroup: (typeof AGE_GROUPS)[number];
  size: string;
  quantity: number;
};

export type ImportError = { row: number; message: string };

export async function readSpreadsheet(file: File): Promise<Cell[][]> {
  const buffer = Buffer.from(await file.arrayBuffer());
  if (file.name.toLowerCase().endsWith(".csv")) return parseCsv(decodeText(buffer));
  return (await readSheet(buffer)) as Cell[][];
}

// Excel no Windows costuma salvar CSV em Latin-1; o resto em UTF-8.
function decodeText(buffer: Buffer): string {
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  const text = utf8.includes("�") ? new TextDecoder("latin1").decode(buffer) : utf8;
  return text.replace(/^﻿/, "");
}

// CSV com ";" (Excel em português) ou ",", aceitando campos entre aspas.
export function parseCsv(text: string): Cell[][] {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: Cell[][] = [];
  let row: Cell[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

const asText = (v: Cell | undefined) => (v === null || v === undefined ? "" : String(v).trim());

export function parseStockRows(
  rows: Cell[][],
  categories: { id: string; name: string; sizeType: SizeType }[],
): { lines: ImportLine[]; errors: ImportError[] } {
  const errors: ImportError[] = [];
  const lines: ImportLine[] = [];

  // O cabeçalho é a primeira linha com a coluna de categoria; acima dela pode haver um título.
  if (!rows.some((r) => r.some((c) => asText(c)))) {
    return { lines, errors: [{ row: 1, message: "A planilha está vazia." }] };
  }
  const isHeader = (r: Cell[]) => r.some((c) => HEADER_ALIASES[normalizeName(asText(c))] === "Categoria");
  const found = rows.slice(0, 20).findIndex(isHeader);
  const headerIndex = found >= 0 ? found : rows.findIndex((r) => r.some((c) => asText(c)));

  const columns = new Map<(typeof IMPORT_COLUMNS)[number], number>();
  rows[headerIndex].forEach((cell, i) => {
    const name = HEADER_ALIASES[normalizeName(asText(cell))];
    if (name && !columns.has(name)) columns.set(name, i);
  });
  const missing = (["Categoria", "Quantidade"] as const).filter((c) => !columns.has(c));
  if (missing.length > 0) {
    return {
      lines,
      errors: [{ row: headerIndex + 1, message: `Faltam as colunas: ${missing.join(", ")}. Use o modelo.` }],
    };
  }

  const byName = new Map(categories.map((c) => [normalizeName(c.name), c]));
  const get = (r: Cell[], col: (typeof IMPORT_COLUMNS)[number]) => {
    const i = columns.get(col);
    return i === undefined ? "" : asText(r[i]);
  };

  const dataRows = rows.slice(headerIndex + 1);
  if (dataRows.length > IMPORT_MAX_ROWS) {
    return { lines, errors: [{ row: 1, message: `Máximo de ${IMPORT_MAX_ROWS} linhas por importação.` }] };
  }

  dataRows.forEach((r, i) => {
    const row = headerIndex + i + 2;
    if (!r.some((c) => asText(c))) return; // linha em branco
    if (get(r, "Quantidade") === "0") return; // linha do modelo não preenchida

    const problems: string[] = [];
    const categoryText = get(r, "Categoria");
    const category = byName.get(normalizeName(categoryText));
    if (!categoryText) problems.push("categoria vazia");
    else if (!category) problems.push(`categoria "${categoryText}" não existe nesta área`);

    const gender = GENDER_VALUES[normalizeName(get(r, "Gênero"))];
    if (!gender) problems.push(`gênero "${get(r, "Gênero")}" inválido (use Feminino, Masculino ou Unissex)`);

    const ageGroup = AGE_VALUES[normalizeName(get(r, "Faixa etária"))];
    if (!ageGroup) {
      problems.push(`faixa etária "${get(r, "Faixa etária")}" inválida (use Bebê, Infantil, Juvenil, Adulto ou Todas)`);
    }

    let size = get(r, "Tamanho").toUpperCase();
    if (size.length > 10) problems.push("tamanho muito longo");
    if (category?.sizeType === "NENHUM") size = "";
    else if (category && !size) problems.push("informe o tamanho");

    const qtyText = get(r, "Quantidade");
    const quantity = Number(qtyText.replace(",", "."));
    if (!qtyText) problems.push("quantidade vazia");
    else if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5000) {
      problems.push(`quantidade "${qtyText}" inválida (número inteiro de 1 a 5000)`);
    }

    if (problems.length > 0) {
      errors.push({ row, message: problems.join("; ") });
      return;
    }
    lines.push({
      row,
      categoryId: category!.id,
      categoryName: category!.name,
      gender: gender!,
      ageGroup: ageGroup!,
      size,
      quantity,
    });
  });

  if (lines.length === 0 && errors.length === 0) {
    errors.push({ row: headerIndex + 2, message: "Nenhuma linha com itens." });
  }
  return { lines, errors };
}
