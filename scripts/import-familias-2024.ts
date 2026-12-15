// Importa as famílias da planilha do Vida Viva 2024 (aba FORMULÁRIO) para o evento "Vida Viva 2024".
// Uso: npm run db:import:2024 -- "<arquivo.xlsx>"            (prévia: só mostra o que faria)
//      npm run db:import:2024 -- "<arquivo.xlsx>" --gravar   (grava tudo numa transação)
//      (produção: db:import:2024:neon, lê só o .env.neon)
//
// Decisões (com o usuário, 10/11/2026):
// - LGPD: não importa igreja, estado civil nem "como conheceu" (religião é dado sensível; o resto não serve
//   ao atendimento). Anotações internas que falam de igreja também ficam de fora. Sem consentimento
//   registrado: a planilha não diz se houve, então a ficha fica "Não registrado" até o próximo atendimento.
// - Uma ficha por linha (mesmo telefone em mais de uma linha = fichas separadas, marcadas para conferir).
// - Filhos sem nome não viram pessoas: quantidade e idades vão na anotação do responsável.
// - Problemas (nascimento estranho, nome de uma palavra...) entram assim mesmo, com "CONFERIR:" na anotação.
// - Quem já está no banco com o mesmo nome e nascimento não é duplicado: só ganha a presença em 2024.
import "dotenv/config";
import { basename } from "node:path";
import { and, asc, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import { readRows, type Row } from "./planilha-2024";

const EVENT_NAME = "Vida Viva 2024";
// A planilha não traz a data do bazar: provisória, corrigir em /eventos.
const EVENT_DATE = "2024-12-01";
const VIA = "IMPORTACAO";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const write = args.includes("--gravar");
if (!file) {
  console.error('Informe a planilha: npm run db:import:2024 -- "VIDA VIVA 2024 - BAZAR - FINALIZADO.xlsx"');
  process.exit(1);
}

async function main(path: string) {
  const rows = await readRows(path);

  // Mesmo telefone em mais de uma linha: fichas separadas, mas marcadas para conferir.
  const byPhone = new Map<string, number[]>();
  for (const r of rows) if (r.phone) byPhone.set(r.phone, [...(byPhone.get(r.phone) ?? []), r.senha]);
  for (const r of rows) {
    const others = r.phone ? byPhone.get(r.phone)!.filter((s) => s !== r.senha) : [];
    if (others.length) r.check.push(`mesmo telefone da senha ${others.join(", ")} de 2024 (mesma casa?)`);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30_000 });
  const db = drizzle(pool, { schema });
  const host = new URL(process.env.DATABASE_URL ?? "postgres://x").hostname;

  try {
    // Já está no banco (mesmo nome e nascimento)? Não duplica: só marca a presença em 2024.
    const existing = await db
      .select({ familyId: schema.people.familyId, searchName: schema.people.searchName, birthDate: schema.people.birthDate })
      .from(schema.people)
      .where(inArray(schema.people.searchName, [...new Set(rows.map((r) => r.searchName))]));
    const match = (r: Row) => existing.find((e) => e.searchName === r.searchName && e.birthDate === r.birthDate && r.birthDate);
    const phones = [...byPhone.keys()];
    const phoneInDb = phones.length
      ? await db
          .select({ phone: schema.families.phone, code: schema.families.code })
          .from(schema.families)
          .where(inArray(schema.families.phone, phones))
      : [];

    const toLink = rows.filter((r) => match(r));
    const toCreate = rows.filter((r) => !match(r));
    for (const r of toCreate) {
      const same = phoneInDb.filter((p) => p.phone === r.phone).map((p) => p.code);
      if (same.length) r.check.push(`mesmo telefone da ficha nº ${same.join(", ")} já cadastrada`);
    }

    const flagged = toCreate.filter((r) => r.check.length);
    const reasons = new Map<string, number>();
    for (const r of flagged) for (const c of r.check) {
      const k = c.split(/\s[\d(]/)[0];
      reasons.set(k, (reasons.get(k) ?? 0) + 1);
    }

    console.log(`Banco: ${host}`);
    console.log(`Planilha: ${basename(path)} · ${rows.length} linhas`);
    console.log(`Fichas novas: ${toCreate.length} · já cadastradas (só ganham a presença em 2024): ${toLink.length}`);
    console.log(`Marcadas para conferir: ${flagged.length}`);
    for (const [k, n] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`  - ${k}: ${n}`);
    console.log(`Gênero preenchido: ${toCreate.filter((r) => r.gender).length} · telefone: ${toCreate.filter((r) => r.phone).length}`);

    if (!write) {
      console.log("\nPrévia: nada foi gravado. Para gravar, rode de novo com --gravar.");
    } else {
      // Quem aparece como responsável pela importação (presença e auditoria): o primeiro admin ativo.
      const admin = await db.query.users.findFirst({
        where: and(eq(schema.users.isAdmin, true), eq(schema.users.active, true)),
        orderBy: asc(schema.users.createdAt),
        columns: { id: true },
      });
      if (!admin) throw new Error("Nenhum admin ativo no banco (rode o db:seed antes).");

      const result = await db.transaction(async (tx) => {
        let event = await tx.query.events.findFirst({ where: eq(schema.events.name, EVENT_NAME) });
        if (event) {
          const done = await tx.query.attendances.findFirst({
            where: and(eq(schema.attendances.eventId, event.id), eq(schema.attendances.via, VIA)),
          });
          if (done) throw new Error(`O evento "${EVENT_NAME}" já tem famílias importadas. Nada foi gravado.`);
        } else {
          [event] = await tx
            .insert(schema.events)
            .values({ name: EVENT_NAME, date: EVENT_DATE, notes: "Criado pela importação da planilha do bazar de 2024. Conferir a data." })
            .returning();
        }

        // Na ordem da senha de 2024: o nº da ficha (serial) segue a mesma ordem.
        const ordered = [...toCreate].sort((a, b) => a.senha - b.senha);
        const families = await tx
          .insert(schema.families)
          .values(
            ordered.map((r) => ({
              status: "RAPIDO" as const,
              phone: r.phone,
              neighborhood: r.neighborhood,
              city: r.city,
              firstEventId: event.id,
              createdBy: admin.id,
            })),
          )
          .returning({ id: schema.families.id, code: schema.families.code });
        // O insert em massa devolve na ordem dos valores.
        await tx.insert(schema.people).values(
          ordered.map((r, i) => ({
            familyId: families[i].id,
            fullName: r.fullName,
            searchName: r.searchName,
            birthDate: r.birthDate,
            gender: r.gender,
            relationship: "RESPONSAVEL" as const,
            isResponsible: true,
            notes: r.check.length ? `${r.notes}\nCONFERIR: ${r.check.join("; ")}.` : r.notes,
          })),
        );

        const linked = [...new Set(toLink.map((r) => match(r)!.familyId))];
        await tx
          .insert(schema.attendances)
          .values([
            ...families.map((f) => ({ familyId: f.id, eventId: event.id, via: VIA, userId: admin.id })),
            ...linked.map((familyId) => ({ familyId, eventId: event.id, via: VIA, userId: admin.id })),
          ])
          .onConflictDoNothing();

        await tx.insert(schema.auditLogs).values({
          userId: admin.id,
          action: "IMPORT",
          entity: "family",
          entityId: event.id,
          details: { arquivo: basename(path), evento: EVENT_NAME, criadas: families.length, vinculadas: linked.length, conferir: flagged.length },
        });
        return { codes: families.map((f) => f.code), linked: linked.length };
      });
      console.log(
        `\nGravado: ${result.codes.length} fichas (nº ${result.codes[0]} a ${result.codes.at(-1)}), ${result.linked} já existentes com presença em 2024.`,
      );
      console.log(`Evento "${EVENT_NAME}" com data provisória ${EVENT_DATE}: corrija em /eventos.`);
    }
  } finally {
    await pool.end();
  }
}

main(file).catch((err) => {
  // Só a causa: a mensagem do Drizzle repete a consulta com os dados pessoais.
  const cause = (err as { cause?: { message?: string; code?: string; column?: string; constraint?: string } })?.cause;
  if (cause) console.error(`Erro do banco: ${cause.message} (código ${cause.code}${cause.column ? `, coluna ${cause.column}` : ""}${cause.constraint ? `, ${cause.constraint}` : ""})`);
  else console.error(err instanceof Error && !err.message.startsWith("Failed query") ? err.message : "Falha ao gravar (detalhe omitido).");
  console.error("Nada foi gravado.");
  process.exit(1);
});
