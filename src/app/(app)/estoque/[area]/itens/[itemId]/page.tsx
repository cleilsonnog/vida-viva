import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { isCoordinator, requireArea } from "@/lib/auth";
import { describeVariant, MOVEMENT_LABELS, parseStockArea } from "@/lib/constants";
import { getItem, listItemMovements } from "@/lib/data/stock";
import { adjustStock } from "../../../actions";
import { AdjustmentForm } from "./adjustment-form";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Item do estoque" };

export default function ItemPage(props: PageProps<"/estoque/[area]/itens/[itemId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Item {...props} />
    </Suspense>
  );
}

async function Item({ params }: PageProps<"/estoque/[area]/itens/[itemId]">) {
  const { area: slug, itemId } = await params;
  const area = parseStockArea(slug);
  if (!area || !isUuid(itemId)) notFound();
  const user = await requireArea(area);
  const [item, movements] = await Promise.all([getItem(area, itemId), listItemMovements(itemId)]);
  if (!item) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title={item.categoryName}
        description={`${describeVariant(item)} · saldo atual: ${item.balance}`}
        actions={
          <ButtonLink href={`/estoque/${slug}`} variant="secondary">
            Voltar ao estoque
          </ButtonLink>
        }
      />

      {item.balance > 0 || isCoordinator(user, area) ? (
        <Card>
          <h2 className="mb-3 text-lg font-medium">Saída avulsa{isCoordinator(user, area) && " ou ajuste"}</h2>
          <AdjustmentForm
            action={adjustStock.bind(null, area, itemId)}
            balance={item.balance}
            canAdjust={isCoordinator(user, area)}
          />
        </Card>
      ) : null}

      <section>
        <h2 className="mb-3 text-lg font-medium">Histórico</h2>
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {movements.length === 0 && <li className="px-4 py-3 text-stone-600">Sem movimentações.</li>}
          {movements.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {MOVEMENT_LABELS[m.type]}
                  {m.donor && ` — ${m.donor}`}
                  {m.familyId && (
                    <>
                      {" — "}
                      <Link href={`/familias/${m.familyId}`} className="text-brand-800 underline">
                        ficha nº {m.familyCode}
                      </Link>
                    </>
                  )}
                </p>
                <p className="text-sm text-stone-600">
                  {m.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {m.userName}
                </p>
                {m.type === "SAIDA_DOACAO" && !m.familyId && (
                  <p className="text-sm">
                    {m.recipient ? (
                      `Para: ${m.recipient}`
                    ) : (
                      <Link href={`/estoque/${slug}/doados/${m.id}`} className="text-amber-800 underline">
                        Destinatário pendente — informar
                      </Link>
                    )}
                  </p>
                )}
                {m.notes && <p className="text-sm text-stone-700">{m.notes}</p>}
              </div>
              <span
                className={`font-medium tabular-nums ${m.quantity < 0 ? "text-red-700" : "text-brand-800"}`}
              >
                {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
