// Dados de demonstração para ver o sistema funcionando. NÃO rodar em produção.
// Uso: npm run db:demo          (povoa)
//      npm run db:demo:apagar   (remove só o que este script criou)
// Tudo fica preso a voluntários com e-mail @demo.vidaviva.local e a eventos "(demo)".
import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, inArray, like, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import { normalizeName } from "../src/lib/text";

const DOMAIN = "@demo.vidaviva.local";
const PASSWORD = "demo1234";
const EVENT_TAG = "(demo)";
// Estoque mínimo calculado do saldo final: "acima" fica OK, "abaixo" aparece como "Acabando".
const MIN_STOCK: Record<string, "acima" | "abaixo"> = {
  Calçado: "acima",
  "Agasalho / Casaco": "abaixo",
  Brinquedo: "acima",
  "Cesta básica": "abaixo",
};

type Area = (typeof schema.areaEnum.enumValues)[number];
type Gender = (typeof schema.itemGenderEnum.enumValues)[number];
type AgeGroup = (typeof schema.ageGroupEnum.enumValues)[number];

// Trava: a demo só roda contra um banco local, para nunca sujar a produção (Neon).
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];
const demoHost = (() => {
  try {
    return new URL(process.env.DATABASE_URL ?? "").hostname;
  } catch {
    return "";
  }
})();
if (!LOCAL_HOSTS.includes(demoHost) && process.env.ALLOW_DEMO !== "1") {
  console.error(
    `Abortado: DATABASE_URL aponta para "${demoHost || "(vazio)"}", que não é um banco local.\n` +
      "A demonstração só roda em localhost. Se for mesmo um banco de testes, use ALLOW_DEMO=1.",
  );
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema });

