import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { getFamily } from "@/lib/data/families";
import { FamilyForm } from "./family-form";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Editar ficha" };

export default function EditFamilyPage({ params }: PageProps<"/familias/[id]/editar">) {
  return (
    <Suspense fallback={<Loading />}>
      <EditFamily params={params} />
    </Suspense>
  );
}

async function EditFamily({ params }: { params: PageProps<"/familias/[id]/editar">["params"] }) {
  const [{ id }, user] = await Promise.all([params, requireArea("CADASTRO")]);
  if (!isUuid(id)) notFound();
  const family = await getFamily(id, user);
  if (!family) notFound();
  const responsible = family.people.find((p) => p.isResponsible);

  return (
    <>
      <PageHeader
        title={`Ficha nº ${family.code}`}
        description={responsible?.fullName ?? undefined}
      />
      {/* Só os campos do formulário (página só do Cadastro, que vê CPF e RG inteiros): anotações e acompanhamentos não vão. */}
      <FamilyForm
        people={family.people.map((p) => ({
          id: p.id,
          fullName: p.fullName,
          cpf: p.cpf,
          rg: p.rg,
          birthDate: p.birthDate,
          birthDateKind: p.birthDateKind,
          gender: p.gender,
          relationship: p.relationship,
          isResponsible: p.isResponsible,
          shirtSize: p.shirtSize,
          pantsSize: p.pantsSize,
          shoeSize: p.shoeSize,
        }))}
        family={{
          id: family.id,
          status: family.status,
          phone: family.phone,
          street: family.street,
          number: family.number,
          neighborhood: family.neighborhood,
          city: family.city,
          reference: family.reference,
          churchMember: !!family.churchMemberAt,
        }}
      />
    </>
  );
}
