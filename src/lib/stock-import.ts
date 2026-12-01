import "server-only";
import readXlsxFile from "read-excel-file/node";
import { AGE_GROUP_LABELS, ageSizesFor, type AGE_GROUPS, type ITEM_GENDERS, type SizeType } from "./constants";
import { normalizeName } from "./text";

// Importação de estoque por planilha (.xlsx ou .csv). Aceita dois formatos:
// - a ficha de controle (modelo oficial desde nov/2026): uma aba por público ("Feminino adulto", "Bebê"...),
//   blocos por tamanho com cabeçalho repetido e linha TOTAL; quantidade = Estoque atual + Entrada − Saída;
// - o formato antigo: uma linha por variante com a coluna Quantidade.

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 2000;

export const IMPORT_COLUMNS = ["Categoria", "Gênero", "Faixa etária", "Tamanho", "Quantidade"] as const;
const FICHA_COLUMNS = ["Estoque atual", "Entrada", "Saída"] as const;
type Column = (typeof IMPORT_COLUMNS)[number] | (typeof FICHA_COLUMNS)[number];

// Nomes aceitos no cabeçalho (sem acento, minúsculos).
// O texto entre parênteses é ignorado: "Estoque Atual (antes da entrada)" = "estoque atual".
const HEADER_ALIASES: Record<string, Column> = {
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
  "estoque atual": "Estoque atual",
  estoque: "Estoque atual",
  entrada: "Entrada",
  entradas: "Entrada",
  saida: "Saída",
  saidas: "Saída",
};

const headerName = (v: Cell | undefined) =>
  HEADER_ALIASES[normalizeName(asText(v).replace(/\([^)]*\)/g, " "))];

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
  "infanto juvenil": "INFANTO_JUVENIL",
  "infanto-juvenil": "INFANTO_JUVENIL",
  infantojuvenil: "INFANTO_JUVENIL",
  juvenil: "JUVENIL",
  adolescente: "JUVENIL",
  adulto: "ADULTO",
};

type Cell = string | number | boolean | Date | null;

export type ImportLine = {
  sheet: string; // aba ("" no CSV), para a prévia e a mensagem de erro
  row: number; // linha na planilha
  categoryId: string;
  categoryName: string;
  gender: (typeof ITEM_GENDERS)[number];
  ageGroup: (typeof AGE_GROUPS)[number];
  size: string;
  quantity: number;
};

export type ImportError = { sheet: string; row: number; message: string };

export type SheetRows = { name: string; rows: Cell[][] };

// Todas as abas do .xlsx (uma por público); o CSV é uma aba sem nome.
export async function readSpreadsheet(file: File): Promise<SheetRows[]> {
  const buffer = Buffer.from(await file.arrayBuffer());
  if (file.name.toLowerCase().endsWith(".csv")) return [{ name: "", rows: parseCsv(decodeText(buffer)) }];
  const sheets = await readXlsxFile(buffer);
  return sheets.map((s) => ({ name: s.sheet, rows: s.data as Cell[][] }));
}

// Público pelo nome da aba: "Feminino adulto" → Feminino + Adulto; "Bebê" → Unissex + Bebê.
export function sheetAudience(name: string): {
  gender: (typeof ITEM_GENDERS)[number];
  ageGroup: (typeof AGE_GROUPS)[number];
} {
  const n = normalizeName(name.replace(/[-_]/g, " "));
  const has = (re: RegExp) => re.test(n);
  const gender = has(/\b(feminin[oa]s?|mulher(es)?|meninas?)\b/)
    ? "FEMININO"
    : has(/\b(masculin[oa]s?|hom(em|ens)|meninos?)\b/)
      ? "MASCULINO"
      : "UNISSEX";
  const ageGroup = has(/infanto ?juvenil/)
    ? "INFANTO_JUVENIL"
    : has(/\bbebes?\b/)
      ? "BEBE"
      : has(/\b(infantil|criancas?)\b/)
        ? "INFANTIL"
        : has(/\b(adolescentes?|juvenil)\b/)
          ? "JUVENIL"
          : has(/\badult[oa]s?\b/)
            ? "ADULTO"
            : "TODAS";
  return { gender, ageGroup };
}

