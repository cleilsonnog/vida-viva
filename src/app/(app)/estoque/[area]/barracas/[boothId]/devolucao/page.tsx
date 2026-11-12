import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { describeVariant, isBoothArea, parseStockArea } from "@/lib/constants";
import { getBooth, getBoothItems } from "@/lib/data/booths";
import { getActiveEvent } from "@/lib/data/events";
import { returnFromBooth } from "../../actions";
import { BoothLinesForm } from "../../booth-lines-form";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Devolver sobra da barraca" };

export default function ReturnPage(props: PageProps<"/estoque/[area]/barracas/[boothId]/devolucao">) {
  return (
    <Suspense fallback={<Loading />}>
      <Return {...props} />
    </Suspense>
  );
}

async function Return({ params }: PageProps<"/estoque/[area]/barracas/[boothId]/devolucao">) {
  const { area: slug, boothId } = await params;
  const area = parseStockArea(slug);
  if (!area || !isBoothArea(area) || !isUuid(boothId)) notFound();
  await requireArea(area);
  const [booth, event] = await Promise.all([getBooth(area, boothId), getActiveEvent()]);
  if (!booth) notFound();
  const atBooth = event ? (await getBoothItems(booth.id, event.id)).filter((r) => r.atBooth > 0) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Devolver sobra — ${booth.name}`}
        description="Conte o que sobrou na barraca e digite aqui. Volta para o estoque; a diferença conta como brinde distribuído."
        actions={
          <ButtonLink href={`/estoque/${slug}/barracas`} variant="secondary">
            Voltar
          </ButtonLink>
        }
      />
      {!event ? (
        <Card>
          <p className="text-stone-700">Sem evento ativo. Peça ao administrador para ativar o evento do dia.</p>
        </Card>
      ) : atBooth.length === 0 ? (
        <Card>
          <p className="text-stone-700">Nada desta barraca para devolver neste evento.</p>
        </Card>
      ) : (
        <BoothLinesForm
          action={returnFromBooth.bind(null, area, booth.id)}
          items={atBooth.map((r) => ({ itemId: r.itemId, category: r.categoryName, label: describeVariant(r), max: r.atBooth }))}
          maxLabel="na barraca"
          submitLabel="Registrar devolução"
          fillAllLabel="Preencher com tudo o que está na barraca"
        />
      )}
    </div>
  );
}
