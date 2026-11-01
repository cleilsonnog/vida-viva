import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getPerson } from "@/lib/data/families";
import { PersonForm } from "../person-form";

export const metadata: Metadata = { title: "Editar pessoa" };

type Props = PageProps<"/familias/[id]/membros/[personId]">;

export default function EditPersonPage({ params }: Props) {
  return (
    <>
      <PageHeader title="Editar pessoa" />
      <Suspense fallback={<Loading />}>
        <EditPerson params={params} />
      </Suspense>
    </>
  );
}

async function EditPerson({ params }: { params: Props["params"] }) {
  const [{ id, personId }] = await Promise.all([params, requireUser()]);
  if (![id, personId].every((v) => /^[0-9a-f-]{36}$/i.test(v))) notFound();
  const person = await getPerson(id, personId);
  if (!person) notFound();
  return <PersonForm familyId={id} person={person} />;
}