// Sorteio com semente fixa: rodar de novo gera os mesmos dados.
let seed = 20261212;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
const chance = (p: number) => rand() < p;
const at = (date: string, hour = int(9, 16)) => new Date(`${date}T${String(hour).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00-03:00`);
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00-03:00`);
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
};

const FEMALE = ["Maria", "Ana", "Francisca", "Antônia", "Adriana", "Juliana", "Márcia", "Fernanda", "Patrícia", "Aline", "Sandra", "Camila", "Luciana", "Jéssica", "Vanessa", "Rosângela", "Daniela", "Simone"];
const MALE = ["José", "João", "Antônio", "Francisco", "Carlos", "Paulo", "Pedro", "Lucas", "Marcos", "Luiz", "Gabriel", "Rafael", "Daniel", "Marcelo", "Bruno", "Eduardo"];
const KIDS_F = ["Alice", "Helena", "Laura", "Valentina", "Sophia", "Manuela", "Isabela", "Lívia", "Cecília", "Yasmin"];
const KIDS_M = ["Miguel", "Arthur", "Heitor", "Théo", "Davi", "Bernardo", "Gael", "Samuel", "Enzo", "Pietro"];
const SURNAMES = ["Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves", "Pereira", "Lima", "Gomes", "Costa", "Ribeiro", "Martins", "Carvalho", "Araújo", "Barbosa", "Rocha", "Dias", "Nascimento", "Moreira"];
const NEIGHBORHOODS = ["Jardim Esperança", "Vila Nova", "Parque das Flores", "Centro", "Jardim Primavera", "Vila São José", "Conjunto Habitacional Sol Nascente", "Morro do Cruzeiro"];
const DONORS = ["Campanha da Igreja Semeando Família", "Supermercado Bom Preço", "Doação anônima", "Escola Municipal Monteiro Lobato", "Família Oliveira", "Loja Moda Center", "Grupo de Jovens", "Empresa Transportes Rápido", null];

async function clear() {
  const demoUsers = (await db.select({ id: schema.users.id }).from(schema.users).where(like(schema.users.email, `%${DOMAIN}`))).map((u) => u.id);
  const demoEvents = (await db.select({ id: schema.events.id }).from(schema.events).where(like(schema.events.name, `%${EVENT_TAG}`))).map((e) => e.id);
  if (demoUsers.length === 0 && demoEvents.length === 0) {
    console.log("Não há dados de demonstração.");
    return;
  }
  await db.transaction(async (tx) => {
    if (demoUsers.length) {
      const families = (
        await tx.select({ id: schema.families.id }).from(schema.families).where(inArray(schema.families.createdBy, demoUsers))
      ).map((f) => f.id);
      await tx.delete(schema.stockMovements).where(inArray(schema.stockMovements.userId, demoUsers));
      // Barracas criadas pela demo: movimentos de outras pessoas nelas perdem só o vínculo.
      const demoBooths = tx.select({ id: schema.booths.id }).from(schema.booths).where(inArray(schema.booths.createdBy, demoUsers));
      await tx.update(schema.stockMovements).set({ boothId: null }).where(inArray(schema.stockMovements.boothId, demoBooths));
      await tx.delete(schema.booths).where(inArray(schema.booths.createdBy, demoUsers));
      if (families.length) {
        // Entregas de qualquer pessoa para famílias de demonstração também saem.
        await tx.delete(schema.stockMovements).where(
          inArray(
            schema.stockMovements.distributionId,
            tx.select({ id: schema.distributions.id }).from(schema.distributions).where(inArray(schema.distributions.familyId, families)),
          ),
        );
        await tx.delete(schema.distributions).where(inArray(schema.distributions.familyId, families));
      }
      await tx.delete(schema.distributions).where(inArray(schema.distributions.userId, demoUsers));
      await tx.delete(schema.donationBatches).where(inArray(schema.donationBatches.userId, demoUsers));
      await tx.delete(schema.followUps).where(inArray(schema.followUps.userId, demoUsers));
      // Presença marcada por um login de demonstração em família real (as da demo saem junto com elas).
      await tx.delete(schema.attendances).where(inArray(schema.attendances.userId, demoUsers));
      await tx.delete(schema.services).where(inArray(schema.services.userId, demoUsers));
      await tx.delete(schema.surveyResponses).where(inArray(schema.surveyResponses.userId, demoUsers));
      if (families.length) await tx.delete(schema.families).where(inArray(schema.families.id, families));
      // Família real revisada por um login de demonstração: perde só a marca de quem revisou.
      await tx.update(schema.families).set({ socialUpdatedBy: null }).where(inArray(schema.families.socialUpdatedBy, demoUsers));
      // Escalados por um voluntário de demonstração (em qualquer evento) também saem.
      await tx.delete(schema.volunteerAssignments).where(inArray(schema.volunteerAssignments.createdBy, demoUsers));
      await tx.delete(schema.auditLogs).where(inArray(schema.auditLogs.userId, demoUsers));
      await tx.delete(schema.users).where(inArray(schema.users.id, demoUsers));
    }
    if (demoEvents.length) {
      // O que outra pessoa lançou durante o evento de demonstração fica, só perde o vínculo.
      await tx.update(schema.stockMovements).set({ eventId: null }).where(inArray(schema.stockMovements.eventId, demoEvents));
      await tx.update(schema.distributions).set({ eventId: null }).where(inArray(schema.distributions.eventId, demoEvents));
      await tx.update(schema.services).set({ eventId: null }).where(inArray(schema.services.eventId, demoEvents));
      await tx.update(schema.families).set({ firstEventId: null }).where(inArray(schema.families.firstEventId, demoEvents));
      await tx.delete(schema.events).where(inArray(schema.events.id, demoEvents));
    }
    // Variantes que ficaram sem uso, e os mínimos que este script definiu.
    await tx.execute(sql`
      delete from ${schema.items} i
      where not exists (select 1 from ${schema.stockMovements} m where m.item_id = i.id)
        and not exists (select 1 from ${schema.distributionLines} l where l.item_id = i.id)
        and i.category_id not in (select id from ${schema.categories} where name = 'Cesta básica')`);
    await tx
      .update(schema.categories)
      .set({ minStock: null })
      .where(inArray(schema.categories.name, Object.keys(MIN_STOCK)));
  });
  console.log("Dados de demonstração apagados.");
}

// --- Pesquisa de satisfação --------------------------------------------------
// Respostas fictícias com proporções plausíveis: nota alta na maioria, espera longa puxa a nota para baixo.
const weighted = <T extends string>(table: [T, number][]): T => {
  let r = rand() * table.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of table) if ((r -= w) < 0) return v;
  return table[table.length - 1][0];
};
const IMPACTS = [
  "Esperança. Saber que alguém se importa com a gente.",
  "Roupa para os meus filhos irem para a escola.",
  "Fui muito bem recebida, me senti em casa.",
  "Ajudou muito neste mês difícil.",
  "Consegui orientação para o benefício da minha mãe.",
  "As crianças amaram o espaço Kids.",
  "Um dia de alegria para toda a família.",
  "A cesta veio na hora certa.",
  "Fiz amizades e conheci a igreja.",
  "Me senti valorizada com o corte de cabelo.",
  "Dignidade.",
  "Paz no coração.",
  "Aprendi sobre meus direitos.",
  "Agora sei onde procurar ajuda.",
];

function surveyRows(eventId: string, date: string, count: number, appliers: string[], returning: boolean) {
  return Array.from({ length: count }, () => {
    const wait = chance(0.06) ? null : weighted<"RAPIDA" | "NORMAL" | "DEMORADA">([["RAPIDA", 40], ["NORMAL", 45], ["DEMORADA", 15]]);
    const rating = chance(0.04)
      ? null
      : Number(
          wait === "DEMORADA"
            ? weighted([["5", 25], ["4", 35], ["3", 25], ["2", 10], ["1", 5]])
            : weighted([["5", 60], ["4", 28], ["3", 9], ["2", 2], ["1", 1]]),
        );
    const happy = rating === null || rating >= 4;
    const yesNo = () =>
      chance(0.05) ? null : happy ? weighted([["SIM", 90], ["TALVEZ", 9], ["NAO", 1]]) : weighted([["SIM", 45], ["TALVEZ", 40], ["NAO", 15]]);
    const howMany = Number(weighted([["1", 45], ["2", 40], ["3", 15]]));
    const helped = [
      ...new Set(
        Array.from({ length: howMany }, () =>
          weighted([["ROUPAS", 35], ["CESTAS", 20], ["KIDS", 18], ["SAUDE", 12], ["BELEZA", 10], ["JURIDICO", 5]]),
        ),
      ),
    ];
    return {
      eventId,
      heardFrom: chance(0.05)
        ? null
        : weighted([["IGREJA", 32], ["AMIGO", 26], ["REDES", 16], ["ESCOLA_SAUDE", 10], ["JA_PARTICIPOU", returning ? 18 : 4], ["OUTRO", 4]]),
      ageRange: chance(0.07) ? null : weighted([["ATE_17", 6], ["18_29", 20], ["30_44", 36], ["45_59", 24], ["60_MAIS", 14]]),
      rating,
      helped: chance(0.06) ? [] : helped,
      wait,
      wouldReturn: yesNo(),
      wouldRecommend: yesNo(),
      church: chance(0.06) ? null : weighted([["EVANGELICA", 44], ["CATOLICA", 30], ["OUTRA", 5], ["NAO", 13], ["NAO_INFORMA", 8]]),
      impact: chance(0.45) ? pick(IMPACTS) : null,
      userId: pick(appliers),
      createdAt: at(date, int(10, 14)),
    };
  });
}

// `--pesquisa`: só acrescenta as respostas a uma demonstração que já existe (sem recriar o resto).
async function addSurveyOnly() {
  const users_ = await db.select({ id: schema.users.id }).from(schema.users).where(like(schema.users.email, `%${DOMAIN}`));
  const events_ = await db
    .select({ id: schema.events.id, name: schema.events.name, date: schema.events.date })
    .from(schema.events)
    .where(like(schema.events.name, `%${EVENT_TAG}`));
  const oct = events_.find((e) => e.name.includes("Outubro"));
  const nov = events_.find((e) => e.name.includes("Novembro"));
  if (!users_.length || !oct || !nov) {
    console.log("Não há demonstração. Rode `npm run db:demo` (já inclui a pesquisa).");
    return;
  }
  const ids = users_.map((u) => u.id);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.surveyResponses)
    .where(inArray(schema.surveyResponses.userId, ids));
  if (n > 0) {
    console.log(`A demonstração já tem ${n} respostas de pesquisa.`);
    return;
  }
  const rows = [...surveyRows(oct.id, oct.date, 46, ids, false), ...surveyRows(nov.id, nov.date, 31, ids, true)];
  await db.insert(schema.surveyResponses).values(rows);
  console.log(`Pesquisa: ${rows.length} respostas (outubro e novembro).`);
}

async function populate() {
  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(like(schema.users.email, `%${DOMAIN}`));
  if (existing.length) {
    console.log("Já existem dados de demonstração. Rode `npm run db:demo:apagar` antes.");
    return;
  }

  // --- Voluntários -----------------------------------------------------------
  const hash = await bcrypt.hash(PASSWORD, 10);
  const people_: { key: string; name: string; areas: [Area, "COORDENADOR" | "VOLUNTARIO"][] }[] = [
    { key: "joana", name: "Joana Ferreira", areas: [["CADASTRO", "COORDENADOR"]] },
    { key: "marta", name: "Marta Souza", areas: [["ROUPAS", "COORDENADOR"], ["CADASTRO", "VOLUNTARIO"]] },
    { key: "paulo", name: "Paulo Lima", areas: [["KIDS", "COORDENADOR"]] },
    { key: "rita", name: "Rita Alves", areas: [["CESTAS", "COORDENADOR"]] },
    { key: "lucas", name: "Lucas Rocha", areas: [["ROUPAS", "VOLUNTARIO"]] },
    { key: "bia", name: "Beatriz Gomes", areas: [["KIDS", "VOLUNTARIO"], ["ROUPAS", "VOLUNTARIO"]] },
    { key: "carlos", name: "Carlos Dias", areas: [["CESTAS", "VOLUNTARIO"], ["CADASTRO", "VOLUNTARIO"]] },
    { key: "lia", name: "Dra. Lia Moreira", areas: [["SAUDE", "COORDENADOR"]] },
    { key: "rui", name: "Dr. Rui Fernandes", areas: [["JURIDICO", "COORDENADOR"]] },
    { key: "nina", name: "Nina Araújo", areas: [["BELEZA", "COORDENADOR"]] },
    { key: "sonia", name: "Sônia Ribeiro", areas: [["SOCIAL", "COORDENADOR"]] },
    { key: "helena", name: "Helena Castro", areas: [["ACOMPANHAMENTO", "COORDENADOR"]] },
  ];
  const U: Record<string, string> = {};
  for (const p of people_) {
    const [u] = await db
      .insert(schema.users)
      .values({ name: p.name, email: `${p.key}${DOMAIN}`, passwordHash: hash })
      .returning({ id: schema.users.id });
    U[p.key] = u.id;
    await db.insert(schema.userAreas).values(p.areas.map(([area, role]) => ({ userId: u.id, area, role })));
  }
  const areaUsers: Record<Area, string[]> = {
    CADASTRO: [U.joana, U.marta, U.carlos],
    ROUPAS: [U.marta, U.lucas, U.bia],
    KIDS: [U.paulo, U.bia],
    CESTAS: [U.rita, U.carlos],
    SAUDE: [U.lia],
    JURIDICO: [U.rui],
    BELEZA: [U.nina, U.bia],
    SOCIAL: [U.sonia],
    ACOMPANHAMENTO: [U.helena],
  };

  // --- Eventos ---------------------------------------------------------------
  const octDate = "2026-10-17";
  await db.update(schema.events).set({ active: false });
  const [oct] = await db
    .insert(schema.events)
    .values({ name: `Ação Vida Viva — Outubro ${EVENT_TAG}`, date: octDate, active: false })
    .returning({ id: schema.events.id });
  const [nov] = await db
    .insert(schema.events)
    .values({ name: `Ação Vida Viva — Novembro ${EVENT_TAG}`, date: today, active: true })
    .returning({ id: schema.events.id });

  // --- Catálogo: variantes ---------------------------------------------------
  const cats = await db.select().from(schema.categories);
  const cat = (area: Area, name: string) => cats.find((c) => c.area === area && c.name === name)!;
  const variantSpec: [Area, string, Gender, AgeGroup, string[]][] = [
    ["ROUPAS", "Camiseta / Blusa", "FEMININO", "ADULTO", ["P", "M", "G", "GG"]],
    ["ROUPAS", "Camiseta / Blusa", "MASCULINO", "ADULTO", ["M", "G", "GG"]],
    ["ROUPAS", "Camiseta / Blusa", "UNISSEX", "INFANTIL", ["4", "6", "8", "10", "12"]],
    ["ROUPAS", "Calça", "FEMININO", "ADULTO", ["38", "40", "42", "44"]],
    ["ROUPAS", "Calça", "MASCULINO", "ADULTO", ["40", "42", "44"]],
    ["ROUPAS", "Calça", "UNISSEX", "INFANTIL", ["6", "8", "10", "12"]],
    ["ROUPAS", "Bermuda", "MASCULINO", "ADULTO", ["M", "G"]],
    ["ROUPAS", "Short", "UNISSEX", "INFANTIL", ["6", "8", "10"]],
    ["ROUPAS", "Vestido", "FEMININO", "ADULTO", ["M", "G"]],
    ["ROUPAS", "Vestido", "FEMININO", "INFANTIL", ["4", "6", "8"]],
    ["ROUPAS", "Agasalho / Casaco", "UNISSEX", "ADULTO", ["M", "G", "GG"]],
    ["ROUPAS", "Agasalho / Casaco", "UNISSEX", "INFANTIL", ["6", "8", "10"]],
    ["ROUPAS", "Calçado", "FEMININO", "ADULTO", ["35", "36", "37", "38"]],
    ["ROUPAS", "Calçado", "MASCULINO", "ADULTO", ["39", "40", "41", "42"]],
    ["ROUPAS", "Calçado", "UNISSEX", "INFANTIL", ["24", "26", "28", "30"]],
    ["ROUPAS", "Roupa de bebê", "UNISSEX", "BEBE", ["RN", "0-3M", "3-6M", "6-9M"]],
    ["ROUPAS", "Cama, mesa e banho", "UNISSEX", "TODAS", [""]],
    ["ROUPAS", "Acessório (bolsa, cinto, boné)", "UNISSEX", "TODAS", [""]],
    ["KIDS", "Brinquedo", "UNISSEX", "BEBE", [""]],
    ["KIDS", "Brinquedo", "UNISSEX", "INFANTIL", [""]],
    ["KIDS", "Brinquedo", "FEMININO", "INFANTIL", [""]],
    ["KIDS", "Brinquedo", "MASCULINO", "INFANTIL", [""]],
    ["KIDS", "Brinquedo", "UNISSEX", "JUVENIL", [""]],
    ["KIDS", "Livro / Material escolar", "UNISSEX", "INFANTIL", [""]],
    ["KIDS", "Livro / Material escolar", "UNISSEX", "JUVENIL", [""]],
  ];
  await db
    .insert(schema.items)
    .values(
      variantSpec.flatMap(([area, name, gender, ageGroup, sizes]) =>
        sizes.map((size) => ({ categoryId: cat(area, name).id, gender, ageGroup, size })),
      ),
    )
    .onConflictDoNothing();
  const allItems = await db
    .select({ id: schema.items.id, categoryId: schema.items.categoryId, gender: schema.items.gender, ageGroup: schema.items.ageGroup, size: schema.items.size, area: schema.categories.area, name: schema.categories.name })
    .from(schema.items)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.items.categoryId));
  const variantsOf = (area: Area) =>
    allItems.filter(
      (i) => i.area === area && variantSpec.some(([a, n, g, ag, s]) => a === area && n === i.name && g === i.gender && ag === i.ageGroup && s.includes(i.size)),
    );
  const basket = allItems.find((i) => i.name === "Cesta básica")!;

  // Saldo em memória: nenhuma saída gerada passa do que entrou.
  const balance = new Map<string, number>();
  const movements: (typeof schema.stockMovements.$inferInsert)[] = [];
  const batches: (typeof schema.donationBatches.$inferInsert)[] = [];
  const dists: (typeof schema.distributions.$inferInsert)[] = [];
  const lines: (typeof schema.distributionLines.$inferInsert)[] = [];

  function donate(area: Area, date: string, count: number, qty: [number, number]) {
    const id = randomUUID();
    const userId = pick(areaUsers[area]);
    const createdAt = at(date);
    batches.push({ id, area, receivedAt: date, donor: pick(DONORS), userId, createdAt, notes: chance(0.2) ? "Triagem feita no sábado" : null });
    const pool_ = area === "CESTAS" ? [basket] : variantsOf(area);
    const chosen = new Set<string>();
    for (let i = 0; i < count; i++) chosen.add(pick(pool_).id);
    for (const itemId of chosen) {
      const quantity = int(...qty);
      balance.set(itemId, (balance.get(itemId) ?? 0) + quantity);
      movements.push({ itemId, quantity, type: "ENTRADA_DOACAO", batchId: id, userId, createdAt, eventId: date === octDate ? oct.id : date === today ? nov.id : null });
    }
  }

  function deliver(opts: {
    area: Area;
    familyId: string;
    personId?: string | null;
    eventId: string | null;
    date: string;
    items: { id: string; qty: number }[];
    referenceMonth?: string;
    override?: string;
  }) {
    const ok = opts.items.filter((i) => (balance.get(i.id) ?? 0) >= i.qty);
    if (ok.length === 0) return false;
    const id = randomUUID();
    const userId = pick(areaUsers[opts.area]);
    const createdAt = at(opts.date);
    dists.push({
      id,
      area: opts.area,
      eventId: opts.eventId,
      familyId: opts.familyId,
      personId: opts.personId ?? null,
      referenceMonth: opts.referenceMonth ?? null,
      userId,
      overrideBy: opts.override ? areaUsers[opts.area][0] : null,
      overrideReason: opts.override ?? null,
      createdAt,
    });
    for (const it of ok) {
      balance.set(it.id, balance.get(it.id)! - it.qty);
      lines.push({ distributionId: id, itemId: it.id, quantity: it.qty });
      movements.push({ itemId: it.id, quantity: -it.qty, type: "SAIDA_ENTREGA", eventId: opts.eventId, distributionId: id, userId, createdAt });
    }
    return true;
  }

  // --- Famílias ----------------------------------------------------------------
  type Member = { id: string; age: number; gender: "FEMININO" | "MASCULINO"; responsible: boolean };
  const famRows: (typeof schema.families.$inferInsert)[] = [];
  const peopleRows: (typeof schema.people.$inferInsert)[] = [];
  const families: { id: string; members: Member[]; firstEvent: "oct" | "nov" }[] = [];
  const birth = (age: number, ref: string) => `${Number(ref.slice(0, 4)) - age}-${String(int(1, 12)).padStart(2, "0")}-${String(int(1, 28)).padStart(2, "0")}`;
  const adultSizes = (g: string) => ({
    shirtSize: pick(["P", "M", "G", "GG"]),
    pantsSize: pick(g === "FEMININO" ? ["38", "40", "42", "44"] : ["40", "42", "44"]),
    shoeSize: pick(g === "FEMININO" ? ["35", "36", "37", "38"] : ["39", "40", "41", "42"]),
  });
  const kidSizes = (age: number) =>
    age < 2 ? {} : { shirtSize: String(Math.min(12, Math.max(4, age + (age % 2)))), pantsSize: String(Math.min(12, Math.max(6, age + (age % 2)))), shoeSize: String(Math.min(30, 20 + age)) };

  for (let f = 0; f < 40; f++) {
    const id = randomUUID();
    const firstEvent = f < 30 ? "oct" : "nov";
    const regDate = firstEvent === "oct" ? octDate : today;
    const surname = pick(SURNAMES);
    const complete = chance(0.7);
    famRows.push({
      id,
      status: complete ? "COMPLETO" : "RAPIDO",
      phone: `119${int(10000000, 99999999)}`,
      neighborhood: pick(NEIGHBORHOODS),
      city: "São Paulo",
      street: complete ? `Rua ${pick(SURNAMES)} ${pick(["da Silva", "Neto", "Filho", ""])}`.trim() : null,
      number: complete ? String(int(10, 999)) : null,
      incomeRange: complete ? pick(["SEM_RENDA", "ATE_MEIO_SM", "MEIO_A_1_SM", "1_A_2_SM"] as const) : "NAO_INFORMADO",
      housing: complete ? pick(["ALUGADA", "CEDIDA", "PROPRIA", "OCUPACAO"] as const) : null,
      governmentBenefits: complete && chance(0.6) ? pick(["Bolsa Família", "BPC", "Bolsa Família e Auxílio Gás"]) : null,
      socialNotes: complete && chance(0.3) ? "Família acompanhada pela assistente social. Demonstração." : null,
      consentAt: at(regDate),
      consentVersion: "2026-11-v1",
      consentCollectedBy: U.joana,
      // Algumas famílias de membros da igreja (sem sorteio, para não mudar o resto da demo).
      ...(f % 6 === 0 && { churchMemberAt: at(regDate), churchMemberBy: U.joana }),
      firstEventId: firstEvent === "oct" ? oct.id : nov.id,
      createdBy: pick(areaUsers.CADASTRO),
      createdAt: at(regDate),
    });

    const members: Member[] = [];
    const add = (fullName: string, age: number, gender: "FEMININO" | "MASCULINO", relationship: (typeof schema.relationshipEnum.enumValues)[number], responsible = false) => {
      const pid = randomUUID();
      members.push({ id: pid, age, gender, responsible });
      peopleRows.push({
        id: pid,
        familyId: id,
        fullName,
        searchName: normalizeName(fullName),
        birthDate: birth(age, regDate),
        gender,
        relationship,
        isResponsible: responsible,
        ...(age >= 16 ? adultSizes(gender) : kidSizes(age)),
      });
    };
    const respGender = chance(0.8) ? "FEMININO" : "MASCULINO";
    add(`${pick(respGender === "FEMININO" ? FEMALE : MALE)} ${pick(SURNAMES)} ${surname}`, int(22, 58), respGender, "RESPONSAVEL", true);
    if (chance(0.4)) {
      const g = respGender === "FEMININO" ? "MASCULINO" : "FEMININO";
      add(`${pick(g === "FEMININO" ? FEMALE : MALE)} ${surname}`, int(24, 60), g, "CONJUGE");
    }
    for (let k = 0, n = int(0, 4); k < n; k++) {
      const g = chance(0.5) ? "FEMININO" : "MASCULINO";
      add(`${pick(g === "FEMININO" ? KIDS_F : KIDS_M)} ${surname}`, int(0, 16), g, "FILHO");
    }
    if (chance(0.15)) add(`${pick(FEMALE)} ${pick(SURNAMES)}`, int(62, 80), "FEMININO", "PAI_MAE");
    families.push({ id, members, firstEvent });
  }

  // O que serve para cada pessoa: faixa etária pela idade, gênero dela ou unissex.
  const fits = (m: Member, i: (typeof allItems)[number]) => {
    const age: AgeGroup = m.age < 2 ? "BEBE" : m.age < 13 ? "INFANTIL" : m.age < 16 ? "JUVENIL" : "ADULTO";
    const wanted = i.area === "ROUPAS" && age === "JUVENIL" ? "ADULTO" : age;
    return (i.ageGroup === wanted || i.ageGroup === "TODAS") && (i.gender === m.gender || i.gender === "UNISSEX");
  };
  const available = (area: Area, m: Member) => variantsOf(area).filter((i) => fits(m, i) && (balance.get(i.id) ?? 0) > 0);

  function shop(family: (typeof families)[number], eventId: string, date: string) {
    // Às vezes a família leva tudo junto, sem dizer para quem.
    if (chance(0.15)) {
      const pool_ = variantsOf("ROUPAS").filter((i) => (balance.get(i.id) ?? 0) > 0 && i.name !== "Calçado");
      if (pool_.length) deliver({ area: "ROUPAS", familyId: family.id, eventId, date, items: [{ id: pick(pool_).id, qty: int(2, 3) }] });
    } else {
      for (const m of family.members) {
        const opts = available("ROUPAS", m);
        if (!opts.length) continue;
        const shoes = opts.filter((i) => i.name === "Calçado");
        const clothes = opts.filter((i) => i.name !== "Calçado");
        const items = new Map<string, number>();
        for (let k = 0, n = int(1, 3); k < n && clothes.length; k++) items.set(pick(clothes).id, 1);
        if (shoes.length && chance(0.4)) items.set(pick(shoes).id, 1);
        deliver({ area: "ROUPAS", familyId: family.id, personId: m.id, eventId, date, items: [...items].map(([id, qty]) => ({ id, qty })) });
      }
    }
    for (const m of family.members.filter((x) => x.age <= 14)) {
      const opts = available("KIDS", m);
      if (opts.length && chance(0.85)) {
        deliver({ area: "KIDS", familyId: family.id, personId: m.id, eventId, date, items: [{ id: pick(opts).id, qty: 1 }] });
      }
    }
  }

  // --- Linha do tempo ----------------------------------------------------------
  // Antes do evento de outubro: arrecadação.
  for (let d = 0; d < 10; d++) donate("ROUPAS", addDays("2026-09-20", d * 3), int(6, 12), [4, 14]);
  for (let d = 0; d < 5; d++) donate("KIDS", addDays("2026-09-22", d * 5), int(4, 7), [3, 10]);
  for (let d = 0; d < 3; d++) donate("CESTAS", addDays("2026-09-25", d * 7), 1, [8, 14]);
  donate("ROUPAS", octDate, 8, [3, 8]); // chegou no próprio dia

  // Evento de outubro.
  const octFamilies = families.filter((f) => f.firstEvent === "oct");
  for (const f of octFamilies.slice(0, 26)) shop(f, oct.id, octDate);
  const basketFamilies = octFamilies.filter((f) => f.members.length >= 3).slice(0, 16);
  for (const f of basketFamilies) {
    deliver({ area: "CESTAS", familyId: f.id, eventId: oct.id, date: octDate, items: [{ id: basket.id, qty: 1 }], referenceMonth: "2026-10-01" });
  }

  // Depois do evento: mais doações e algumas saídas avulsas.
  for (let d = 0; d < 4; d++) donate("ROUPAS", addDays("2026-10-20", d * 3), int(5, 10), [3, 10]);
  for (let d = 0; d < 2; d++) donate("KIDS", addDays("2026-10-22", d * 6), int(3, 5), [2, 6]);
  donate("CESTAS", "2026-10-28", 1, [10, 12]);

  const side = (type: "SAIDA_DOACAO" | "DESCARTE" | "AJUSTE_CONTAGEM", area: Area, date: string, qty: number, extra: Partial<typeof schema.stockMovements.$inferInsert>) => {
    const options = variantsOf(area).filter((i) => (balance.get(i.id) ?? 0) >= -qty);
    if (!options.length) return;
    const it = pick(options);
    balance.set(it.id, balance.get(it.id)! + qty);
    movements.push({ itemId: it.id, quantity: qty, type, userId: areaUsers[area][0], createdAt: at(date), ...extra });
  };
  side("SAIDA_DOACAO", "ROUPAS", "2026-10-24", -6, { recipient: "Lar São Vicente de Paulo", notes: "Agasalhos para o inverno" });
  side("SAIDA_DOACAO", "ROUPAS", "2026-10-29", -2, { notes: "Levado pela irmã Cida, falta dizer para quem" });
  side("SAIDA_DOACAO", "KIDS", "2026-10-30", -1, {});
  side("DESCARTE", "ROUPAS", "2026-10-21", -3, { notes: "Rasgadas, sem condição de uso" });
  side("DESCARTE", "KIDS", "2026-10-23", -1, { notes: "Brinquedo quebrado" });
  side("AJUSTE_CONTAGEM", "ROUPAS", "2026-10-31", -2, { notes: "Contagem da arara no fim do mês" });

  // Cestas de novembro (programa mensal) e o evento de hoje.
  for (const f of basketFamilies.slice(0, 9)) {
    deliver({ area: "CESTAS", familyId: f.id, eventId: nov.id, date: today, items: [{ id: basket.id, qty: 1 }], referenceMonth: `${today.slice(0, 7)}-01` });
  }
  for (const f of [...octFamilies.slice(20, 26), ...families.filter((x) => x.firstEvent === "nov").slice(0, 6)]) {
    shop(f, nov.id, today);
  }
  // Uma entrega liberada acima do limite, com justificativa.
  const big = families.find((f) => f.members.length >= 5) ?? families[0];
  const coats = variantsOf("ROUPAS").filter((i) => i.name === "Agasalho / Casaco" && (balance.get(i.id) ?? 0) > 0);
  if (coats.length) {
    deliver({
      area: "ROUPAS",
      familyId: big.id,
      personId: big.members[0].id,
      eventId: nov.id,
      date: today,
      items: coats.slice(0, 3).map((c) => ({ id: c.id, qty: Math.min(3, balance.get(c.id)!) })),
      override: "Família numerosa, chegou sem agasalhos para o frio",
    });
  }

  // --- Gravação ----------------------------------------------------------------
  await db.transaction(async (tx) => {
    await tx.insert(schema.families).values(famRows);
    await tx.insert(schema.people).values(peopleRows);
    await tx.insert(schema.donationBatches).values(batches);
    if (dists.length) await tx.insert(schema.distributions).values(dists);
    if (lines.length) await tx.insert(schema.distributionLines).values(lines);
    for (let i = 0; i < movements.length; i += 500) await tx.insert(schema.stockMovements).values(movements.slice(i, i + 500));

    // Uma doação avulsa atribuída depois a uma família: vira entrega dela.
    const pendingKids = movements.find((m) => m.type === "SAIDA_DOACAO" && m.itemId && !m.recipient && !m.notes);
    if (pendingKids) {
      const fam = octFamilies[3];
      const [mv] = await tx.select({ id: schema.stockMovements.id }).from(schema.stockMovements).where(and(eq(schema.stockMovements.type, "SAIDA_DOACAO"), eq(schema.stockMovements.itemId, pendingKids.itemId), eq(schema.stockMovements.userId, pendingKids.userId)));
      const distId = randomUUID();
      await tx.insert(schema.distributions).values({ id: distId, area: "KIDS", familyId: fam.id, userId: U.paulo, notes: "Doação avulsa", createdAt: at("2026-10-30") });
      await tx.insert(schema.distributionLines).values({ distributionId: distId, itemId: pendingKids.itemId, quantity: 1 });
      await tx.update(schema.stockMovements).set({ distributionId: distId }).where(eq(schema.stockMovements.id, mv.id));
    }

    // Atendimentos de Saúde, Jurídico e Espaço Beleza nos dois eventos (o Espaço Social vem no fim) (observações fictícias).
    const types = await tx.select().from(schema.serviceTypes).where(eq(schema.serviceTypes.active, true));
    const NOTES: Partial<Record<Area, string[]>> = {
      SAUDE: ["PA 13x8. Orientada sobre alimentação.", "Glicemia 110 em jejum.", "Encaminhada à UBS para consulta.", ""],
      JURIDICO: ["Orientado sobre pedido de BPC no INSS.", "Precisa trazer certidão de nascimento.", "Encaminhado à Defensoria.", ""],
      BELEZA: ["", "", "Corte infantil."],
    };
    const svcRows: (typeof schema.services.$inferInsert)[] = [];
    const plan: [string, string, string[]][] = [[oct.id, octDate, octFamilies.map((f) => f.id)], [nov.id, today, families.slice(20, 32).map((f) => f.id)]];
    for (const [eventId, date, famIds] of plan) {
      for (const famId of famIds) {
        const fam = families.find((f) => f.id === famId)!;
        for (const m of fam.members) {
          for (const area of ["SAUDE", "JURIDICO", "BELEZA"] as const) {
            const p = area === "SAUDE" ? (m.age >= 18 ? 0.45 : 0.1) : area === "JURIDICO" ? (m.responsible ? 0.3 : 0) : 0.35;
            const options = types.filter((t) => t.area === area);
            if (!options.length || !chance(p)) continue;
            const note = pick(NOTES[area] ?? [""]);
            svcRows.push({ area, serviceTypeId: pick(options).id, eventId, familyId: famId, personId: m.id, notes: note || null, userId: pick(areaUsers[area]), createdAt: at(date) });
          }
        }
      }
    }
    if (svcRows.length) await tx.insert(schema.services).values(svcRows);

    // Limites por pessoa nos dois eventos.
    for (const eventId of [oct.id, nov.id]) {
      await tx.insert(schema.distributionRules).values([
        { eventId, area: "ROUPAS", categoryId: null, maxPerPerson: 6 },
        { eventId, area: "ROUPAS", categoryId: cat("ROUPAS", "Calçado").id, maxPerPerson: 1 },
        { eventId, area: "KIDS", categoryId: null, maxPerPerson: 2 },
      ]);
    }

    // Acompanhamentos e programa de cestas.
    const notes = ["Visita para conhecer a casa. Família em situação de aluguel atrasado.", "Ligação para avisar da próxima ação.", "Atendimento na sala de cadastro: orientada sobre CRAS.", "Visita de retorno: situação melhorou, responsável começou a trabalhar."];
    await tx.insert(schema.followUps).values(
      octFamilies.slice(0, 14).flatMap((f, i) =>
        Array.from({ length: int(1, 3) }, (_, k) => ({
          familyId: f.id,
          type: pick(["VISITA", "LIGACAO", "ATENDIMENTO"] as const),
          date: addDays("2026-10-01", i + k * 9),
          notes: pick(notes),
          nextStep: chance(0.5) ? "Retornar em 30 dias" : null,
          // Visitas e ligações são do Acompanhamento (antes, da Joana do Cadastro).
          userId: U.helena,
        })),
      ),
    );
    await tx.insert(schema.basketEnrollments).values([
      ...basketFamilies.map((f) => ({ familyId: f.id, status: "ATIVA" as const, startDate: "2026-10-01", reason: "Renda abaixo de ½ salário mínimo", approvedBy: U.rita })),
      ...octFamilies.filter((f) => !basketFamilies.includes(f)).slice(0, 3).map((f) => ({ familyId: f.id, status: "EM_AVALIACAO" as const, reason: "Indicação do cadastro" })),
    ]);
    // Escala do evento de novembro (ação das 09:00 às 14:30): cada posto diz quantas pessoas
    // precisa ao mesmo tempo; cada pessoa tem o seu horário (null = dia todo).
    await tx.update(schema.events).set({ startTime: "09:00", endTime: "14:30" }).where(eq(schema.events.id, nov.id));
    // [quem (id do voluntário ou "" para alguém sem login), início, fim]
    type Who = [string, string | null, string | null];
    const free = (n: number, start: string | null = null, end: string | null = null): Who[] => Array.from({ length: n }, () => ["", start, end]);
    const SLOTS: [Area, string, number, Who[]][] = [
      ["ROUPAS", "Atendimento adulto masculino", 5, [[U.lucas, "09:00", "13:00"], ...free(2, "09:00", "13:00"), ...free(3, "13:00", "14:30")]],
      ["ROUPAS", "Atendimento adulto feminino", 8, [[U.marta, "09:00", "13:00"], [U.bia, "09:00", "12:00"], ...free(7, "09:00", "13:00"), [U.marta, "13:00", "14:30"], ...free(4, "13:00", "14:30")]],
      ["ROUPAS", "Bebê", 3, free(1)],
      ["ROUPAS", "Infantil", 4, free(4)],
      ["ROUPAS", "Reposição de itens", 2, [...free(2, "09:00", "13:00"), [U.lucas, "13:00", "14:30"]]],
      ["ROUPAS", "Caixa / saída", 2, free(2)],
      ["KIDS", "Recreação", 6, [[U.paulo, "09:00", "12:00"], [U.bia, "12:00", "14:30"], ...free(2)]],
      ["KIDS", "Entrega de brinquedos", 2, free(2)],
      ["CESTAS", "Entrega de cestas", 3, [[U.rita, null, null], [U.carlos, "09:00", "12:00"]]],
      ["CESTAS", "Montagem das cestas", 4, free(4)],
      ["CADASTRO", "Recepção", 4, [[U.joana, null, null], ...free(1, "09:00", "12:00")]],
      ["CADASTRO", "Cadastro completo", 3, [[U.carlos, null, null], ...free(2)]],
      ["SAUDE", "Aferição de pressão", 3, [[U.lia, null, null], ...free(2, "09:00", "13:00")]],
      ["JURIDICO", "Atendimento jurídico", 2, [[U.rui, null, null]]],
      ["BELEZA", "Corte de cabelo", 4, [[U.nina, null, null], ...free(2)]],
    ];
    const coordinatorOf = (area: Area) => people_.find((p) => p.areas.some(([a, r]) => a === area && r === "COORDENADOR"))!.key;
    for (const [area, name, needed, who] of SLOTS) {
      const [slot] = await tx.insert(schema.volunteerSlots).values({ eventId: nov.id, area, name, needed }).returning({ id: schema.volunteerSlots.id });
      const createdBy = U[coordinatorOf(area)];
      await tx.insert(schema.volunteerAssignments).values(
        who.map(([userId, startTime, endTime]) =>
          userId
            ? { slotId: slot.id, userId, startTime, endTime, createdBy }
            : {
                slotId: slot.id,
                name: `${pick([...FEMALE, ...MALE])} ${pick(SURNAMES)}`,
                phone: chance(0.7) ? `119${int(1000, 9999)}${int(1000, 9999)}` : null,
                startTime,
                endTime,
                createdBy,
              },
        ),
      );
    }

    // Barracas do Kids no evento de novembro: brindes levados e a sobra devolvida, mais o contador.
    // Sem sorteio (números fixos), para não mudar o resto; antes dos mínimos, que olham o saldo.
    const boothRows = await tx
      .insert(schema.booths)
      .values(["Pescaria", "Pula-pula", "Pintura no rosto"].map((name) => ({ area: "KIDS" as const, name, createdBy: U.paulo })))
      .returning({ id: schema.booths.id, name: schema.booths.name });
    const boothId = (name: string) => boothRows.find((b) => b.name === name)!.id;
    const prizes = allItems.filter((i) => i.area === "KIDS" && i.name === "Brinquedo" && (balance.get(i.id) ?? 0) >= 8).slice(0, 3);
    const morning = new Date(`${today}T09:30:00-03:00`);
    const afternoon = new Date(`${today}T14:00:00-03:00`);
    const boothMoves = prizes.flatMap((it) => [
      { itemId: it.id, quantity: -8, type: "SAIDA_BARRACA" as const, eventId: nov.id, boothId: boothId("Pescaria"), userId: U.paulo, createdAt: morning },
      { itemId: it.id, quantity: 3, type: "DEVOLUCAO_BARRACA" as const, eventId: nov.id, boothId: boothId("Pescaria"), userId: U.paulo, createdAt: afternoon },
    ]);
    if (boothMoves.length) await tx.insert(schema.stockMovements).values(boothMoves);
    for (const m of boothMoves) balance.set(m.itemId, (balance.get(m.itemId) ?? 0) + m.quantity);
    await tx.insert(schema.boothTallies).values([
      { boothId: boothId("Pescaria"), eventId: nov.id, count: 64 },
      { boothId: boothId("Pula-pula"), eventId: nov.id, count: 88 },
      { boothId: boothId("Pintura no rosto"), eventId: nov.id, count: 41 },
    ]);

    for (const [name, side_] of Object.entries(MIN_STOCK)) {
      const total = allItems.filter((i) => i.name === name).reduce((s, i) => s + (balance.get(i.id) ?? 0), 0);
      const minStock = side_ === "abaixo" ? total + 10 : Math.max(1, Math.floor(total / 2));
      await tx.update(schema.categories).set({ minStock }).where(eq(schema.categories.name, name));
    }

    // Espaço Social no evento de novembro: o responsável de algumas famílias passou por lá e a
    // situação social foi revisada. Fica depois do resto para não mudar o sorteio dos dados acima.
    const socialTypes = types.filter((t) => t.area === "SOCIAL");
    const SOCIAL_NOTES = ["Orientada a atualizar o CadÚnico no CRAS.", "Desempregado há 4 meses; levou indicação de vagas.", "Indicada ao programa de cestas.", "Pediu oração pela família.", ""];
    if (socialTypes.length) {
      const visited = families.filter((f) => f.firstEvent === "oct").slice(0, 10);
      const socialRows = visited.flatMap((f) => {
        const resp = f.members.find((m) => m.responsible) ?? f.members[0];
        const note = pick(SOCIAL_NOTES);
        return [{ area: "SOCIAL" as const, serviceTypeId: pick(socialTypes).id, eventId: nov.id, familyId: f.id, personId: resp.id, notes: note || null, userId: U.sonia, createdAt: at(today) }];
      });
      await tx.insert(schema.services).values(socialRows);
      await tx
        .update(schema.families)
        .set({ socialUpdatedAt: at(today), socialUpdatedBy: U.sonia })
        .where(inArray(schema.families.id, visited.map((f) => f.id)));
    }

    // Presença (check-in) das famílias da demo: quem foi cadastrado, recebeu entrega ou atendimento no
    // evento. Número de pessoas em 2 de cada 3 famílias (pela ficha, sem sorteio).
    const demoFamilies = sql`(select ${schema.families.id} from ${schema.families} where ${schema.families.createdBy} in (select ${schema.users.id} from ${schema.users} where ${schema.users.email} like ${"%" + DOMAIN}))`;
    await tx.execute(sql`
      insert into ${schema.attendances} (family_id, event_id, people_count, via, user_id, created_at, updated_at)
      select distinct on (src.family_id, src.event_id) src.family_id, src.event_id,
             case when f.code % 3 = 0 then null
                  else least(99, (select count(*) from ${schema.people} p where p.family_id = src.family_id))::int end,
             src.via, src.user_id, src.created_at, src.created_at
      from (
        select id as family_id, first_event_id as event_id, 'CADASTRO' as via, created_by as user_id, created_at, 1 as prio
          from ${schema.families} where first_event_id is not null and created_by is not null
        union all
        select family_id, event_id, 'ENTREGA', user_id, created_at, 2 from ${schema.distributions} where event_id is not null
        union all
        select family_id, event_id, 'ATENDIMENTO', user_id, created_at, 3 from ${schema.services} where event_id is not null
      ) src
      join ${schema.families} f on f.id = src.family_id
      where src.family_id in ${demoFamilies}
      order by src.family_id, src.event_id, src.prio, src.created_at
      on conflict do nothing`);

    // Por último: o sorteio da pesquisa não altera o dos dados acima.
    const appliers = Object.values(U);
    await tx.insert(schema.surveyResponses).values([
      ...surveyRows(oct.id, octDate, 46, appliers, false),
      ...surveyRows(nov.id, today, 31, appliers, true),
    ]);
  });

  const totalItems = lines.reduce((s, l) => s + l.quantity, 0);
  console.log(`Pronto: ${families.length} famílias, ${peopleRows.length} pessoas, ${batches.length} doações, ${dists.length} entregas (${totalItems} itens).`);
  console.log(`Logins de demonstração (senha ${PASSWORD}): ${people_.map((p) => `${p.key}${DOMAIN}`).join(", ")}`);
  console.log("Evento ativo agora: Ação Vida Viva — Novembro (demo).");
}

(process.argv.includes("--apagar") ? clear() : process.argv.includes("--pesquisa") ? addSurveyOnly() : populate())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
