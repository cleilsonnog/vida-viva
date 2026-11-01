import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { describeVariant, parseStockArea } from "@/lib/constants";
import { getFamily } from "@/lib/data/families";
import { listPendingDonations } from "@/lib/data/stock";
import { searchSchema } from "@/lib/validations";
import { assignRecipient } from "../../../actions";
import { FamilySearch } from "@/components/family-search";
import { RecipientForm } from "./recipient-form";

export const metadata: Metadata = { title: "Informar destinatário" };

const UUID = /^[0-9a-f-]{36}$/i;

export default function AssignPage(props: PageProps<"/estoque/[area]/doados/[movementId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Assign {...props} />
    </Suspense>
  );
}

async function Assign({ params, searchParams }: PageProps<"/estoque/[area]/doados/[movementId]">) {
  const [{ area: slug, movementId }, query] = await Promise.all([params, searchParams]);
  const area = parseStockArea(slug);
  if (!area || !UUID.test(movementId)) notFound();
  const user = await requireArea(area);
  const [donation] = await listPendingDonations(area, movementId);
  if (!donation) notFound();

  const familyId = typeof query.familia === "string" && UUID.test(query.familia) ? query.familia : null;
  const family = familyId ? await getFamily(familyId, user) : null;
  const here = `/estoque/${slug}/doados/${movementId}`;
  const action = assignRecipient.bind(null, area, movementId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Para quem foi a doação?"
        description={`${donation.quantity} un. de ${donation.categoryName} — ${describeVariant(donation)}`}
        actions={
          <ButtonLink href={`/estoque/${slug}/doados`} variant="secondary">
            Voltar
          </ButtonLink>
        }
      />

      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Família com ficha</h2>
        {family ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                Ficha nº {family.code} —{" "}
                <strong>{family.people.find((p) => p.isResponsible)?.fullName ?? "sem responsável"}</strong>
              </p>
              <Link href={here} className="text-sm text-brand-800 underline">
                Trocar família
              </Link>
            </div>
            <RecipientForm
              mode="FAMILIA"
              action={action.bind(null, family.id)}
              people={
                area === "CESTAS" ? [] : family.people.map((p) => ({ id: p.id, label: p.fullName }))
              }
            />
          </>
        ) : (
          <FamilySearch q={searchSchema.parse(query).q} href={(id) => `${here}?familia=${id}`} />
        )}
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Sem ficha</h2>
        <p className="text-sm text-stone-600">Outra instituição ou pessoa que não está cadastrada.</p>
        <RecipientForm mode="NOME" action={action.bind(null, null)} people={[]} />
      </Card>
    </div>
  );
}
