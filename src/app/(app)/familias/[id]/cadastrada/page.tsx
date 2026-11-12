import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PresenceControl } from "@/components/presence-control";
import { ButtonLink, Loading } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getPresenceMap } from "@/lib/data/attendance";
import { getActiveEvent } from "@/lib/data/events";
import { getFamily } from "@/lib/data/families";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Família cadastrada" };

// Logo após o cadastro: o número da ficha em destaque para anotar no cartão.
export default function FamilyCreatedPage(props: PageProps<"/familias/[id]/cadastrada">) {
  return (
    <Suspense fallback={<Loading />}>
      <FamilyCreated {...props} />
    </Suspense>
  );
}

async function FamilyCreated({ params }: PageProps<"/familias/[id]/cadastrada">) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  if (!isUuid(id)) notFound();
  const family = await getFamily(id, user);
  if (!family) notFound();

  const responsible = family.people.find((p) => p.isResponsible);
  // O cadastro já marcou a presença; aqui só falta dizer quantas pessoas vieram.
  const event = await getActiveEvent();
  const present = event ? (await getPresenceMap(event.id, [family.id])).get(family.id) : undefined;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-6 py-6 text-center">
      <div className="flex flex-col items-center gap-2">
        <CircleCheck className="size-14 text-brand-700" aria-hidden />
        <h1 className="text-2xl font-semibold">Família cadastrada</h1>
      </div>

      <div
        role="status"
        className="w-full rounded-2xl border-4 border-brand-600 bg-brand-50 px-4 py-6"
      >
        <p className="text-lg font-medium text-stone-700">Anote no cartão:</p>
        <p className="mt-2 font-bold leading-none text-brand-950">
          <span className="block text-2xl tracking-wide">FICHA Nº</span>
          <span className="block text-8xl tabular-nums">{family.code}</span>
        </p>
        <p className="mt-4 text-lg text-stone-700">
          {responsible?.fullName ?? "Família sem responsável"}
        </p>
      </div>

      {event && present && family.people.length > 1 && (
        <div className="flex w-full flex-col items-center gap-2 rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-stone-700">Quantas pessoas da família vieram hoje?</p>
          <PresenceControl familyId={family.id} members={family.people.length} present={present} size="lg" askCountNow />
        </div>
      )}

      <div className="flex w-full flex-col gap-3">
        <ButtonLink href={`/familias/${family.id}`} className="min-h-14 w-full text-lg">
          Anotei, continuar →
        </ButtonLink>
        <ButtonLink href="/familias/nova" variant="secondary" className="w-full">
          Cadastrar outra família
        </ButtonLink>
      </div>
    </div>
  );
}
