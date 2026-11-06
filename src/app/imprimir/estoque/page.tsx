import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/print-button";
import { ButtonLink, Loading } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, describeVariant, parseStockArea, stockAreaSlug } from "@/lib/constants";
import { getLowStock, getStockBalance } from "@/lib/data/stock";

export const metadata: Metadata = { title: "Imprimir estoque" };

// Estoque no papel: serve para conferir o depósito (coluna "Contagem" para anotar à mão) e para
// deixar na mesa no dia. Fora do layout com menu.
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
  const byCategory = Map.groupBy(balance, (l) => l.categoryName);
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
        </div>
        <Image src="/brand/semeando-familia.png" alt="Igreja Semeando Família" width={634} height={226} className="h-auto w-36" />
      </header>

      {byCategory.size === 0 && <p>Nada em estoque.</p>}
      <div className="space-y-5">
        {[...byCategory].map(([name, lines]) => {
          const sum = lines.reduce((s, l) => s + l.balance, 0);
          const lowInfo = lowByName.get(name);
          return (
            <div key={name} className="break-inside-avoid">
              <div className="flex items-baseline justify-between gap-4 border-b border-stone-400 pb-1">
                <h2 className="text-base font-bold">
                  {name}
                  {lowInfo && <span className="ml-2 text-xs font-semibold uppercase">· acabando (mínimo {lowInfo.minStock})</span>}
                </h2>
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
                      <td className="py-1.5 pr-2">{describeVariant(l)}</td>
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
      <p className="mt-4 text-xs text-stone-500">Impresso em {printedAt} por {user.name}.</p>
    </div>
  );
}
