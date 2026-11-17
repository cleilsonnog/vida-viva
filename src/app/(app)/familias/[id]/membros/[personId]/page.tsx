import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading, PageHeader } from "@/components/ui";
import { canEditPeople, hasArea, requireUser } from "@/lib/auth";
import { getPerson } from "@/lib/data/families";
import { isUuid, maskCpf, maskRg } from "@/lib/text";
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
  const [{ id, personId }, user] = await Promise.all([params, requireUser()]);
  if (![id, personId].every(isUuid)) notFound();
  // Alterar quem já está cadastrado: Cadastro, coordenadores e admin (a action confere de novo).
  if (!canEditPeople(user)) redirect("/sem-acesso");
  const person = await getPerson(id, personId);
  if (!person) notFound();
  // Fora do Cadastro, CPF e RG já gravados aparecem mascarados e não podem ser trocados (nem chegam inteiros ao navegador).
  if (!hasArea(user, "CADASTRO")) {
    return (
      <PersonForm
        familyId={id}
        person={{ ...person, cpf: null, rg: null }}
        lockedCpf={person.cpf ? maskCpf(person.cpf) : undefined}
        lockedRg={person.rg ? maskRg(person.rg) : undefined}
      />
    );
  }
  return <PersonForm familyId={id} person={person} />;
}
