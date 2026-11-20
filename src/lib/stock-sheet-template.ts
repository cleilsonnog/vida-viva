import "server-only";
import writeXlsxFile, { type Cell, type Row, type Sheet } from "write-excel-file/node";

// Modelo oficial do estoque de roupas (nov/2026): a "Ficha de controle de estoque" da equipe,
// uma aba por público e um bloco por tamanho. A importação (stock-import.ts) lê este mesmo formato:
// o nome da aba define gênero e faixa etária; a quantidade = Estoque atual + Entrada − Saída.

type Block = { size: string; reference?: string };
type Tab = { name: string; categories: string[]; blocks: Block[] };

const WOMEN = ["BLUSAS", "CALÇAS", "BERMUDAS", "SAIAS", "VESTIDOS", "MACACÕES", "MACAQUINHO", "CASACOS", "SHORTS"];
const MEN = ["CAMISETAS", "CAMISAS", "CALÇAS", "BERMUDAS", "SHORTS", "CASACOS"];
const LETTERS = ["P", "M", "G", "GG"].map((size) => ({ size }));

// Categorias e tamanhos de cada aba; a ficha de Feminino adulto veio da equipe, as outras seguem o mesmo jeito.
export const STOCK_SHEET_TABS: Tab[] = [
  {
    name: "Feminino adulto",
    categories: WOMEN,
    blocks: [
      { size: "P", reference: "36-38" },
      { size: "M", reference: "40-42" },
      { size: "G", reference: "44-46" },
      { size: "GG", reference: "48-50" },
      { size: "PLUS SIZE", reference: "52+" },
    ],
  },
  { name: "Masculino adulto", categories: MEN, blocks: [...LETTERS, { size: "PLUS SIZE" }] },
  { name: "Adolescente", categories: WOMEN, blocks: [{ size: "PP" }, ...LETTERS] },
  { name: "Infanto juvenil", categories: WOMEN, blocks: ["10", "12", "14", "16"].map((size) => ({ size })) },
  { name: "Infantil", categories: WOMEN, blocks: ["2", "4", "6", "8"].map((size) => ({ size })) },
  { name: "Bebê", categories: WOMEN, blocks: ["RN", "P", "M", "G"].map((size) => ({ size })) },
];

const HEADER = ["Categoria", "Tamanho", "Manequim Referência", "Estoque Atual (antes da entrada)", "Entrada", "Saída", "Saldo Final"];
const GREEN = "#2E7D32";
const border = { borderStyle: "thin", borderColor: "#BDBDBD" } as const;
const text = (value: string, style: object = {}): Cell => ({ value, type: String, ...border, ...style });
const formula = (value: string, style: object = {}): Cell => ({ value, type: "Formula", ...border, ...style });

function tabSheet(tab: Tab): Sheet<Buffer> {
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

  for (const block of tab.blocks) {
    data.push(HEADER.map((h) => text(h, { fontWeight: "bold", backgroundColor: "#E8F5E9", wrap: true, align: "center" })));
    const first = data.length + 1; // linhas do Excel começam em 1
    for (const category of tab.categories) {
      const n = data.length + 1;
      data.push([
        text(category),
        text(block.size, { align: "center" }),
        text(block.reference ?? "", { align: "center" }),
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
