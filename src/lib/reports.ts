import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  attendances,
  categories,
  distributionLines,
  distributions,
  events,
  families,
  items,
  people,
  services,
  serviceTypes,
  stockMovements,
  surveyResponses,
} from "@/db/schema";
import { isCoordinator, reportAreas, type CurrentUser } from "./auth";
import {
  AREA_LABELS,
  ATTENDANCE_VIA_LABELS,
  describeVariant,
  audienceSections,
  groupByAudience,
  REPORT_PUBLICS,
  SERVICE_AREAS,
  STOCK_AREAS,
  type ReportPublic,
  type StockArea,
} from "./constants";
import { getAttendanceSummary } from "./data/attendance";
import { getBoothSummary } from "./data/booths";
import { getStockBalance, listCategories } from "./data/stock";
import { SURVEY_AGE, SURVEY_CHURCH, SURVEY_HEARD_FROM, SURVEY_HELPED, SURVEY_RATING, SURVEY_WAIT, SURVEY_YES_NO } from "./survey";
import { formatDate, todayIso } from "./text";

// Cada relatório vira { números, tabelas }: a tela e a planilha usam a mesma montagem.

export type Cell = string | number;
export type ReportTable = {
  title: string;
  columns: { label: string; numeric?: boolean }[];
  rows: Cell[][];
  total?: Cell[];
  empty?: string;
  // Coluna de porcentagem (0–100) que a tela desenha também como barra. A planilha ignora.
  bar?: number;
};
export type Report = { title: string; subtitle: string; tiles: { label: string; value: number }[]; tables: ReportTable[] };

export const REPORT_TYPES = {
  evento: "Resumo do evento",
  periodo: "Movimentação por período",
  estoque: "Estoque atual",
  familias: "Por família",
  satisfacao: "Pesquisa de satisfação",
} as const;
export type ReportType = keyof typeof REPORT_TYPES;

export function stockAreasFor(user: CurrentUser): StockArea[] {
  const allowed = reportAreas(user);
  return STOCK_AREAS.filter((a) => allowed.includes(a));
}

// Atendimentos (Saúde, Jurídico, Espaço Beleza, Espaço Social) por área e serviço. Só contagens: a observação é sigilosa.
async function servicesTable(user: CurrentUser, where: SQL | undefined): Promise<{ table: ReportTable; total: number } | null> {
  const allowed = reportAreas(user);
  const areas = SERVICE_AREAS.filter((a) => allowed.includes(a));
  if (!areas.length) return null;
  const rows = await db
    .select({
      area: services.area,
      type: serviceTypes.name,
      n: sql<number>`count(*)::int`,
      people: sql<number>`count(distinct ${services.personId})::int`,
    })
    .from(services)
    .innerJoin(serviceTypes, eq(serviceTypes.id, services.serviceTypeId))
    .where(and(inArray(services.area, areas), where))
    .groupBy(services.area, serviceTypes.name)
    .orderBy(asc(services.area), desc(sql`count(*)`));
  const body: Cell[][] = rows.map((r) => [AREA_LABELS[r.area], r.type, r.n, r.people]);
  return {
    total: sum(body, 2),
    table: {
      title: "Atendimentos (saúde, jurídico, beleza, social)",
      columns: [{ label: "Área" }, { label: "Serviço" }, { label: "Atendimentos", numeric: true }, { label: "Pessoas", numeric: true }],
      rows: body,
      total: ["Total", "", sum(body, 2), ""],
      empty: "Nenhum atendimento.",
    },
  };
}

// Lista de nomes de famílias: coordenador do Acompanhamento (e admin, que coordena tudo).
export function canSeeFamilyReport(user: CurrentUser) {
  return isCoordinator(user, "ACOMPANHAMENTO");
}

// ---------------------------------------------------------------------------
// Membros da igreja × visitantes (dez/2026): para não misturar os dois públicos nos relatórios.
// Família sem a marca de membro é visitante. Só contagens (ser membro revela religião).

