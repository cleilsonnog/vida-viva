import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, parseStockArea, stockAreaSlug } from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { listCategories, listRules } from "@/lib/data/stock";
import { formatDate } from "@/lib/text";
import { createRule, deleteRule } from "../../actions";
import { RuleForm } from "./rule-form";

export const metadata: Metadata = { title: "Limites por pessoa" };

export default function RulesPage(props: PageProps<"/estoque/[area]/limites">) {
  return (
    <Suspense fallback={<Loading />}>
      <Rules {...props} />
    </Suspense>
  );
}

async function Rules({ params }: PageProps<"/estoque/[area]/limites">) {
  const area = parseStockArea((await params).area);
  // Cestas já têm o limite fixo de uma por família por mês.
  if (!area || area === "CESTAS") notFound();
  await requireArea(area, { coordinator: true });
  const event = await getActiveEvent();
  const [rules, categories] = event
    ? await Promise.all([listRules(event.id, area), listCategories(area)])
    : [[], []];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Limites — ${AREA_LABELS[area]}`}
        description={
          event
            ? `Quanto cada pessoa pode levar em ${event.name} (${formatDate(event.date)}).`
            : "Os limites valem para o evento ativo."
        }
        actions={
          <ButtonLink href={`/estoque/${stockAreaSlug(area)}`} variant="secondary">
            Voltar ao estoque
          </ButtonLink>
        }
      />
      {!event ? (
        <Card>
          <p className="text-stone-600">Nenhum evento ativo. Peça a um administrador para ativar um evento.</p>
        </Card>
      ) : (
        <>
          <Card>
            <RuleForm
              action={createRule.bind(null, area)}
              categories={Object.fromEntries(categories.map((c) => [c.id, c.name]))}
            />
          </Card>
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
            {rules.length === 0 && (
              <li className="px-4 py-3 text-stone-600">Sem limites: cada pessoa pode levar quanto houver.</li>
            )}
            {rules.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <p>
                  <span className="font-medium">{r.categoryName ?? "Total da área"}</span>: até{" "}
                  {r.maxPerPerson} por pessoa
                </p>
                <form action={deleteRule.bind(null, area, r.id)}>
                  <Button type="submit" variant="secondary">
                    Remover
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
