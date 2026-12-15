// Leitura da planilha do Vida Viva 2024 (aba FORMULÁRIO): usada pela importação e pelo cruzamento com 2026.
import { readFileSync } from "node:fs";
import { readSheet } from "read-excel-file/node";
import { normalizeName } from "../src/lib/text";

export const DEFAULT_CITY = "São Pedro da Aldeia";
const SHEET = "FORMULÁRIO";

// Grafia certa dos bairros (a planilha está em maiúsculas e sem alguns acentos).
const NEIGHBORHOODS: Record<string, string> = {
  "rua do fogo": "Rua do Fogo",
  "sao mateus": "São Mateus",
  "santo antonio": "Santo Antônio",
  "recanto do sol": "Recanto do Sol",
  "porto da aldeia": "Porto da Aldeia",
  "morro do milagre": "Morro do Milagre",
  flexeira: "Flexeira",
  "jardim das acacias": "Jardim das Acácias",
  "campo redondo": "Campo Redondo",
  "parque dos meninos": "Parque dos Meninos",
  queimados: "Queimados",
  fluminense: "Fluminense",
  botafogo: "Botafogo",
  balneario: "Balneário",
  "boa vista": "Boa Vista",
  cruz: "Cruz",
  "sao joao": "São João",
  "portal das flores": "Portal das Flores",
};
// Na coluna BAIRRO, estes são outra cidade (sem bairro).
const CITIES: Record<string, string> = { buzios: "Armação dos Búzios", "cabo frio": "Cabo Frio", "rio das ostras": "Rio das Ostras" };

const isBlank = (v: unknown) => v == null || String(v).trim() === "" || normalizeName(String(v)) === "nao informado";
const PARTICLES = new Set(["da", "de", "do", "das", "dos", "e"]);
const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((w, i) => (i > 0 && PARTICLES.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");

function birthDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const m = typeof v === "string" ? v.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/) : null;
  if (!m) return null;
  // Data que não existe (ex.: 31/11): fica sem nascimento, marcada para conferir.
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso ? iso : null;
}

// Idade no fim de 2024 (quando a ficha foi preenchida).
const ageIn2024 = (iso: string) => 2024 - Number(iso.slice(0, 4));

// O estado civil não é importado, mas a forma da palavra diz o gênero (solteira/solteiro).
function genderFrom(maritalStatus: unknown): "FEMININO" | "MASCULINO" | null {
  const s = normalizeName(String(maritalStatus ?? ""));
  if (/^(solteira|casada|viuva|divorciada)$/.test(s)) return "FEMININO";
  if (/^(solteiro|soltero|casado|viuvo|divorciado)$/.test(s)) return "MASCULINO";
  return null;
}

// Anotação interna que fala de igreja/fé é dado sensível: não entra.
const RELIGIOUS = /semeando|igreja|convert|evangel|culto|batiz/;
// "Como soube do Vida Viva" também não entra (decisão de minimizar).
const HOW_HEARD = /ficou sabendo|conheceu/;

export type Row = {
  senha: number;
  fullName: string;
  searchName: string;
  birthDate: string | null;
  gender: "FEMININO" | "MASCULINO" | null;
  phone: string | null;
  neighborhood: string | null;
  city: string;
  notes: string;
  check: string[];
};

export async function readRows(path: string): Promise<Row[]> {
  const sheet = await readSheet(readFileSync(path), SHEET);
  const head = sheet.findIndex((r) => r.some((c) => typeof c === "string" && normalizeName(c) === "nome"));
  if (head < 0) throw new Error(`Cabeçalho não encontrado na aba ${SHEET}`);
  const col = (label: string) => {
    const i = sheet[head].findIndex((c) => typeof c === "string" && normalizeName(c).startsWith(label));
    if (i < 0) throw new Error(`Coluna "${label}" não encontrada`);
    return i;
  };
  const c = {
    senha: col("senha"),
    nome: col("nome"),
    bairro: col("bairro"),
    nasc: col("data de nascimento"),
    civil: col("estado civil"),
    zap: col("whatsapp"),
    filhos: col("filhos"),
    idades: col("idade f"),
    notas: col("anotacoes"),
  };

  const rows: Row[] = [];
  for (const r of sheet.slice(head + 1)) {
    if (isBlank(r[c.nome])) continue;
    const check: string[] = [];
    const fullName = titleCase(String(r[c.nome]));
    if (!fullName.includes(" ")) check.push("nome incompleto (só uma palavra)");

    const birth = isBlank(r[c.nasc]) ? null : birthDate(r[c.nasc]);
    if (!birth) check.push(isBlank(r[c.nasc]) ? "sem data de nascimento" : `data de nascimento inválida na planilha (${String(r[c.nasc]).trim()})`);
    else {
      const age = ageIn2024(birth);
      if (age < 14 || age > 100) check.push(`data de nascimento (dá ${age} ${age === 1 ? "ano" : "anos"} em 2024)`);
    }

    const digits = isBlank(r[c.zap]) ? "" : String(r[c.zap]).replace(/\D/g, "");
    const phone = digits.length === 10 || digits.length === 11 ? digits : null;
    if (digits && !phone) check.push("telefone inválido");

    const place = isBlank(r[c.bairro]) ? "" : normalizeName(String(r[c.bairro]));
    const city = CITIES[place] ?? DEFAULT_CITY;
    const neighborhood = CITIES[place] ? null : place ? (NEIGHBORHOODS[place] ?? titleCase(place)) : null;
    if (!place) check.push("sem bairro");

    // Filhos: só quantidade e idades (sem nomes).
    const kids = isBlank(r[c.filhos]) ? null : Number(r[c.filhos]);
    const agesRaw = isBlank(r[c.idades]) ? "" : String(r[c.idades]);
    const ages = agesRaw.match(/\d+/g) ?? [];
    let kidsNote: string;
    if (kids === null) kidsNote = "Filhos: não informado.";
    else if (kids === 0 || normalizeName(agesRaw) === "nao possui") kidsNote = "Filhos: nenhum.";
    else kidsNote = `Filhos: ${kids}${ages.length ? ` (idades em 2024: ${ages.join(", ")})` : ""}.`;
    if (kids && ages.length && ages.length !== kids) check.push("quantidade de filhos e de idades não batem");

    const internal = isBlank(r[c.notas]) ? "" : String(r[c.notas]).trim();
    const keepInternal = internal && !RELIGIOUS.test(normalizeName(internal)) && !HOW_HEARD.test(normalizeName(internal));

    const senha = Number(r[c.senha]);
    rows.push({
      senha,
      fullName,
      searchName: normalizeName(fullName),
      birthDate: birth,
      gender: genderFrom(r[c.civil]),
      phone,
      neighborhood,
      city,
      notes: [`Planilha Vida Viva 2024 (senha ${senha}).`, kidsNote, keepInternal ? `Anotação 2024: ${internal}.` : ""]
        .filter(Boolean)
        .join(" "),
      check,
    });
  }
  return rows;
}