// Só as famílias do público escolhido (sem público = todas). `familyCol` é a coluna family_id da tabela.
function publicWhere(familyCol: AnyColumn, pub?: ReportPublic): SQL | undefined {
  if (!pub) return undefined;
  const members = pub === "membros" ? isNotNull(families.churchMemberAt) : isNull(families.churchMemberAt);
  return inArray(familyCol, db.select({ id: families.id }).from(families).where(members));
}
const pubSuffix = (pub?: ReportPublic) => (pub ? ` · ${REPORT_PUBLICS[pub]}` : "");
const IS_MEMBER = sql<boolean>`${families.churchMemberAt} is not null`;

// Tabela "Visitantes × Membros": presenças (só no evento), famílias com entrega, itens e atendimentos.
async function publicSplitTable(
  user: CurrentUser,
  where: { attendance?: SQL; distributions: SQL; services: SQL },
): Promise<ReportTable> {
  const allowed = reportAreas(user);
  const stock = STOCK_AREAS.filter((a) => allowed.includes(a));
  const svcAreas = SERVICE_AREAS.filter((a) => allowed.includes(a));
  const [present, delivered, served] = await Promise.all([
    where.attendance
      ? db
          .select({ member: IS_MEMBER, n: sql<number>`count(*)::int` })
          .from(attendances)
          .innerJoin(families, eq(families.id, attendances.familyId))
          .where(where.attendance)
          .groupBy(IS_MEMBER)
      : null,
    stock.length
      ? db
          .select({
            member: IS_MEMBER,
            families: sql<number>`count(distinct ${distributions.familyId})::int`,
            items: sql<number>`coalesce(sum(${distributionLines.quantity}), 0)::int`,
          })
          .from(distributions)
          .innerJoin(families, eq(families.id, distributions.familyId))
          .leftJoin(distributionLines, eq(distributionLines.distributionId, distributions.id))
          .where(and(inArray(distributions.area, stock), where.distributions))
          .groupBy(IS_MEMBER)
      : [],
    svcAreas.length
      ? db
          .select({ member: IS_MEMBER, n: sql<number>`count(*)::int` })
          .from(services)
          .innerJoin(families, eq(families.id, services.familyId))
          .where(and(inArray(services.area, svcAreas), where.services))
          .groupBy(IS_MEMBER)
      : null,
  ]);
  const rows: Cell[][] = [false, true].map((member) => [
    member ? "Membros da igreja" : "Visitantes",
    ...(present ? [present.find((r) => r.member === member)?.n ?? 0] : []),
    delivered.find((r) => r.member === member)?.families ?? 0,
    delivered.find((r) => r.member === member)?.items ?? 0,
    ...(served ? [served.find((r) => r.member === member)?.n ?? 0] : []),
  ]);
  const columns = [
    { label: "Público" },
    ...(present ? [{ label: "Famílias presentes", numeric: true }] : []),
    { label: "Famílias com entrega", numeric: true },
    { label: "Itens entregues", numeric: true },
    ...(served ? [{ label: "Atendimentos", numeric: true }] : []),
  ];
  return {
    title: "Visitantes × Membros da igreja",
    columns,
    rows,
    total: ["Total", ...columns.slice(1).map((_, i) => sum(rows, i + 1))],
  };
}

const sum = (rows: Cell[][], col: number) => rows.reduce((s, r) => s + Number(r[col] || 0), 0);
// Saídas são negativas no banco; no relatório aparecem positivas (e nunca "-0").
const out = (n: number) => -n || 0;
// Data de criação no fuso de São Paulo, para filtrar por dia.
const localDate = (col: unknown) => sql`(${col} at time zone 'America/Sao_Paulo')::date`;

// ---------------------------------------------------------------------------
// Resumo do evento
// ---------------------------------------------------------------------------

export async function listReportEvents() {
  return db.query.events.findMany({ orderBy: desc(events.date), columns: { id: true, name: true, date: true, active: true } });
}