// "8 anos" = 8 (infantil e infanto juvenil vão por idade); bebê por meses: "4 a 8 meses" = "4-8M",
// "0 a 3 meses" = RN e "12 a 18 meses" (faixa antiga) = 13-18M.
export function normalizeSize(text: string): string {
  const size = normalizeName(text).toUpperCase()
    .replace(/^(\d+) ?ANOS?$/, "$1")
    .replace(/^(\d+) ?(?:A|-|ATE) ?(\d+) ?(?:MESES|MES|M)$/, "$1-$2M");
  return size === "0-3M" ? "RN" : size === "12-18M" ? "13-18M" : size;
}

// "BLUSAS" → "blusa", "MACACÕES" → "macacao": a ficha usa o plural; o catálogo, o singular.
function singular(word: string): string {
  if (word.endsWith("oes") || word.endsWith("aes")) return `${word.slice(0, -3)}ao`;
  if (word.endsWith("ns")) return `${word.slice(0, -2)}m`;
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

// Acha a categoria pelo nome inteiro ou por uma das partes ("Camiseta / Blusa" aceita "Blusas").
function categoryFinder<C extends { name: string }>(categories: C[]) {
  const map = new Map<string, C>();
  for (const c of categories) map.set(normalizeName(c.name), c);
  for (const c of categories) {
    for (const part of c.name.replace(/\([^)]*\)/g, " ").split("/")) {
      const key = normalizeName(part);
      if (key && !map.has(key)) map.set(key, c);
      if (key && !map.has(singular(key))) map.set(singular(key), c);
    }
  }
  return (text: string) => {
    const key = normalizeName(text);
    return map.get(key) ?? map.get(singular(key)) ?? map.get(key.split(" ").map(singular).join(" "));
  };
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

export function parseStockSheets(
  sheets: SheetRows[],
  categories: { id: string; name: string; sizeType: SizeType }[],
): { lines: ImportLine[]; errors: ImportError[] } {
  const lines: ImportLine[] = [];
  const errors: ImportError[] = [];
  const findCategory = categoryFinder(categories);

  const total = sheets.reduce((n, s) => n + s.rows.length, 0);
  if (total > IMPORT_MAX_ROWS + 20 * sheets.length) {
    return { lines, errors: [{ sheet: "", row: 1, message: `Máximo de ${IMPORT_MAX_ROWS} linhas por importação.` }] };
  }

  let withHeader = 0;
  for (const sheet of sheets) {
    const result = parseSheet(sheet, findCategory);
    if (!result) continue; // aba sem cabeçalho (instruções, rascunho...)
    withHeader++;
    lines.push(...result.lines);
    errors.push(...result.errors);
  }

  if (withHeader === 0) {
    const empty = !sheets.some((s) => s.rows.some((r) => r.some((c) => asText(c))));
    return {
      lines,
      errors: [
        {
          sheet: "",
          row: 1,
          message: empty
            ? "A planilha está vazia."
            : "Não achei o cabeçalho (Categoria, Tamanho, Estoque atual, Entrada, Saída). Use o modelo.",
        },
      ],
    };
  }
  if (lines.length === 0 && errors.length === 0) {
    errors.push({ sheet: "", row: 1, message: "Nenhuma linha com itens." });
  }
  return { lines, errors };
}

function parseSheet(
  sheet: SheetRows,
  findCategory: (text: string) => { id: string; name: string; sizeType: SizeType } | undefined,
): { lines: ImportLine[]; errors: ImportError[] } | null {
  const { rows } = sheet;
  const lines: ImportLine[] = [];
  const errors: ImportError[] = [];

  // O cabeçalho é a primeira linha com a coluna de categoria; acima dela pode haver título.
  const isHeader = (r: Cell[]) => r.some((c) => headerName(c) === "Categoria");
  const headerIndex = rows.slice(0, 20).findIndex(isHeader);
  if (headerIndex < 0) return null;

  const columns = new Map<Column, number>();
  rows[headerIndex].forEach((cell, i) => {
    const name = headerName(cell);
    if (name && !columns.has(name)) columns.set(name, i);
  });
  const ficha = !columns.has("Quantidade") && columns.has("Estoque atual");
  if (!columns.has("Quantidade") && !ficha) {
    errors.push({
      sheet: sheet.name,
      row: headerIndex + 1,
      message: "Falta a coluna de quantidade (Estoque atual ou Quantidade). Use o modelo.",
    });
    return { lines, errors };
  }

  const audience = sheetAudience(sheet.name);
  const get = (r: Cell[], col: Column) => {
    const i = columns.get(col);
    return i === undefined ? "" : asText(r[i]);
  };

  rows.slice(headerIndex + 1).forEach((r, i) => {
    const row = headerIndex + i + 2;
    if (!r.some((c) => asText(c))) return; // linha em branco
    if (isHeader(r)) return; // cabeçalho repetido do próximo bloco
    if (r.some((c) => normalizeName(asText(c)) === "total")) return; // linha de soma

    const problems: string[] = [];
    let quantity: number;
    if (ficha) {
      // Em branco = 0; a linha só conta se sobrar alguma peça.
      const parts = FICHA_COLUMNS.map((col) => get(r, col));
      if (parts.every((p) => !p)) return; // categoria listada, mas sem nada
      const [atual, entrada, saida] = parts.map((p) => (p ? Number(p.replace(",", ".")) : 0));
      FICHA_COLUMNS.forEach((col, j) => {
        const n = [atual, entrada, saida][j];
        if (!Number.isInteger(n) || n < 0) problems.push(`${col} "${parts[j]}" inválido (número inteiro)`);
      });
      quantity = atual + entrada - saida;
      if (problems.length === 0) {
        if (quantity === 0) return;
        if (quantity < 0) problems.push(`saída (${saida}) maior que estoque atual + entrada (${atual + entrada})`);
        else if (quantity > 5000) problems.push(`saldo ${quantity} acima de 5000`);
      }
    } else {
      const qtyText = get(r, "Quantidade");
      if (qtyText === "0") return; // linha do modelo não preenchida
      quantity = Number(qtyText.replace(",", "."));
      if (!qtyText) problems.push("quantidade vazia");
      else if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5000) {
        problems.push(`quantidade "${qtyText}" inválida (número inteiro de 1 a 5000)`);
      }
    }

    const categoryText = get(r, "Categoria");
    const category = categoryText ? findCategory(categoryText) : undefined;
    if (!categoryText) problems.push("categoria vazia");
    else if (!category) problems.push(`categoria "${categoryText}" não existe nesta área`);

    // Coluna preenchida vale mais que o nome da aba.
    const genderText = get(r, "Gênero");
    const gender = genderText ? GENDER_VALUES[normalizeName(genderText)] : audience.gender;
    if (!gender) problems.push(`gênero "${genderText}" inválido (use Feminino, Masculino ou Unissex)`);

    const ageText = get(r, "Faixa etária");
    const ageGroup = ageText ? AGE_VALUES[normalizeName(ageText)] : audience.ageGroup;
    if (!ageGroup) {
      problems.push(
        `faixa etária "${ageText}" inválida (use Bebê, Infantil, Infanto juvenil, Adolescente, Adulto ou Todas)`,
      );
    }

    let size = normalizeSize(get(r, "Tamanho"));
    if (size.length > 10) problems.push("tamanho muito longo");
    if (category?.sizeType === "NENHUM") size = "";
    else if (category && !size) problems.push("informe o tamanho");
    else if (category && ageGroup && size) {
      // Mesmo filtro da doação: tamanho de outra faixa costuma ser erro de digitação ou de aba.
      const allowed = ageSizesFor(category.sizeType, ageGroup);
      if (allowed && !allowed.includes(size)) {
        problems.push(`tamanho "${size}" não é de ${AGE_GROUP_LABELS[ageGroup]} (use ${allowed.join(", ")})`);
      }
    }

    if (problems.length > 0) {
      errors.push({ sheet: sheet.name, row, message: problems.join("; ") });
      return;
    }
    lines.push({
      sheet: sheet.name,
      row,
      categoryId: category!.id,
      categoryName: category!.name,
      gender: gender!,
      ageGroup: ageGroup!,
      size,
      quantity,
    });
  });

  return { lines, errors };
}
