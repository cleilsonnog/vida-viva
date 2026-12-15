// Cruza a planilha do Vida Viva 2024 com as famílias do sistema: quem de 2024 voltou? SÓ LÊ o banco.
// Uso: npm run db:cruzar:2024 -- "<arquivo.xlsx>"        (banco do .env)
//      npm run db:cruzar:2024:neon -- "<arquivo.xlsx>"   (produção, lê só o .env.neon)
//
// A planilha de 2024 só tem o responsável (filhos sem nome), então cada linha é comparada com TODAS as pessoas
// do sistema (a mãe de 2024 pode ser filha ou avó numa ficha de 2026). Critérios, do mais ao menos seguro:
//   1. mesmo nome completo e mesmo nascimento
//   2. mesmo nome completo (nascimento diferente ou faltando num dos lados)
//   3. mesmo primeiro e último nome e mesmo nascimento (nome do meio diferente ou abreviado)
//   4. mesmo telefone da família (últimos 8 dígitos)
// Fichas criadas pela própria importação de 2024 (anotação "Planilha Vida Viva 2024") ficam de fora.
// LGPD: o terminal mostra só números e nº de ficha; a lista com nomes vai para backups/ (fora do git, arquivo 600).
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { asc, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import { readRows, type Row } from "./planilha-2024";

const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!file) {
  console.error('Informe a planilha: npm run db:cruzar:2024 -- "VIDA VIVA 2024 - BAZAR - FINALIZADO.xlsx"');
  process.exit(1);
}

const PARTICLES = new Set(["da", "de", "do", "das", "dos", "e"]);
const firstLast = (name: string) => {
  const words = name.split(" ").filter((w) => !PARTICLES.has(w));
  return words.length >= 2 ? `${words[0]} ${words.at(-1)}` : null;
};
const tail8 = (phone: string | null) => (phone && phone.length >= 8 ? phone.slice(-8) : null);

const CRITERIA = [
  "nome e nascimento iguais",
  "nome igual (nascimento diferente ou faltando)",
  "primeiro e último nome + nascimento iguais",
  "mesmo telefone",
] as const;

type Person = { familyId: string; code: number; name: string; searchName: string; birthDate: string | null; phone: string | null };
type Match = { row: Row; person: Person; criterion: number };