export async function buildEventReport(user: CurrentUser, eventId: string, pub?: ReportPublic): Promise<Report | null> {
  const event = await db.query.events.findFirst({ where: eq(events.id, eventId) });
  if (!event) return null;
  const areas = stockAreasFor(user);
  // Com público escolhido, as entregas já vêm só das famílias dele.
  const inAreas = and(areas.length ? inArray(distributions.area, areas) : sql`false`, publicWhere(distributions.familyId, pub));

  const [totals] = await db
    .select({
      families: sql<number>`count(distinct ${distributions.familyId})::int`,
      people: sql<number>`count(distinct ${distributions.personId})::int`,
      deliveries: sql<number>`count(*)::int`,
      overrides: sql<number>`count(${distributions.overrideBy})::int`,
    })
    .from(distributions)
    .where(and(eq(distributions.eventId, eventId), inAreas));

  const [{ items: delivered }] = await db
    .select({ items: sql<number>`coalesce(sum(${distributionLines.quantity}), 0)::int` })
    .from(distributionLines)
    .innerJoin(distributions, eq(distributions.id, distributionLines.distributionId))
    .where(and(eq(distributions.eventId, eventId), inAreas));

  const [{ n: newFamilies }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(families)
    .where(and(eq(families.firstEventId, eventId), publicWhere(families.id, pub)));

  const byArea = await db
    .select({
      area: distributions.area,
      families: sql<number>`count(distinct ${distributions.familyId})::int`,
      people: sql<number>`count(distinct ${distributions.personId})::int`,
      deliveries: sql<number>`count(distinct ${distributions.id})::int`,
      items: sql<number>`coalesce(sum(${distributionLines.quantity}), 0)::int`,
    })
    .from(distributions)
    .leftJoin(distributionLines, eq(distributionLines.distributionId, distributions.id))
    .where(and(eq(distributions.eventId, eventId), inAreas))
    .groupBy(distributions.area);

  const byCategory = await db
    .select({
      area: categories.area,
      category: categories.name,
      items: sql<number>`sum(${distributionLines.quantity})::int`,
    })
    .from(distributionLines)
    .innerJoin(distributions, eq(distributions.id, distributionLines.distributionId))
    .innerJoin(items, eq(items.id, distributionLines.itemId))
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(and(eq(distributions.eventId, eventId), inAreas))
    .groupBy(categories.area, categories.name)
    .orderBy(asc(categories.area), desc(sql`sum(${distributionLines.quantity})`));

  // Entradas e outras saídas lançadas durante o evento. São do estoque, não de uma família: com público
  // escolhido ficam de fora (senão as doações recebidas pareceriam ser só de visitantes ou só de membros).
  const movements = areas.length && !pub
    ? await db
        .select({
          area: categories.area,
          type: stockMovements.type,
          quantity: sql<number>`sum(${stockMovements.quantity})::int`,
        })
        .from(stockMovements)
        .innerJoin(items, eq(items.id, stockMovements.itemId))
        .innerJoin(categories, eq(categories.id, items.categoryId))
        .where(and(eq(stockMovements.eventId, eventId), inArray(categories.area, areas)))
        .groupBy(categories.area, stockMovements.type)
    : [];
  const mov = (area: string, ...types: string[]) =>
    movements.filter((m) => m.area === area && types.includes(m.type)).reduce((s, m) => s + m.quantity, 0);

  const areaRows: Cell[][] = areas.map((a) => {
    const r = byArea.find((x) => x.area === a);
    return [
      AREA_LABELS[a],
      r?.families ?? 0,
      a === "CESTAS" ? "—" : (r?.people ?? 0),
      r?.items ?? 0,
      ...(pub
        ? []
        : [
            mov(a, "ENTRADA_DOACAO", "ENTRADA_COMPRA"),
            out(mov(a, "SAIDA_BARRACA", "DEVOLUCAO_BARRACA")),
            out(mov(a, "SAIDA_DOACAO")),
            out(mov(a, "DESCARTE")),
          ]),
    ];
  });
  const areaTotals = pub ? [3] : [3, 4, 5, 6, 7];

  // Barracas do Kids: brindes distribuídos (saiu − voltou) e o contador de crianças. Sem família: só no "todos".
  const boothRows = areas.includes("KIDS") && !pub
    ? (await getBoothSummary("KIDS", eventId)).filter((b) => b.sent > 0 || b.children > 0)
    : [];
  const boothTable: Cell[][] = boothRows.map((b) => [b.name, b.sent, b.back, b.given, b.children]);

  // Presença (check-in): todas as áreas juntas, só números.
  const att = await getAttendanceSummary(eventId, publicWhere(attendances.familyId, pub));

  const svc = await servicesTable(user, and(eq(services.eventId, eventId), publicWhere(services.familyId, pub)));

  const split = pub
    ? null
    : await publicSplitTable(user, {
        attendance: eq(attendances.eventId, eventId),
        distributions: eq(distributions.eventId, eventId),
        services: eq(services.eventId, eventId),
      });

  return {
    title: event.name,
    subtitle: `Evento de ${formatDate(event.date)}${pubSuffix(pub)}`,
    tiles: [
      { label: "Famílias presentes", value: att.families },
      { label: "Pessoas presentes (informado)", value: att.people },
      { label: "Famílias atendidas", value: totals.families },
      { label: "Pessoas atendidas", value: totals.people },
      { label: "Itens entregues", value: delivered },
      { label: "Cadastros novos", value: newFamilies },
      ...(svc ? [{ label: "Atendimentos", value: svc.total }] : []),
      ...(boothRows.length
        ? [
            { label: "Brindes nas barracas", value: sum(boothTable, 3) },
            { label: "Crianças nas barracas", value: sum(boothTable, 4) },
          ]
        : []),
    ],
    tables: [
      {
        title: "Presença",
        columns: [{ label: "Descrição" }, { label: "Quantidade", numeric: true }],
        rows: [
          ["Famílias presentes", att.families],
          ["Primeira vez (cadastradas neste evento)", att.newFamilies],
          ["Já cadastradas que voltaram", att.returning],
          ["Pessoas presentes (somando o informado)", att.people],
          ["Famílias sem o número de pessoas", att.withoutCount],
          ...att.byVia.map((v): Cell[] => [`Presença marcada por: ${ATTENDANCE_VIA_LABELS[v.via] ?? v.via}`, v.n]),
        ],
      },
      ...(split ? [split] : []),
      ...(svc ? [svc.table] : []),
      ...(boothRows.length
        ? [
            {
              title: "Barracas do Kids",
              columns: [
                { label: "Barraca" },
                { label: "Saíram", numeric: true },
                { label: "Voltaram", numeric: true },
                { label: "Distribuídos", numeric: true },
                { label: "Crianças (contador)", numeric: true },
              ],
              rows: boothTable,
              total: ["Total", ...[1, 2, 3, 4].map((c) => sum(boothTable, c))],
            } satisfies ReportTable,
          ]
        : []),
      {
        title: "Por área",
        columns: [
          { label: "Área" },
          { label: "Famílias", numeric: true },
          { label: "Pessoas", numeric: true },
          { label: "Itens entregues", numeric: true },
          ...(pub
            ? []
            : [
                { label: "Doações recebidas", numeric: true },
                { label: "Brindes nas barracas", numeric: true },
                { label: "Doado avulso", numeric: true },
                { label: "Descarte", numeric: true },
              ]),
        ],
        rows: areaRows,
        total: ["Total", "", "", ...areaTotals.map((c) => sum(areaRows, c))],
      },
      {
        title: "Itens entregues por categoria",
        columns: [{ label: "Área" }, { label: "Categoria" }, { label: "Itens", numeric: true }],
        rows: byCategory.map((c) => [AREA_LABELS[c.area], c.category, c.items]),
        empty: "Nenhuma entrega neste evento.",
      },
      {
        title: "Exceções",
        columns: [{ label: "Descrição" }, { label: "Quantidade", numeric: true }],
        rows: [
          ["Entregas registradas", totals.deliveries],
          ["Entregas liberadas acima do limite", totals.overrides],
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Movimentação por período
// ---------------------------------------------------------------------------

export async function buildPeriodReport(user: CurrentUser, from: string, to: string, pub?: ReportPublic): Promise<Report> {
  if (pub) return buildPeriodDeliveries(user, from, to, pub);
  const areas = stockAreasFor(user);
  const rows = areas.length
    ? await db
        .select({
          area: categories.area,
          category: categories.name,
          type: stockMovements.type,
          quantity: sql<number>`sum(${stockMovements.quantity})::int`,
        })
        .from(stockMovements)
        .innerJoin(items, eq(items.id, stockMovements.itemId))
        .innerJoin(categories, eq(categories.id, items.categoryId))
        .where(
          and(
            inArray(categories.area, areas),
            sql`${localDate(stockMovements.createdAt)} between ${from} and ${to}`,
          ),
        )
        .groupBy(categories.area, categories.name, stockMovements.type)
        .orderBy(asc(categories.area), asc(categories.name))
    : [];

  const keys = [...new Set(rows.map((r) => `${r.area}|${r.category}`))];
  const get = (key: string, ...types: string[]) =>
    rows.filter((r) => `${r.area}|${r.category}` === key && types.includes(r.type)).reduce((s, r) => s + r.quantity, 0);

  const table: Cell[][] = keys.map((key) => {
    const [area, category] = key.split("|");
    const entradas = get(key, "ENTRADA_DOACAO", "ENTRADA_COMPRA");
    const entregas = out(get(key, "SAIDA_ENTREGA"));
    const barracas = out(get(key, "SAIDA_BARRACA", "DEVOLUCAO_BARRACA"));
    const doado = out(get(key, "SAIDA_DOACAO"));
    const descarte = out(get(key, "DESCARTE"));
    const ajuste = get(key, "AJUSTE_CONTAGEM");
    return [AREA_LABELS[area as StockArea], category, entradas, entregas, barracas, doado, descarte, ajuste, entradas - entregas - barracas - doado - descarte + ajuste];
  });

  const svcPeriod = sql`${localDate(services.createdAt)} between ${from} and ${to}`;
  const [svc, split] = await Promise.all([
    servicesTable(user, svcPeriod),
    publicSplitTable(user, {
      distributions: sql`${localDate(distributions.createdAt)} between ${from} and ${to}`,
      services: svcPeriod,
    }),
  ]);

  return {
    title: REPORT_TYPES.periodo,
    subtitle: `De ${formatDate(from)} a ${formatDate(to)}`,
    tiles: [
      { label: "Entradas", value: sum(table, 2) },
      { label: "Entregues", value: sum(table, 3) },
      { label: "Brindes nas barracas", value: sum(table, 4) },
      { label: "Doado avulso", value: sum(table, 5) },
      { label: "Descarte", value: sum(table, 6) },
      ...(svc ? [{ label: "Atendimentos", value: svc.total }] : []),
    ],
    tables: [
      split,
      ...(svc ? [svc.table] : []),
      {
        title: "Por categoria",
        columns: [
          { label: "Área" },
          { label: "Categoria" },
          { label: "Entradas", numeric: true },
          { label: "Entregues", numeric: true },
          { label: "Barracas", numeric: true },
          { label: "Doado avulso", numeric: true },
          { label: "Descarte", numeric: true },
          { label: "Ajuste", numeric: true },
          { label: "Variação", numeric: true },
        ],
        rows: table,
        total: ["Total", "", ...[2, 3, 4, 5, 6, 7, 8].map((c) => sum(table, c))],
        empty: "Nenhuma movimentação no período.",
      },
    ],
  };
}

// Período com público escolhido: só o que foi entregue a esse público (entradas, descarte e ajustes são do
// estoque, não de uma família, então ficam no relatório sem filtro).
async function buildPeriodDeliveries(user: CurrentUser, from: string, to: string, pub: ReportPublic): Promise<Report> {
  const areas = stockAreasFor(user);
  const where = and(
    areas.length ? inArray(distributions.area, areas) : sql`false`,
    sql`${localDate(distributions.createdAt)} between ${from} and ${to}`,
    publicWhere(distributions.familyId, pub),
  );
  const [rows, [totals], svc] = await Promise.all([
    db
      .select({
        area: categories.area,
        category: categories.name,
        items: sql<number>`sum(${distributionLines.quantity})::int`,
        families: sql<number>`count(distinct ${distributions.familyId})::int`,
      })
      .from(distributionLines)
      .innerJoin(distributions, eq(distributions.id, distributionLines.distributionId))
      .innerJoin(items, eq(items.id, distributionLines.itemId))
      .innerJoin(categories, eq(categories.id, items.categoryId))
      .where(where)
      .groupBy(categories.area, categories.name)
      .orderBy(asc(categories.area), asc(categories.name)),
    db.select({ families: sql<number>`count(distinct ${distributions.familyId})::int` }).from(distributions).where(where),
    servicesTable(
      user,
      and(sql`${localDate(services.createdAt)} between ${from} and ${to}`, publicWhere(services.familyId, pub)),
    ),
  ]);
  const table: Cell[][] = rows.map((r) => [AREA_LABELS[r.area], r.category, r.families, r.items]);

  return {
    title: REPORT_TYPES.periodo,
    subtitle: `De ${formatDate(from)} a ${formatDate(to)}${pubSuffix(pub)}`,
    tiles: [
      { label: "Famílias com entrega", value: totals.families },
      { label: "Itens entregues", value: sum(table, 3) },
      ...(svc ? [{ label: "Atendimentos", value: svc.total }] : []),
    ],
    tables: [
      ...(svc ? [svc.table] : []),
      {
        title: "Entregues por categoria",
        columns: [
          { label: "Área" },
          { label: "Categoria" },
          { label: "Famílias", numeric: true },
          { label: "Itens", numeric: true },
        ],
        rows: table,
        total: ["Total", "", "", sum(table, 3)],
        empty: "Nenhuma entrega no período.",
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Estoque atual
// ---------------------------------------------------------------------------

// `only`: exportação da tela do estoque de uma área (quem chama já checou o acesso a ela).
export async function buildStockReport(user: CurrentUser, only?: StockArea): Promise<Report> {
  const areas = only ? [only] : stockAreasFor(user);
  const perArea = await Promise.all(
    areas.map(async (area) => ({ area, balance: await getStockBalance(area), categories: await listCategories(area) })),
  );

  const summary: Cell[][] = [];
  const byAudience: Cell[][] = [];
  const detail: Cell[][] = [];
  let low = 0;
  for (const { area, balance, categories: cats } of perArea) {
    // O mínimo é da categoria inteira (todos os públicos).
    for (const c of cats) {
      const total = balance.filter((l) => l.categoryId === c.id).reduce((s, l) => s + l.balance, 0);
      const isLow = c.minStock !== null && total < c.minStock;
      if (isLow) low++;
      if (total === 0 && c.minStock === null) continue;
      summary.push([AREA_LABELS[area], c.name, total, c.minStock ?? "—", isLow ? "Acabando" : "OK"]);
    }
    // Por público, como as abas da tela; com um público só (Cestas), a coluna fica "—".
    const audiences = groupByAudience(balance);
    const split = audiences.length > 1;
    for (const a of audiences) {
      const label = split ? a.label : "—";
      for (const [name, lines] of audienceSections(a)) {
        byAudience.push([AREA_LABELS[area], label, name, lines.reduce((s, l) => s + l.balance, 0)]);
        for (const l of lines) {
          detail.push([AREA_LABELS[area], label, name, describeVariant(l, split ? a.hide : {}), l.balance]);
        }
      }
    }
  }

  return {
    title: only ? `Estoque — ${AREA_LABELS[only]}` : REPORT_TYPES.estoque,
    subtitle: `Posição de ${formatDate(new Date())}`,
    tiles: [
      { label: "Itens em estoque", value: sum(detail, 4) },
      { label: "Variantes com saldo", value: detail.length },
      { label: "Categorias acabando", value: low },
    ],
    tables: [
      {
        title: "Por categoria",
        columns: [
          { label: "Área" },
          { label: "Categoria" },
          { label: "Saldo", numeric: true },
          { label: "Mínimo", numeric: true },
          { label: "Situação" },
        ],
        rows: summary,
        total: ["Total", "", sum(summary, 2), "", ""],
        empty: "Estoque vazio.",
      },
      {
        title: "Por público",
        columns: [{ label: "Área" }, { label: "Público" }, { label: "Categoria" }, { label: "Saldo", numeric: true }],
        rows: byAudience,
        total: ["Total", "", "", sum(byAudience, 3)],
        empty: "Estoque vazio.",
      },
      {
        title: "Por variante",
        columns: [
          { label: "Área" },
          { label: "Público" },
          { label: "Categoria" },
          { label: "Variante" },
          { label: "Saldo", numeric: true },
        ],
        rows: detail,
        empty: "Estoque vazio.",
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Por família
// ---------------------------------------------------------------------------

export async function buildFamiliesReport(
  user: CurrentUser,
  from: string,
  to: string,
  onlyWithout: boolean,
  pub?: ReportPublic,
): Promise<Report> {
  const inPeriod = sql`${localDate(distributions.createdAt)} between ${from} and ${to}`;
  const qty = (area: StockArea) =>
    sql<number>`coalesce(sum(${distributionLines.quantity}) filter (where ${distributions.area} = ${area} and ${inPeriod}), 0)::int`;

  const rows = await db
    .select({
      code: families.code,
      responsible: sql<string | null>`(select ${people.fullName} from ${people} where ${people.familyId} = ${families.id} and ${people.isResponsible} limit 1)`,
      neighborhood: families.neighborhood,
      member: IS_MEMBER,
      roupas: qty("ROUPAS"),
      kids: qty("KIDS"),
      cestas: sql<number>`count(distinct ${distributions.id}) filter (where ${distributions.area} = 'CESTAS' and ${inPeriod})::int`,
      deliveries: sql<number>`count(distinct ${distributions.id}) filter (where ${inPeriod})::int`,
      last: sql<string | null>`max(${localDate(distributions.createdAt)})::text`,
    })
    .from(families)
    .leftJoin(distributions, eq(distributions.familyId, families.id))
    .leftJoin(distributionLines, eq(distributionLines.distributionId, distributions.id))
    .where(publicWhere(families.id, pub))
    .groupBy(families.id)
    .orderBy(asc(families.code));

  const served = rows.filter((r) => r.deliveries > 0).length;
  const list = onlyWithout ? rows.filter((r) => r.deliveries === 0) : rows;
  const table: Cell[][] = list.map((r) => [
    r.code,
    r.responsible ?? "—",
    r.neighborhood ?? "",
    r.roupas,
    r.kids,
    r.cestas,
    r.last ? formatDate(r.last) : "Nunca",
    r.member ? "Membro" : "Visitante",
  ]);

  return {
    title: REPORT_TYPES.familias,
    subtitle: `De ${formatDate(from)} a ${formatDate(to)}${onlyWithout ? " · só sem atendimento" : ""}${pubSuffix(pub)}`,
    tiles: [
      { label: "Famílias cadastradas", value: rows.length },
      { label: "Atendidas no período", value: served },
      { label: "Sem atendimento no período", value: rows.length - served },
    ],
    tables: [
      {
        title: onlyWithout ? "Famílias sem atendimento no período" : "Famílias",
        columns: [
          { label: "Ficha", numeric: true },
          { label: "Responsável" },
          { label: "Bairro" },
          { label: "Roupas (itens)", numeric: true },
          { label: "Kids (itens)", numeric: true },
          { label: "Cestas", numeric: true },
          { label: "Última entrega" },
          { label: "Público" },
        ],
        rows: table,
        total: ["", "Total", "", sum(table, 3), sum(table, 4), sum(table, 5), "", ""],
        empty: "Nenhuma família.",
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Pesquisa de satisfação: contagem por resposta (com "Não respondeu") e as frases livres.
// Poucas centenas de respostas por evento: soma em memória, sem SQL de agregação.

export async function buildSurveyReport(
  eventId: string,
  list: Awaited<ReturnType<typeof listReportEvents>>,
): Promise<Report> {
  const rows = await db
    .select()
    .from(surveyResponses)
    .where(eventId === "sem" ? isNull(surveyResponses.eventId) : eq(surveyResponses.eventId, eventId))
    .orderBy(desc(surveyResponses.createdAt));
  const total = rows.length;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const event = list.find((e) => e.id === eventId);

  const question = (
    title: string,
    options: Record<string, string>,
    pick: (r: (typeof rows)[number]) => string | string[] | null,
    multiple = false,
  ): ReportTable => {
    const counts = new Map<string, number>();
    let skipped = 0;
    for (const r of rows) {
      const v = pick(r);
      const values = Array.isArray(v) ? v : v ? [v] : [];
      if (values.length === 0) skipped++;
      for (const x of values) counts.set(x, (counts.get(x) ?? 0) + 1);
    }
    // Opções na ordem da pesquisa; chave antiga (rótulo removido) aparece crua no fim.
    const keys = [...Object.keys(options), ...[...counts.keys()].filter((k) => !Object.hasOwn(options, k))];
    const body: Cell[][] = keys.map((k) => [options[k] ?? k, counts.get(k) ?? 0, pct(counts.get(k) ?? 0)]);
    if (skipped) body.push(["Não respondeu", skipped, pct(skipped)]);
    return {
      title: multiple ? `${title} (pode marcar vários)` : title,
      columns: [{ label: "Resposta" }, { label: "Pessoas", numeric: true }, { label: "%", numeric: true }],
      rows: total ? body : [],
      bar: 2,
      empty: "Nenhuma resposta.",
    };
  };

  const rated = rows.filter((r) => r.rating !== null);
  const average = rated.length ? Math.round((rated.reduce((s, r) => s + r.rating!, 0) / rated.length) * 10) / 10 : 0;
  // Chaves numéricas: o JS sempre ordena de 1 a 5 (escala do pior ao melhor).
  const ratingLabels = Object.fromEntries(Object.entries(SURVEY_RATING).map(([k, v]) => [k, `${k} · ${v}`]));

  return {
    title: REPORT_TYPES.satisfacao,
    subtitle: eventId === "sem" ? "Respostas sem evento" : event ? `${event.name} — ${formatDate(event.date)}` : "",
    tiles: [
      { label: "Respostas", value: total },
      { label: "Nota média (1 a 5)", value: average },
      { label: "Voltariam (%)", value: pct(rows.filter((r) => r.wouldReturn === "SIM").length) },
      { label: "Recomendariam (%)", value: pct(rows.filter((r) => r.wouldRecommend === "SIM").length) },
    ],
    tables: [
      question("Nota do dia", ratingLabels, (r) => (r.rating === null ? null : String(r.rating))),
      question("Como ficou sabendo", SURVEY_HEARD_FROM, (r) => r.heardFrom),
      question("Idade", SURVEY_AGE, (r) => r.ageRange),
      question("O que mais ajudou", SURVEY_HELPED, (r) => r.helped, true),
      question("A espera foi", SURVEY_WAIT, (r) => r.wait),
      question("Voltaria", SURVEY_YES_NO, (r) => r.wouldReturn),
      question("Recomendaria", SURVEY_YES_NO, (r) => r.wouldRecommend),
      question("Frequenta igreja", SURVEY_CHURCH, (r) => r.church),
      {
        title: "O que o projeto trouxe (em poucas palavras)",
        columns: [{ label: "Resposta" }],
        rows: rows.filter((r) => r.impact).map((r) => [r.impact!]),
        empty: "Ninguém escreveu ainda.",
      },
    ],
  };
}

export type ReportParams = { evento?: string; de?: string; ate?: string; sem?: string; publico?: string };
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// Lê os filtros da URL (com padrões) e monta o relatório. Usado pela tela e pela planilha.
export async function resolveReport(user: CurrentUser, type: ReportType, params: ReportParams) {
  const today = todayIso();
  const from = params.de && ISO.test(params.de) ? params.de : `${today.slice(0, 7)}-01`;
  const to = params.ate && ISO.test(params.ate) ? params.ate : today;
  // Vazio ou desconhecido = todos (visitantes e membros juntos).
  const pub = params.publico && Object.hasOwn(REPORT_PUBLICS, params.publico) ? (params.publico as ReportPublic) : undefined;

  if (type === "evento") {
    const list = await listReportEvents();
    const eventId = list.find((e) => e.id === params.evento)?.id ?? list.find((e) => e.active)?.id ?? list[0]?.id;
    return { events: list, eventId, from, to, report: eventId ? await buildEventReport(user, eventId, pub) : null };
  }
  if (type === "periodo") return { from, to, report: await buildPeriodReport(user, from, to, pub) };
  if (type === "estoque") return { from, to, report: await buildStockReport(user) };
  if (type === "satisfacao") {
    const list = await listReportEvents();
    // "sem" = respostas dadas sem evento ativo.
    const eventId =
      params.evento === "sem" ? "sem" : (list.find((e) => e.id === params.evento)?.id ?? list.find((e) => e.active)?.id ?? list[0]?.id);
    return { events: list, eventId, from, to, report: eventId ? await buildSurveyReport(eventId, list) : null };
  }
  if (!canSeeFamilyReport(user)) return { from, to, report: null };
  return { from, to, report: await buildFamiliesReport(user, from, to, params.sem === "1", pub) };
}
