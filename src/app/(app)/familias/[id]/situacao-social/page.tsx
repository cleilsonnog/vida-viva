import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading, PageHeader } from "@/components/ui";
import { canSeeSocial, requireUser } from "@/lib/auth";
import { getFamily } from "@/lib/data/families";
import { SocialForm } from "./social-form";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Situação social" };

// Acompanhamento e Espaço Social revisam renda, moradia, benefícios e observações sociais.
export default function SocialSituationPage({ params }: PageProps<"/familias/[id]/situacao-social">) {
  return (
    <Suspense fallback={<Loading />}>
      <SocialSituation params={params} />
    </Suspense>
  );
}

async function SocialSituation({ params }: { params: PageProps<"/familias/[id]/situacao-social">["params"] }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  if (!canSeeSocial(user)) redirect("/sem-acesso");
  if (!isUuid(id)) notFound();
  const family = await getFamily(id, user);
  if (!family) notFound();
  const responsible = family.people.find((p) => p.isResponsible);

  return (
    <>
      <PageHeader title={`Situação social · Ficha nº ${family.code}`} description={responsible?.fullName ?? undefined} />
      {/* Só os 4 campos: o resto da ficha não vai ao navegador. */}
      <SocialForm
        familyId={family.id}
        values={{
          incomeRange: family.incomeRange,
          housing: family.housing,
          governmentBenefits: family.governmentBenefits,
          socialNotes: family.socialNotes,
        }}
      />
    </>
  );
}
