import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/print-button";
import { ButtonLink, Loading } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, describeVariant, groupByAudience, parseStockArea, stockAreaSlug } from "@/lib/constants";
import { getLowStock, getStockBalance } from "@/lib/data/stock";

export const metadata: Metadata = { title: "Imprimir estoque" };

// Estoque no papel: serve para conferir o depósito (coluna "Contagem" para anotar à mão) e para
// deixar na mesa no dia. Fora do layout com menu. Separado por público (as abas da ficha), cada um
// começando numa folha: dá para dividir a contagem do depósito entre as pessoas.
export default function PrintStockPage(props: PageProps<"/imprimir/estoque">) {
  return (
    <Suspense fallback={<Loading />}>
      <PrintStock {...props} />
    </Suspense>
  );
}

async function PrintStock({ searchParams }: PageProps<"/imprimir/estoque">) {
  const query = await searchParams;
  const area = typeof query.area === "string" ? parseStockArea(query.area) : null;
  if (!area) notFound();
  const user = await requireArea(area);
  const [balance, low] = await Promise.all([getStockBalance(area), getLowStock(area)]);
  const lowByName = new Map(low.map((l) => [l.name, l]));
  const audiences = groupByAudience(balance);
  // Com um público só (Cestas), sem título de público nem quebra de folha.
  const split = audiences.length > 1;
  const total = balance.reduce((s, l) => s + l.balance, 0);
  const printedAt = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

  return (
    <div className="mx-auto w-full max-w-4xl bg-white p-6 text-stone-900 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap gap-2 print:hidden">
        <PrintButton />
        <ButtonLink href={`/estoque/${stockAreaSlug(area)}`} variant="secondary">
          Voltar
        </ButtonLink>
      </div>

      <header className="mb-4 flex items-start justify-between gap-4 border-b-2 border-stone-800 pb-3">
        <div>
          <p className="text-sm uppercase tracking-wide text-stone-600">Estoque</p>
          <h1 className="text-2xl font-bold">{AREA_LABELS[area]}</h1>
          <p className="text-sm">
            Posição de {printedAt} · {total} {total === 1 ? "item" : "itens"}
            {low.length > 0 && ` · ${low.length} ${low.length === 1 ? "categoria acabando" : "categorias acabando"}`}
          </p>
          {split && low.length > 0 && (
            <p className="text-sm">
              Acabando (somando todos os públicos): {low.map((l) => `${l.name} ${l.balance} de ${l.minStock}`).join(" · ")}
            </p>
          )}
        </div>
        <Image src="/brand/semeando-familia.png" alt="Igreja Semeando Família" width={634} height={226} className="h-auto w-36" />
      </header>

      {audiences.length === 0 && <p>Nada em estoque.</p>}
      {audiences.map((a, i) => {
        const audienceTotal = a.lines.reduce((s, l) => s + l.balance, 0);
        return (
          <section key={a.key} className={split && i > 0 ? "mt-8 break-before-page print:mt-0" : undefined}>
            {split && (
              <div className="mb-3 flex items-baseline justify-between gap-4 rounded bg-stone-100 px-3 py-2">
                <h2 className="text-lg font-bold">{a.label}</h2>
                <p className="text-sm font-semibold tabular-nums">{audienceTotal} itens</p>
              </div>
            )}
            <div className="space-y-5">
              {[...Map.groupBy(a.lines, (l) => l.categoryName)].map(([name, lines]) => {
                const sum = lines.reduce((s, l) => s + l.balance, 0);
                // O mínimo é da categoria inteira: separado por público, a marca ficaria no público errado.
                const lowInfo = split ? undefined : lowByName.get(name);
                return (
                  <div key={name} className="break-inside-avoid">
                    <div className="flex items-baseline justify-between gap-4 border-b border-stone-400 pb-1">
                      <h3 className="text-base font-bold">
                        {name}
                        {lowInfo && (
                          <span className="ml-2 text-xs font-semibold uppercase">· acabando (mínimo {lowInfo.minStock})</span>
                        )}
                      </h3>
                      <p className="text-sm font-semibold tabular-nums">{sum}</p>
                    </div>
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-stone-300 text-left text-xs text-stone-600">
                          <th className="py-1 pr-2 font-medium">Variante</th>
                          <th className="w-20 py-1 pr-2 text-right font-medium">Saldo</th>
                          <th className="w-28 py-1 text-center font-medium">Contagem</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((l) => (
                          <tr key={l.itemId} className="border-b border-stone-200">
                            <td className="py-1.5 pr-2">{describeVariant(l, split ? a.hide : {})}</td>
                            <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{l.balance}</td>
                            <td className="py-1.5">
                              <span className="mx-auto block w-20 border-b border-dotted border-stone-400">&nbsp;</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      <p className="mt-4 text-xs text-stone-500">Impresso em {printedAt} por {user.name}.</p>
    </div>
  );
}
