import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { describeVariant, isBoothArea, parseStockArea } from "@/lib/constants";
import { getBooth } from "@/lib/data/booths";
import { getActiveEvent } from "@/lib/data/events";
import { listAvailableItems } from "@/lib/data/stock";
import { sendToBooth } from "../../actions";
import { BoothLinesForm } from "../../booth-lines-form";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Levar brindes para a barraca" };

export default function SendPage(props: PageProps<"/estoque/[area]/barracas/[boothId]/saida">) {
  return (
    <Suspense fallback={<Loading />}>
      <Send {...props} />
    </Suspense>
  );
}

async function Send({ params }: PageProps<"/estoque/[area]/barracas/[boothId]/saida">) {
  const { area: slug, boothId } = await params;
  const area = parseStockArea(slug);
  if (!area || !isBoothArea(area) || !isUuid(boothId)) notFound();
  await requireArea(area);
  const [booth, event, available] = await Promise.all([getBooth(area, boothId), getActiveEvent(), listAvailableItems(area)]);
  if (!booth || !booth.active) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Levar brindes — ${booth.name}`}
        description="Digite quantos de cada item vão para a barraca. Eles saem do estoque agora; no fim, devolva o que sobrar."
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
      ) : available.length === 0 ? (
        <Card>
          <p className="text-stone-700">O estoque está vazio. Registre as doações primeiro.</p>
        </Card>
      ) : (
        <BoothLinesForm
          action={sendToBooth.bind(null, area, booth.id)}
          items={available.map((l) => ({ itemId: l.itemId, category: l.categoryName, label: describeVariant(l), max: l.balance }))}
          maxLabel="em estoque"
          submitLabel="Registrar saída"
        />
      )}
    </div>
  );
}
