import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { isBoothArea, parseStockArea } from "@/lib/constants";
import { getBooth, getBoothTally } from "@/lib/data/booths";
import { getActiveEvent } from "@/lib/data/events";
import { Tally } from "./tally";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Contador da barraca" };

export default function TallyPage(props: PageProps<"/estoque/[area]/barracas/[boothId]/contador">) {
  return (
    <Suspense fallback={<Loading />}>
      <TallyScreen {...props} />
    </Suspense>
  );
}

async function TallyScreen({ params }: PageProps<"/estoque/[area]/barracas/[boothId]/contador">) {
  const { area: slug, boothId } = await params;
  const area = parseStockArea(slug);
  if (!area || !isBoothArea(area) || !isUuid(boothId)) notFound();
  await requireArea(area);
  const [booth, event] = await Promise.all([getBooth(area, boothId), getActiveEvent()]);
  if (!booth || !booth.active) notFound();

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        title={booth.name}
        description="Toque uma vez para cada criança que brincou. Só conta o número, sem nomes."
        actions={
          <ButtonLink href={`/estoque/${slug}/barracas`} variant="secondary">
            Voltar
          </ButtonLink>
        }
      />
      {event ? (
        <Tally area={area} boothId={booth.id} initial={await getBoothTally(booth.id, event.id)} />
      ) : (
        <Card>
          <p className="text-stone-700">Sem evento ativo. Peça ao administrador para ativar o evento do dia.</p>
        </Card>
      )}
    </div>
  );
}
