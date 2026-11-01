import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, parseServiceArea } from "@/lib/constants";
import { listServiceTypes } from "@/lib/data/services";
import { createServiceType, setServiceTypeActive } from "../../actions";
import { ServiceTypeForm } from "./service-type-form";

export const metadata: Metadata = { title: "Serviços" };

export default function ServiceTypesPage(props: PageProps<"/atendimentos/[area]/tipos">) {
  return (
    <Suspense fallback={<Loading />}>
      <ServiceTypes {...props} />
    </Suspense>
  );
}

async function ServiceTypes({ params }: PageProps<"/atendimentos/[area]/tipos">) {
  const { area: slug } = await params;
  const area = parseServiceArea(slug);
  if (!area) notFound();
  await requireArea(area, { coordinator: true });
  const list = await listServiceTypes(area, { includeInactive: true });

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Serviços — ${AREA_LABELS[area]}`}
        description="Os tipos de atendimento desta área. Desativar só esconde dos novos registros."
        actions={
          <ButtonLink href={`/atendimentos/${slug}`} variant="secondary">
            Voltar
          </ButtonLink>
        }
      />
      <Card>
        <ServiceTypeForm action={createServiceType.bind(null, area)} />
      </Card>
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {list.length === 0 && <li className="px-4 py-3 text-stone-600">Nenhum serviço ainda.</li>}
        {list.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="font-medium">
              {t.name} {!t.active && <Badge>Desativado</Badge>}
            </p>
            <form action={setServiceTypeActive.bind(null, area, t.id, !t.active)}>
              <Button type="submit" variant="secondary">
                {t.active ? "Desativar" : "Reativar"}
              </Button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
