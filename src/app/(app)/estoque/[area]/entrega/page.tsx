import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { isCoordinator, requireArea, type CurrentUser } from "@/lib/auth";
import {
  AREA_LABELS,
  basketBlockReason,
  describeVariant,
  stockAudienceOf,
  parseStockArea,
  stockAreaSlug,
  type StockArea,
} from "@/lib/constants";
import { getOpenEnrollment } from "@/lib/data/baskets";
import { getActiveEvent } from "@/lib/data/events";
import { getFamily } from "@/lib/data/families";
import {
  getReceivedInEvent,
  listAvailableItems,
  listFamilyDeliveries,
  listRules,
} from "@/lib/data/stock";
import { ageLabel, formatDate, isUuid, todayIso } from "@/lib/text";
import { searchSchema } from "@/lib/validations";
import { deliver } from "../../actions";
import { FamilySearch } from "@/components/family-search";
import { DeliveryForm } from "./delivery-form";

export const metadata: Metadata = { title: "Entrega" };

export default function DeliveryPage(props: PageProps<"/estoque/[area]/entrega">) {
  return (
    <Suspense fallback={<Loading />}>
      <Delivery {...props} />
    </Suspense>
  );
}

async function Delivery({ params, searchParams }: PageProps<"/estoque/[area]/entrega">) {
  const [{ area: slug }, query] = await Promise.all([params, searchParams]);
  const area = parseStockArea(slug);
  if (!area) notFound();
  const user = await requireArea(area);
  const familyId = typeof query.familia === "string" ? query.familia : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title={area === "CESTAS" ? "Entregar cesta" : "Registrar entrega"}
        description={`${AREA_LABELS[area]}: dá baixa no estoque e fica no histórico da família.`}
        actions={
          <ButtonLink href={`/estoque/${slug}`} variant="secondary">
            Voltar ao estoque
          </ButtonLink>
        }
      />
      {isUuid(familyId) ? (
        <FamilyDelivery area={area} familyId={familyId} user={user} saved={Boolean(query.ok)} />
      ) : (
        <FamilySearch
          q={searchSchema.parse(query).q}
          href={(id) => `/estoque/${slug}/entrega?familia=${id}`}
        />
      )}
    </div>
  );
}

async function FamilyDelivery({
  area,
  familyId,
  user,
  saved,
}: {
  area: StockArea;
  familyId: string;
  user: CurrentUser;
  saved: boolean;
}) {
  const perPerson = area !== "CESTAS";
  const [family, event, available, deliveries, enrollment] = await Promise.all([
    getFamily(familyId, user),
    getActiveEvent(),
    listAvailableItems(area),
    listFamilyDeliveries(familyId, area),
    perPerson ? null : getOpenEnrollment(familyId),
  ]);
  if (!family) notFound();
  const [rules, received] =
    perPerson && event
      ? await Promise.all([listRules(event.id, area), getReceivedInEvent(familyId, event.id, area)])
      : [[], []];

  const slug = stockAreaSlug(area);
  const responsible = family.people.find((p) => p.isResponsible);
  const thisMonth = `${todayIso().slice(0, 7)}-01`;
  const basketThisMonth = !perPerson && deliveries.some((d) => d.referenceMonth === thisMonth);
  // Cesta só com inscrição ativa; sem ela, o caixa já abre pedindo a liberação do coordenador.
  const blocked = !perPerson && enrollment?.status !== "ATIVA" ? [basketBlockReason(enrollment?.status)] : undefined;

  const people = family.people.map((p) => {
    const age = ageLabel(p.birthDate, p.birthDateKind);
    const got = received.filter((r) => r.personId === p.id).reduce((s, r) => s + r.quantity, 0);
    return {
      id: p.id,
      name: p.fullName.split(" ")[0],
      detail: [age, got && `já levou ${got}`].filter(Boolean).join(" · "),
      sizes: [
        p.shirtSize && `blusa ${p.shirtSize}`,
        p.pantsSize && `calça ${p.pantsSize}`,
        p.shoeSize && `calçado ${p.shoeSize}`,
      ]
        .filter(Boolean)
        .join(" · "),
    };
  });

  return (
    <>
      {saved && (
        <p role="status" className="rounded-lg bg-brand-50 px-4 py-3 text-brand-900">
          Entrega registrada e baixada do estoque.
          {perPerson && " Pode registrar a próxima pessoa da família."}
        </p>
      )}

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">Ficha nº {family.code}</p>
          <p className="flex flex-wrap items-center gap-2 text-lg font-medium">
            {responsible?.fullName ?? "Família sem responsável"}
            {family.churchMemberAt && <Badge tone="sky">Membro da igreja</Badge>}
          </p>
        </div>
        <div className="flex gap-4 text-sm">
          {!perPerson && (
            <Link href={`/familias/${familyId}#cestas`} className="text-brand-800 underline">
              Ver inscrição
            </Link>
          )}
          <Link href={`/estoque/${slug}/entrega`} className="text-brand-800 underline">
            Trocar família
          </Link>
        </div>
      </Card>

      {perPerson && !event && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Nenhum evento ativo: a entrega é registrada sem limite por pessoa.
        </p>
      )}
      {rules.length > 0 && (
        <p className="text-sm text-stone-700">
          Limites por pessoa neste evento:{" "}
          {rules.map((r) => `${r.categoryName ?? "total"} ${r.maxPerPerson}`).join(" · ")}
        </p>
      )}

      {basketThisMonth ? (
        <Card>
          <p className="text-stone-700">
            <Badge tone="emerald">Já recebeu</Badge> A cesta deste mês já foi entregue para esta família.
          </p>
        </Card>
      ) : available.length === 0 ? (
        <Card>
          <p className="text-stone-600">Não há itens com saldo nesta área. Registre uma doação primeiro.</p>
        </Card>
      ) : (
        <DeliveryForm
          key={deliveries[0]?.id ?? "novo"}
          action={deliver.bind(null, area, familyId)}
          perPerson={perPerson}
          people={people}
          items={available.map((i) => ({
            id: i.itemId,
            categoryName: i.categoryName,
            variant: describeVariant(i),
            audience: stockAudienceOf(i),
            balance: i.balance,
          }))}
          canOverride={isCoordinator(user, area)}
          blocked={blocked}
        />
      )}

      <section>
        <h2 className="mb-3 text-lg font-medium">Entregas anteriores desta família</h2>
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {deliveries.length === 0 && <li className="px-4 py-3 text-stone-600">Nenhuma entrega ainda.</li>}
          {deliveries.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="font-medium">
                  {d.personName ?? (d.referenceMonth ? `Cesta de ${formatDate(d.referenceMonth).slice(3)}` : "Família")}
                  {d.overrideReason && (
                    <>
                      {" "}
                      <Badge tone="amber">Liberado pelo coordenador</Badge>
                    </>
                  )}
                </p>
                <p className="text-sm text-stone-600">
                  {d.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {d.userName}
                </p>
              </div>
              <span className="text-sm text-stone-700">{d.total} itens</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
