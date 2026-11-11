import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FamilySearch } from "@/components/family-search";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, ENROLLMENT_LABELS, parseServiceArea } from "@/lib/constants";
import { listFamilyEnrollments } from "@/lib/data/baskets";
import { getFamily } from "@/lib/data/families";
import { listServiceTypes } from "@/lib/data/services";
import { ageFrom } from "@/lib/text";
import { searchSchema } from "@/lib/validations";
import { registerService, registerSocialService } from "../../actions";
import { ServiceForm } from "./service-form";

export const metadata: Metadata = { title: "Registrar atendimento" };

export default function NewServicePage(props: PageProps<"/atendimentos/[area]/novo">) {
  return (
    <Suspense fallback={<Loading />}>
      <NewService {...props} />
    </Suspense>
  );
}

async function NewService({ params, searchParams }: PageProps<"/atendimentos/[area]/novo">) {
  const [{ area: slug }, query] = await Promise.all([params, searchParams]);
  const area = parseServiceArea(slug);
  if (!area) notFound();
  const user = await requireArea(area);
  const familyId = typeof query.familia === "string" && /^[0-9a-f-]{36}$/i.test(query.familia) ? query.familia : null;

  const header = (
    <PageHeader
      title="Registrar atendimento"
      description={AREA_LABELS[area]}
      actions={
        <ButtonLink href={`/atendimentos/${slug}`} variant="secondary">
          Voltar
        </ButtonLink>
      }
    />
  );

  if (!familyId) {
    return (
      <div className="space-y-6">
        {header}
        <FamilySearch q={searchSchema.parse(query).q} href={(id) => `/atendimentos/${slug}/novo?familia=${id}`} />
      </div>
    );
  }

  const [family, types, enrollments] = await Promise.all([
    getFamily(familyId, user),
    listServiceTypes(area),
    area === "SOCIAL" ? listFamilyEnrollments(familyId) : [],
  ]);
  if (!family) notFound();
  const openEnrollment = enrollments.find((e) => e.status !== "ENCERRADA");
  const basketStatus = openEnrollment ? ENROLLMENT_LABELS[openEnrollment.status] : null;
  const responsible = family.people.find((p) => p.isResponsible);

  return (
    <div className="space-y-6">
      {header}
      {query.ok && (
        <p role="status" className="rounded-lg bg-brand-50 px-4 py-3 text-brand-900">
          {area === "SOCIAL"
            ? "Atendimento registrado e situação social salva."
            : "Atendimento registrado. Pode registrar outra pessoa da família."}
          {query.cesta === "indicada" && " Família indicada ao programa de cestas: a coordenação vai avaliar."}
          {query.cesta === "aberta" && " A família já tinha inscrição em aberto no programa de cestas; nenhuma nova foi criada."}
        </p>
      )}
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">Ficha nº {family.code}</p>
          <p className="text-lg font-medium">{responsible?.fullName ?? "Família sem responsável"}</p>
        </div>
        <Link href={`/atendimentos/${slug}/novo`} className="text-sm text-brand-800 underline">
          Trocar família
        </Link>
      </Card>
      {types.length === 0 ? (
        <Card>
          <p className="text-stone-600">Esta área ainda não tem serviços cadastrados. Peça a um coordenador.</p>
        </Card>
      ) : (
        <ServiceForm
          key={String(query.ok ?? "")}
          action={area === "SOCIAL" ? registerSocialService.bind(null, family.id) : registerService.bind(null, area, family.id)}
          people={family.people.map((p) => {
            const age = ageFrom(p.birthDate);
            return { id: p.id, label: `${p.fullName}${age !== null ? ` (${age} anos)` : ""}` };
          })}
          types={types}
          // Só os 4 campos do formulário: o resto da ficha (pessoas, acompanhamentos) não vai ao navegador.
          social={
            area === "SOCIAL"
              ? {
                  incomeRange: family.incomeRange,
                  housing: family.housing,
                  governmentBenefits: family.governmentBenefits,
                  socialNotes: family.socialNotes,
                }
              : undefined
          }
          basketStatus={basketStatus}
        />
      )}
    </div>
  );
}
