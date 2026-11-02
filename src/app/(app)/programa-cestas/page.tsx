import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FamilySearch } from "@/components/family-search";
import { Badge, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { canDecideBasketProgram, hasArea, requireBasketProgram } from "@/lib/auth";
import { ENROLLMENT_LABELS, ENROLLMENT_STATUSES, type EnrollmentStatus } from "@/lib/constants";
import { countEnrollmentsByStatus, listEnrollments } from "@/lib/data/baskets";
import { formatDate } from "@/lib/text";
import { searchSchema } from "@/lib/validations";
import { EnrollmentActions } from "./enrollment-actions";

export const metadata: Metadata = { title: "Programa de cestas" };

export default function BasketProgramPage(props: PageProps<"/programa-cestas">) {
  return (
    <>
      <PageHeader
        title="Programa de cestas"
        description="Famílias indicadas, em avaliação e atendidas todo mês. Só quem tem inscrição ativa recebe cesta."
      />
      <Suspense fallback={<Loading />}>
        <BasketProgram {...props} />
      </Suspense>
    </>
  );
}

async function BasketProgram({ searchParams }: PageProps<"/programa-cestas">) {
  const [query, user] = await Promise.all([searchParams, requireBasketProgram()]);
  const status: EnrollmentStatus = ENROLLMENT_STATUSES.includes(query.status as EnrollmentStatus)
    ? (query.status as EnrollmentStatus)
    : "EM_AVALIACAO";
  const { q } = searchSchema.parse(query);
  const [list, counts] = await Promise.all([listEnrollments(status), countEnrollmentsByStatus()]);
  const canDecide = canDecideBasketProgram(user);
  const canDeliver = hasArea(user, "CESTAS");

  return (
    <div className="space-y-6">
      <Card className="space-y-3">
        <h2 className="font-medium">Indicar uma família</h2>
        <p className="text-sm text-stone-600">
          Busque a família e use a seção “Programa de cestas” da ficha para indicar.
        </p>
        <FamilySearch q={q} href={(id) => `/familias/${id}#cestas`} />
      </Card>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Status da inscrição">
        {ENROLLMENT_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/programa-cestas?status=${s}`}
            aria-current={s === status ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm ${
              s === status ? "bg-stone-800 text-white" : "bg-white text-stone-700 ring-1 ring-stone-300"
            }`}
          >
            {ENROLLMENT_LABELS[s]} ({counts[s] ?? 0})
          </Link>
        ))}
      </nav>

      <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {list.length === 0 && (
          <li className="px-4 py-3 text-stone-600">Nenhuma inscrição “{ENROLLMENT_LABELS[status].toLowerCase()}”.</li>
        )}
        {list.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0 space-y-0.5">
              <p className="font-medium">
                <Link href={`/familias/${e.familyId}#cestas`} className="hover:underline">
                  {e.responsibleName ?? "Sem responsável"}
                </Link>{" "}
                {e.status === "ATIVA" &&
                  (e.basketThisMonth ? (
                    <Badge tone="emerald">Cesta do mês entregue</Badge>
                  ) : (
                    <Badge tone="amber">Falta a cesta do mês</Badge>
                  ))}
              </p>
              <p className="text-sm text-stone-600">
                {[
                  `Ficha nº ${e.code}`,
                  `${e.members} ${e.members === 1 ? "pessoa" : "pessoas"}`,
                  e.neighborhood,
                  e.status === "EM_AVALIACAO"
                    ? `indicada em ${formatDate(e.createdAt)}`
                    : e.startDate && `desde ${formatDate(e.startDate)}`,
                  e.endDate && `até ${formatDate(e.endDate)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {e.reason && <p className="text-sm text-stone-800">{e.reason}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canDeliver && e.status === "ATIVA" && !e.basketThisMonth && (
                <ButtonLink href={`/estoque/cestas/entrega?familia=${e.familyId}`} variant="secondary">
                  Entregar cesta
                </ButtonLink>
              )}
              {canDecide && <EnrollmentActions id={e.id} status={e.status} />}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
