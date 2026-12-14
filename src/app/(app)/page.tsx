import {
  ArrowDownToLine,
  CalendarCheck,
  HandHeart,
  PackageCheck,
  ShoppingBasket,
  TriangleAlert,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { ColumnChart, StockBars } from "@/components/charts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/shadcn/card";
import { Skeleton } from "@/components/shadcn/skeleton";
import {
  canDecideBasketProgram,
  hasArea,
  isCoordinator,
  reportAreas,
  requireUser,
  type CurrentUser,
} from "@/lib/auth";
import {
  AREA_COLORS,
  AREA_LABELS,
  AREAS,
  areaSlug,
  STOCK_AREAS,
  stockAreaSlug,
  type StockArea,
} from "@/lib/constants";
import {
  countEnrollmentsInReview,
  countFamiliesWithoutService,
  countQuickRegistrations,
  getNewByEvent,
  getStockVsMin,
  getTiles,
  getWeeklyByArea,
  getWeeklyFlow,
} from "@/lib/data/dashboard";
import { getActiveEvent } from "@/lib/data/events";
import {
  eventWindow,
  listMySchedule,
  listSchedule,
  summarize,
} from "@/lib/data/schedule";
import { countPendingDonations, getLowStock } from "@/lib/data/stock";
import { eventLabel, formatDate, formatTimeRange, todayIso } from "@/lib/text";

export default function HomePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Home />
    </Suspense>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}

async function Home() {
  // Ler a sessão antes do banco: deixa a página dinâmica (por requisição).
  const user = await requireUser();
  const event = await getActiveEvent();
  const myStockAreas = STOCK_AREAS.filter((a) => hasArea(user, a));
  // Gráficos só para quem coordena (ou admin), nas áreas que coordena.
  const chartAreas = STOCK_AREAS.filter((a) => reportAreas(user).includes(a));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Olá, {user.name.split(" ")[0]} 👋
          </h1>
          <p className="text-muted-foreground">
            {event
              ? `Acompanhe o ${eventLabel(event.name)} em tempo real.`
              : "Resumo da ação social."}
          </p>
        </div>
        <AutoRefresh />
      </div>

      {event && <MySchedule userId={user.id} event={event} />}

      <Tiles areas={myStockAreas} eventId={event?.id ?? null} />

      {chartAreas.length > 0 ? (
        <div className="grid gap-4 xl:grid-cols-[1fr_22rem]">
          <div className="min-w-0 space-y-4">
            <Charts areas={chartAreas} />
          </div>
          <div className="space-y-4">
            <Attention user={user} areas={myStockAreas} />
          </div>
        </div>
      ) : (
        <Attention user={user} areas={myStockAreas} />
      )}
    </div>
  );
}

