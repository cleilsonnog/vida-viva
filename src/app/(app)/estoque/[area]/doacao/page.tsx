import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, parseStockArea, stockAreaSlug } from "@/lib/constants";
import { listCategories } from "@/lib/data/stock";
import { todayIso } from "@/lib/text";
import { registerDonation } from "../../actions";
import { DonationForm } from "./donation-form";

export const metadata: Metadata = { title: "Registrar doação" };

export default function DonationPage(props: PageProps<"/estoque/[area]/doacao">) {
  return (
    <Suspense fallback={<Loading />}>
      <Donation {...props} />
    </Suspense>
  );
}

async function Donation({ params }: PageProps<"/estoque/[area]/doacao">) {
  const area = parseStockArea((await params).area);
  if (!area) notFound();
  await requireArea(area);
  const categories = await listCategories(area);

  return (
    <>
      <PageHeader
        title="Registrar doação"
        description={`${AREA_LABELS[area]}: o que chegou entra direto no estoque.`}
      />
      {categories.length === 0 ? (
        <Card>
          <p className="text-stone-600">
            Esta área ainda não tem categorias. Peça a um coordenador para criar.
          </p>
        </Card>
      ) : (
        <DonationForm
          action={registerDonation.bind(null, area)}
          categories={categories}
          today={todayIso()}
          cancelHref={`/estoque/${stockAreaSlug(area)}`}
        />
      )}
    </>
  );
}