async function main(path: string) {
  const rows = await readRows(path);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30_000 });
  const db = drizzle(pool, { schema });
  try {
    console.log(`Banco: ${new URL(process.env.DATABASE_URL ?? "").hostname}`);
    const { people, families, attendances, events } = schema;

    // Pessoas das fichas de verdade: sem as importadas de 2024 e sem as anonimizadas.
    const imported = sql`exists (select 1 from ${people} p2 where p2.family_id = ${families.id} and p2.notes like 'Planilha Vida Viva 2024%')`;
    const list: Person[] = await db
      .select({
        familyId: families.id,
        code: families.code,
        name: people.fullName,
        searchName: people.searchName,
        birthDate: people.birthDate,
        phone: families.phone,
      })
      .from(people)
      .innerJoin(families, eq(families.id, people.familyId))
      .where(sql`${isNull(families.anonymizedAt)} and not ${imported}`);

    // Em que eventos cada família esteve (presença), para saber QUANDO voltou.
    const presence = await db
      .select({ familyId: attendances.familyId, name: events.name, date: events.date })
      .from(attendances)
      .innerJoin(events, eq(events.id, attendances.eventId))
      .orderBy(asc(events.date));
    const eventsOf = new Map<string, string[]>();
    for (const p of presence) {
      eventsOf.set(p.familyId, [...(eventsOf.get(p.familyId) ?? []), `${p.name.replace(" (demo)", "")} ${p.date.split("-").reverse().join("/")}`]);
    }

    const matches: Match[] = [];
    for (const row of rows) {
      const fl = firstLast(row.searchName);
      const phone = tail8(row.phone);
      const tests: ((p: Person) => boolean)[] = [
        (p) => p.searchName === row.searchName && !!row.birthDate && p.birthDate === row.birthDate,
        (p) => p.searchName === row.searchName,
        (p) => !!fl && firstLast(p.searchName) === fl && !!row.birthDate && p.birthDate === row.birthDate,
        (p) => !!phone && tail8(p.phone) === phone,
      ];
      // O critério mais seguro que achar alguém; várias famílias no mesmo critério = todas (conferir à mão).
      for (const [criterion, test] of tests.entries()) {
        const found = list.filter(test);
        const byFamily = [...new Map(found.map((p) => [p.familyId, p])).values()];
        if (byFamily.length) {
          for (const person of byFamily) matches.push({ row, person, criterion });
          break;
        }
      }
    }

    const rowsFound = new Set(matches.map((m) => m.row.senha));
    const familiesFound = new Set(matches.map((m) => m.person.familyId));
    const totalFamilies = new Set(list.map((p) => p.familyId)).size;
    const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");

    console.log(`Planilha 2024: ${rows.length} famílias · Sistema: ${totalFamilies} fichas (sem as importadas de 2024)\n`);
    console.log(`Famílias de 2024 encontradas no sistema: ${rowsFound.size} de ${rows.length} (${pct(rowsFound.size, rows.length)})`);
    console.log(`Fichas do sistema que já vinham de 2024: ${familiesFound.size} de ${totalFamilies} (${pct(familiesFound.size, totalFamilies)})\n`);
    console.log("Por critério (o mais seguro de cada linha):");
    CRITERIA.forEach((label, i) => {
      const n = new Set(matches.filter((m) => m.criterion === i).map((m) => m.row.senha)).size;
      console.log(`  ${i + 1}. ${label}: ${n}`);
    });
    const ambiguous = [...rowsFound].filter((s) => new Set(matches.filter((m) => m.row.senha === s).map((m) => m.person.familyId)).size > 1);
    if (ambiguous.length) console.log(`  (${ambiguous.length} linhas de 2024 batem com mais de uma ficha: conferir)`);

    // Em quais eventos de agora essas famílias estiveram.
    const perEvent = new Map<string, number>();
    for (const id of familiesFound) for (const e of new Set(eventsOf.get(id) ?? ["sem presença registrada"])) perEvent.set(e, (perEvent.get(e) ?? 0) + 1);
    console.log("\nEssas fichas estiveram em:");
    for (const [e, n] of perEvent) console.log(`  ${e}: ${n}`);

    // Lista com nomes: só no arquivo (dados pessoais).
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [
      ["Senha 2024", "Nome em 2024", "Nascimento 2024", "Ficha nº", "Nome no sistema", "Nascimento no sistema", "Critério", "Eventos"].map(esc).join(";"),
      ...matches
        .sort((a, b) => a.criterion - b.criterion || a.row.senha - b.row.senha)
        .map((m) =>
          [
            m.row.senha,
            m.row.fullName,
            m.row.birthDate?.split("-").reverse().join("/"),
            m.person.code,
            m.person.name,
            m.person.birthDate?.split("-").reverse().join("/"),
            CRITERIA[m.criterion],
            (eventsOf.get(m.person.familyId) ?? []).join(", "),
          ]
            .map(esc)
            .join(";"),
        ),
    ].join("\r\n");
    mkdirSync("backups", { recursive: true });
    const out = `backups/cruzamento-2024-${new Date().toISOString().slice(0, 10)}.csv`;
    // BOM: o Excel abre com acento certo.
    writeFileSync(out, `﻿${csv}\r\n`, { mode: 0o600 });
    console.log(`\nLista com os nomes (dados pessoais, não compartilhar): ${out}`);
  } finally {
    await pool.end();
  }
}

main(file).catch((err) => {
  console.error(err instanceof Error && !err.message.startsWith("Failed query") ? err.message : "Falha na consulta (detalhe omitido).");
  process.exit(1);
});
