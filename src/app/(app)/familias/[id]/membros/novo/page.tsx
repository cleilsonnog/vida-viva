import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { Suspense } from "react";
import { PersonForm } from "../person-form";

export const metadata: Metadata = { title: "Adicionar pessoa" };

export default function NewPersonPage({ params }: PageProps<"/familias/[id]/membros/novo">) {
  return (
    <>
      <PageHeader title="Adicionar pessoa à família" />
      <Suspense>
        <NewPerson params={params} />
      </Suspense>
    </>
  );
}

async function NewPerson({ params }: { params: PageProps<"/familias/[id]/membros/novo">["params"] }) {
  const { id } = await params;
  return <PersonForm familyId={id} />;
}
