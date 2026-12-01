import { FileDown, Printer, Warehouse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { hasArea, isCoordinator, requireArea, requireUser } from "@/lib/auth";
import {
  AREA_LABELS,
  describeVariant,
  audienceSections,
  groupByAudience,
  isBoothArea,
  parseStockArea,
  STOCK_AREAS,
  stockAreaSlug,
  type StockArea,
} from "@/lib/constants";
import { countPendingDonations, getLowStock, getStockBalance, listRecentDonations } from "@/lib/data/stock";
import { formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Estoque" };

export default function StockPage(props: PageProps<"/estoque/[area]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Stock {...props} />
    </Suspense>
  );
}

async function Stock({ params, searchParams }: PageProps<"/estoque/[area]">) {
  const [{ area: slug }, query] = await Promise.all([params, searchParams]);
  const area = parseStockArea(slug);
  if (!area) notFound();
  const user = await requireArea(area);
  const [balance, donations, pending, low] = await Promise.all([
    getStockBalance(area),
    listRecentDonations(area),
    countPendingDonations(area),
    getLowStock(area),
  ]);
  const lowByName = new Map(low.map((l) => [l.name, l]));

  const total = balance.reduce((s, l) => s + l.balance, 0);
  // Uma aba por público (as mesmas da ficha); só aparecem as que têm peças.
  const audiences = groupByAudience(balance);
  const audience = audiences.find((a) => a.key === query.publico) ?? audiences[0];
  // Um cartão por categoria (nos calçados, por categoria e gênero).
  const sections = audience ? audienceSections(audience) : [];
  // Com uma aba só (Cestas, por exemplo), as abas não ajudam: a variante mostra tudo.
  const hide = audiences.length > 1 && audience ? audience.hide : {};

  return (
    <div className="space-y-6">
      <StockTabs current={area} />
      <PageHeader
        title={`Estoque — ${AREA_LABELS[area]}`}
        description={`Toque num item para ver o histórico${isCoordinator(user, area) ? " ou lançar descarte/ajuste" : ""}.`}
        actions={
          <>
            {/* No Kids, os brindes saem pelas barracas; a entrega por criança fica como opção. */}
            {isBoothArea(area) && <ButtonLink href={`/estoque/${slug}/barracas`}>Barracas</ButtonLink>}
            <ButtonLink href={`/estoque/${slug}/entrega`} variant={isBoothArea(area) ? "secondary" : "primary"}>
              {area === "CESTAS" ? "Entregar cesta" : "Registrar entrega"}
            </ButtonLink>
            <ButtonLink href={`/estoque/${slug}/doacao`} variant="secondary">
              Registrar doação
            </ButtonLink>
            <ButtonLink href={`/imprimir/estoque?area=${slug}`} variant="secondary">
              <Printer className="size-4" aria-hidden />
              Imprimir
            </ButtonLink>
            {/* <a> e não Link: é download de arquivo, não navegação. */}
            <a
              href={`/estoque/${slug}/planilha`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 text-base font-medium text-stone-800 transition-colors hover:bg-stone-50"
            >
              <FileDown className="size-4" aria-hidden />
              Exportar planilha
            </a>
            {isCoordinator(user, area) && (
              <>
                {area !== "CESTAS" && (
                  <ButtonLink href={`/estoque/${slug}/limites`} variant="secondary">
                    Limites
                  </ButtonLink>
                )}
                <ButtonLink href={`/estoque/${slug}/categorias`} variant="secondary">
                  Categorias
                </ButtonLink>
                <ButtonLink href={`/estoque/${slug}/importar`} variant="secondary">
                  Importar planilha
                </ButtonLink>
              </>
            )}
          </>
        }
      />

      {/* Total em destaque: é o saldo (entradas − saídas, com ajustes), o mesmo "Em estoque" do painel. */}
      <div className="grid grid-cols-2 gap-4 sm:max-w-xl">
        <Card className={audiences.length > 1 ? "" : "col-span-2 sm:col-span-1"}>
          <p className="flex items-center gap-2 text-sm font-medium text-stone-600">
            <Warehouse className="size-4 text-brand-700" aria-hidden />
            Total em estoque
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-stone-900 sm:text-4xl">{total.toLocaleString("pt-BR")}</p>
          <p className="text-sm text-stone-500">{area === "CESTAS" ? "cestas" : "peças"} agora, já com as correções</p>
        </Card>
        {audiences.length > 1 && audience && (
          <Card>
            <p className="text-sm font-medium text-stone-600">{audience.label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums text-stone-900 sm:text-4xl">
              {audience.lines.reduce((s, l) => s + l.balance, 0).toLocaleString("pt-BR")}
            </p>
            <p className="text-sm text-stone-500">no público escolhido abaixo</p>
          </Card>
        )}
      </div>

      {query.doacao && (
        <p role="status" className="rounded-lg bg-brand-50 px-4 py-3 text-brand-900">
          Doação registrada. O saldo já foi atualizado.
        </p>
      )}
      {query.importado && (
        <p role="status" className="rounded-lg bg-brand-50 px-4 py-3 text-brand-900">
          Planilha importada: {String(query.importado)} itens somados ao estoque.
        </p>
      )}

      {pending > 0 && (
        <Link
          href={`/estoque/${slug}/doados`}
          className="block rounded-lg bg-amber-50 px-4 py-3 text-amber-900 hover:bg-amber-100"
        >
          {pending === 1 ? "1 doação avulsa" : `${pending} doações avulsas`} sem destinatário. Informar para quem foi →
        </Link>
      )}

      {low.length > 0 && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">
          <p className="font-medium">
            Acabando — abaixo do estoque mínimo{audiences.length > 1 && " (somando todos os públicos)"}
          </p>
          <p className="text-sm">
            {low.map((l) => `${l.name}: ${l.balance} de ${l.minStock}`).join(" · ")}
          </p>
        </div>
      )}

      {sections.length === 0 && (
        <Card>
          <p className="text-stone-600">Nada em estoque ainda. Comece registrando uma doação.</p>
        </Card>
      )}
      {audiences.length > 1 && (
        // Quebra em linhas em vez de rolar de lado: no celular a aba escolhida ficava fora da tela.
        <nav aria-label="Público" className="flex flex-wrap gap-2">
          {audiences.map((a) => {
            const sum = a.lines.reduce((s, l) => s + l.balance, 0);
            const active = a.key === audience?.key;
            return (
              <Link
                key={a.key}
                href={`/estoque/${slug}?publico=${a.key}`}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={`min-h-11 inline-flex items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${
                  active
                    ? "bg-brand-700 text-white"
                    : "bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"
                }`}
              >
                {a.label}
                <span className={`tabular-nums ${active ? "text-brand-100" : "text-stone-500"}`}>{sum}</span>
              </Link>
            );
          })}
        </nav>
      )}
      {sections.map(([name, lines]) => (
        <Card key={name} className="p-0 sm:p-0">
          <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
            {/* O mínimo é da categoria inteira: com abas, o selo ficaria no público errado (fica só o aviso acima). */}
            <h2 className="font-medium">
              {name} {audiences.length <= 1 && lowByName.has(name) && <Badge tone="amber">Acabando</Badge>}
            </h2>
            <span className="text-sm text-stone-600">{lines.reduce((s, l) => s + l.balance, 0)}</span>
          </div>
          <ul className="divide-y divide-stone-100">
            {lines.map((l) => (
              <li key={l.itemId}>
                <Link
                  href={`/estoque/${slug}/itens/${l.itemId}`}
                  className="flex items-center justify-between gap-3 px-4 py-2 hover:bg-stone-50"
                >
                  <span className="text-stone-700">{describeVariant(l, hide)}</span>
                  <span className={`font-medium tabular-nums ${l.balance < 0 ? "text-red-700" : ""}`}>
                    {l.balance}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <section>
        <h2 className="mb-3 text-lg font-medium">Últimas doações</h2>
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {donations.length === 0 && <li className="px-4 py-3 text-stone-600">Nenhuma doação registrada.</li>}
          {donations.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="font-medium">{d.donor ?? "Doador não informado"}</p>
                <p className="text-sm text-stone-600">
                  {formatDate(d.receivedAt)} · registrado por {d.userName}
                </p>
              </div>
              <span className="text-sm text-stone-700">{d.total} itens</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

async function StockTabs({ current }: { current: StockArea }) {
  const user = await requireUser();
  const areas = STOCK_AREAS.filter((a) => hasArea(user, a));
  if (areas.length < 2) return null;
  return (
    <nav className="flex gap-2 overflow-x-auto">
      {areas.map((a) => (
        <Link
          key={a}
          href={`/estoque/${stockAreaSlug(a)}`}
          className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${
            a === current ? "bg-brand-700 text-white" : "bg-white text-stone-700 ring-1 ring-stone-300"
          }`}
        >
          {AREA_LABELS[a]}
        </Link>
      ))}
    </nav>
  );
}
