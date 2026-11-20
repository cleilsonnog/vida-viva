import "server-only";
import writeXlsxFile, { type Cell, type Row, type Sheet } from "write-excel-file/node";
import { sizeReference } from "./constants";
import { sheetAudience } from "./stock-import";

// Modelo oficial do estoque de roupas (nov/2026): a "Ficha de controle de estoque" da equipe,
// uma aba por público e um bloco por tamanho. A importação (stock-import.ts) lê este mesmo formato:
// o nome da aba define gênero e faixa etária; a quantidade = Estoque atual + Entrada − Saída.

// O manequim de referência vem de SIZE_REFERENCES (constants.ts), pelo público da aba.
type Tab = { name: string; categories: string[]; sizes: string[] };

const WOMEN = ["BLUSAS", "CALÇAS", "BERMUDAS", "SAIAS", "VESTIDOS", "MACACÕES", "MACAQUINHO", "CASACOS", "SHORTS"];
const MEN = ["CAMISETAS", "CAMISAS", "CALÇAS", "BERMUDAS", "SHORTS", "CASACOS"];

// Categorias e tamanhos de cada aba; a ficha de Feminino adulto veio da equipe, as outras seguem o mesmo jeito.
export const STOCK_SHEET_TABS: Tab[] = [
  { name: "Feminino adulto", categories: WOMEN, sizes: ["P", "M", "G", "GG", "PLUS SIZE"] },
  { name: "Masculino adulto", categories: MEN, sizes: ["P", "M", "G", "GG", "PLUS SIZE"] },
  { name: "Adolescente", categories: WOMEN, sizes: ["PP", "P", "M", "G"] },
  { name: "Infanto juvenil", categories: WOMEN, sizes: ["8", "9", "10", "11"] },
  { name: "Infantil", categories: WOMEN, sizes: ["2", "3", "4", "5", "6", "7"] },
  { name: "Bebê", categories: WOMEN, sizes: ["RN", "4-8M", "9-12M", "12-18M"] },
];

const HEADER = ["Categoria", "Tamanho", "Manequim Referência", "Estoque Atual (antes da entrada)", "Entrada", "Saída", "Saldo Final"];
const GREEN = "#2E7D32";
const border = { borderStyle: "thin", borderColor: "#BDBDBD" } as const;
const text = (value: string, style: object = {}): Cell => ({ value, type: String, ...border, ...style });
const formula = (value: string, style: object = {}): Cell => ({ value, type: "Formula", ...border, ...style });

function tabSheet(tab: Tab): Sheet<Buffer> {
  const audience = sheetAudience(tab.name);
  const data: Row[] = [
    [
      text(`VIDA VIVA — FICHA DE CONTROLE DE ESTOQUE · ${tab.name.toUpperCase()}`, {
        fontWeight: "bold",
        fontSize: 14,
        textColor: "#FFFFFF",
        backgroundColor: GREEN,
        columnSpan: HEADER.length,
        align: "center",
      }),
    ],
    [
      {
        value: "Preencha Estoque Atual, Entrada e Saída. O saldo final é calculado automaticamente. Não mude o nome da aba.",
        type: String,
        fontStyle: "italic",
        columnSpan: HEADER.length,
      },
    ],
    [],
  ];

  for (const size of tab.sizes) {
    const reference = sizeReference({ ...audience, size }) ?? "";
    data.push(HEADER.map((h) => text(h, { fontWeight: "bold", backgroundColor: "#E8F5E9", wrap: true, align: "center" })));
    const first = data.length + 1; // linhas do Excel começam em 1
    for (const category of tab.categories) {
      const n = data.length + 1;
      data.push([
        text(category),
        text(size, { align: "center" }),
        text(reference, { align: "center" }),
        null,
        null,
        null,
        formula(`=IF(COUNT(D${n}:F${n})=0,"",D${n}+E${n}-F${n})`, { align: "right" }),
      ].map((c) => c ?? { ...border }));
    }
    const last = data.length;
    const red = { fontWeight: "bold", textColor: "#C62828", align: "right" };
    data.push([
      text(""),
      text(""),
      text("TOTAL", { fontWeight: "bold", textColor: "#C62828", align: "center" }),
      ...["D", "E", "F", "G"].map((col) => formula(`=SUM(${col}${first}:${col}${last})`, red)),
    ]);
    data.push([]);
  }

  return {
    sheet: tab.name,
    data,
    orientation: "landscape", // a ficha impressa cabe na folha com o Saldo final
    columns: [{ width: 16 }, { width: 12 }, { width: 14 }, { width: 18 }, { width: 10 }, { width: 10 }, { width: 12 }],
  };
}

export function stockSheetTemplate(): Promise<Buffer> {
  return writeXlsxFile(STOCK_SHEET_TABS.map(tabSheet)).toBuffer();
}