// Onde o voluntário está escalado no evento ativo. No dia, destaca o turno de agora.
async function MySchedule({
  userId,
  event,
}: {
  userId: string;
  event: { id: string; name: string; date: string };
}) {
  const shifts = await listMySchedule(userId, event.id);
  if (shifts.length === 0) return null;
  const isToday = event.date === todayIso();
  const now = new Date().toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle className="flex items-center gap-2">
          <CalendarCheck className="size-4 text-brand-700" /> Sua escala{" "}
          {isToday ? "hoje" : `em ${formatDate(event.date)}`}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shifts.map((s) => {
            const current =
              isToday &&
              (!s.startTime ||
                (s.startTime.slice(0, 5) <= now &&
                  now < s.endTime!.slice(0, 5)));
            return (
              <li
                key={s.id}
                className={`rounded-lg border px-3 py-2 ${current ? "border-brand-600 bg-brand-50" : "bg-muted/40"}`}
              >
                <p className="flex items-center justify-between gap-2 text-sm font-semibold tabular-nums">
                  {formatTimeRange(s.startTime, s.endTime)}
                  {current && s.startTime && (
                    <span className="rounded-full bg-brand-700 px-2 py-0.5 text-xs font-medium text-white">
                      Agora
                    </span>
                  )}
                </p>
                <p className="text-sm">{s.name}</p>
                <p
                  className="text-xs font-medium"
                  style={{ color: AREA_COLORS[s.area] }}
                >
                  {AREA_LABELS[s.area]}
                </p>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

function Tile({
  label,
  value,
  hint,
  icon: Icon,
  color,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: LucideIcon;
  color: string;
}) {
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="flex flex-row items-center justify-between gap-2 px-4">
        <CardDescription className="font-medium text-foreground/80">
          {label}
        </CardDescription>
        <span
          className="flex size-9 items-center justify-center rounded-lg"
          style={{
            background: `color-mix(in oklab, ${color} 14%, transparent)`,
            color,
          }}
        >
          <Icon className="size-5" />
        </span>
      </CardHeader>
      <CardContent className="px-4">
        <p className="text-3xl font-semibold tabular-nums tracking-tight">
          {value}
        </p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

async function Tiles({
  areas,
  eventId,
}: {
  areas: StockArea[];
  eventId: string | null;
}) {
  if (!areas.length) return null;
  const t = await getTiles(areas, eventId);
  const fmt = (n: number) => n.toLocaleString("pt-BR");
  return (
    <div className={`grid grid-cols-2 gap-4 ${t.baskets ? "lg:grid-cols-3 xl:grid-cols-5" : "lg:grid-cols-4"}`}>
      <SplitTile
        label="Famílias presentes"
        visitors={eventId ? fmt(t.served - t.servedMembers) : "—"}
        members={eventId ? fmt(t.servedMembers) : "—"}
        hint={
          eventId
            ? `${fmt(t.served)} no total${t.servedPeople ? ` · ${fmt(t.servedPeople)} pessoas informadas` : ""}`
            : "sem evento ativo"
        }
        icon={Users}
        color="var(--color-area-cadastro)"
      />
      <SplitTile
        label="Itens entregues hoje"
        visitors={fmt(t.deliveredToday - t.deliveredTodayMembers)}
        members={fmt(t.deliveredTodayMembers)}
        hint={`${fmt(t.deliveredToday)} no total`}
        icon={PackageCheck}
        color="var(--color-area-roupas)"
      />
      {t.baskets && (
        <Tile
          label="Cestas do mês"
          value={
            <>
              {fmt(t.baskets.delivered)}
              <span className="text-lg font-normal text-muted-foreground">
                {" "}
                / {fmt(t.baskets.enrolled)}
              </span>
            </>
          }
          hint="entregues / famílias inscritas"
          icon={ShoppingBasket}
          color="var(--color-area-cestas)"
        />
      )}
      <Tile
        label="Doações no mês"
        value={fmt(t.donatedMonth)}
        hint="entradas lançadas neste mês"
        icon={HandHeart}
        color="var(--color-area-kids)"
      />
      <Tile
        label="Em estoque"
        value={fmt(t.inStock)}
        hint="saldo agora, com as correções"
        icon={Warehouse}
        color="var(--color-area-acompanhamento)"
      />
    </div>
  );
}

// Cartão com visitantes e membros da igreja lado a lado (dez/2026: não misturar os dois públicos).
function SplitTile({
  label,
  visitors,
  members,
  hint,
  icon: Icon,
  color,
}: {
  label: string;
  visitors: string;
  members: string;
  hint?: string;
  icon: LucideIcon;
  color: string;
}) {
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="flex flex-row items-center justify-between gap-2 px-4">
        <CardDescription className="font-medium text-foreground/80">
          {label}
        </CardDescription>
        <span
          className="flex size-9 items-center justify-center rounded-lg"
          style={{
            background: `color-mix(in oklab, ${color} 14%, transparent)`,
            color,
          }}
        >
          <Icon className="size-5" />
        </span>
      </CardHeader>
      <CardContent className="px-4">
        <dl className="grid grid-cols-2 gap-2">
          {/* Rótulo antes do número no HTML (leitor de tela); na tela o número fica em cima. */}
          <div className="flex flex-col-reverse">
            <dt className="text-xs font-medium text-muted-foreground">Visitantes</dt>
            <dd className="text-3xl font-semibold tabular-nums tracking-tight">{visitors}</dd>
          </div>
          <div className="flex flex-col-reverse border-l pl-3">
            <dt className="text-xs font-medium text-muted-foreground">Membros</dt>
            <dd className="text-3xl font-semibold tabular-nums tracking-tight">{members}</dd>
          </div>
        </dl>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

const weekLabel = (iso: string) => formatDate(iso).slice(0, 5);

function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

async function Charts({ areas }: { areas: StockArea[] }) {
  const [flow, byArea, stock, newByEvent] = await Promise.all([
    getWeeklyFlow(areas),
    getWeeklyByArea(areas),
    getStockVsMin(areas),
    getNewByEvent(),
  ]);

  return (
    <>
      <ChartCard
        title="Entrou × saiu"
        description="Itens por semana: doações recebidas e entregas (últimas 10 semanas)"
      >
        <ColumnChart
          data={flow.map((f) => ({ ...f, semana: weekLabel(f.week) }))}
          xKey="semana"
          series={[
            {
              key: "entradas",
              label: "Doações recebidas",
              color: "var(--color-chart-in)",
            },
            {
              key: "entregas",
              label: "Entregues",
              color: "var(--color-chart-out)",
            },
          ]}
        />
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Atendimentos por área"
          description="Entregas registradas por semana"
        >
          <ColumnChart
            data={byArea.map((w) => ({ ...w, semana: weekLabel(w.week) }))}
            xKey="semana"
            series={areas.map((a) => ({
              key: a,
              label: AREA_LABELS[a],
              color: AREA_COLORS[a],
            }))}
            stacked
          />
        </ChartCard>

        <ChartCard
          title="Novos cadastros por evento"
          description="Famílias que chegaram no evento e as que voltaram"
        >
          {newByEvent.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum evento ainda.
            </p>
          ) : (
            <ColumnChart
              data={newByEvent.map((e) => ({
                ...e,
                evento: e.event.replace(/^Ação Vida Viva — /, ""),
              }))}
              xKey="evento"
              series={[
                {
                  key: "novos",
                  label: "Novos cadastros",
                  color: "var(--color-chart-new)",
                },
                {
                  key: "retornos",
                  label: "Já cadastradas",
                  color: "var(--color-chart-back)",
                },
              ]}
              stacked
            />
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Estoque × mínimo"
        description="As categorias abaixo do mínimo aparecem primeiro"
      >
        {stock.length === 0 ? (
          <p className="text-sm text-muted-foreground">Estoque vazio.</p>
        ) : (
          <StockBars
            rows={stock.map((s) => ({
              ...s,
              area: AREA_LABELS[s.area],
              areaColor: AREA_COLORS[s.area],
            }))}
          />
        )}
      </ChartCard>
    </>
  );
}

async function Attention({
  user,
  areas,
}: {
  user: CurrentUser;
  areas: StockArea[];
}) {
  const items: { href?: string; text: string; warn?: boolean }[] = [];

  // Tudo o que não depende de outra consulta vai junto (antes eram 5 idas ao banco em fila).
  const coordinated = AREAS.filter((a) => isCoordinator(user, a));
  const [perArea, quick, without, event, review] = await Promise.all([
    Promise.all(
      areas.map(async (a) => {
        const [low, pending] = await Promise.all([getLowStock(a), countPendingDonations(a)]);
        return { area: a, low, pending };
      }),
    ),
    isCoordinator(user, "CADASTRO") ? countQuickRegistrations() : 0,
    isCoordinator(user, "ACOMPANHAMENTO") ? countFamiliesWithoutService() : 0,
    getActiveEvent(),
    canDecideBasketProgram(user) ? countEnrollmentsInReview() : 0,
  ]);
  for (const { area, low, pending } of perArea) {
    const slug = stockAreaSlug(area);
    for (const l of low) {
      items.push({
        href: `/estoque/${slug}`,
        text: `${l.name} acabando: ${l.balance} de ${l.minStock}`,
        warn: true,
      });
    }
    if (pending) {
      items.push({
        href: `/estoque/${slug}/doados`,
        text: `${pending} ${pending === 1 ? "doação avulsa" : "doações avulsas"} sem destinatário (${AREA_LABELS[area]})`,
      });
    }
  }
  // Fichas incompletas: coordenador do Cadastro. Famílias sem atendimento: coordenador do Acompanhamento.
  if (quick) items.push({ href: "/familias", text: quick === 1 ? "1 ficha incompleta" : `${quick} fichas incompletas` });
  if (without) items.push({ href: "/relatorios/familias?sem=1", text: `${without} famílias sem atendimento há 60 dias` });
  // Escala do evento ativo: setores que o usuário coordena e ainda têm posto descoberto.
  if (event && coordinated.length > 0) {
    const slots = await listSchedule(event.id, coordinated);
    for (const area of coordinated) {
      const { missing } = summarize(
        slots.filter((s) => s.area === area),
        eventWindow(event),
      );
      if (missing) {
        items.push({
          href: `/escala/${areaSlug(area)}?evento=${event.id}`,
          text: `Escala: ${missing === 1 ? "falta 1 voluntário" : `faltam ${missing} voluntários`} em ${AREA_LABELS[area]}`,
          warn: true,
        });
      }
    }
  }
  if (review) {
    items.push({
      href: "/programa-cestas?status=EM_AVALIACAO",
      text: `${review} ${review === 1 ? "inscrição" : "inscrições"} de cesta em avaliação`,
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TriangleAlert className="size-4 text-amber-600" /> Precisa de atenção
        </CardTitle>
        <CardDescription>
          {items.length ? `${items.length} pendências` : "Tudo em dia 🎉"}
        </CardDescription>
      </CardHeader>
      {items.length > 0 && (
        <CardContent>
          <ul className="space-y-2">
            {items.map((i) => {
              const className = `flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                i.warn
                  ? "border-amber-200 bg-amber-50 text-amber-950"
                  : "bg-muted/40"
              }`;
              const content = (
                <>
                  {i.warn ? (
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  ) : (
                    <ArrowDownToLine className="mt-0.5 size-4 shrink-0 rotate-[-90deg] text-muted-foreground" />
                  )}
                  <span>{i.text}</span>
                </>
              );
              return (
                <li key={i.text}>
                  {i.href ? (
                    <Link
                      href={i.href}
                      className={`${className} transition-colors hover:bg-accent`}
                    >
                      {content}
                    </Link>
                  ) : (
                    <p className={className}>{content}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
