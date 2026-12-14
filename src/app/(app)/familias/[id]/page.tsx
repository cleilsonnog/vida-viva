import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, ButtonLink, Card, Loading } from "@/components/ui";
import {
  canAddFollowUp,
  canDecideBasketProgram,
  canEditPeople,
  canSeeBasketProgram,
  canSeeFullHistory,
  hasArea,
  isCoordinator,
  requireUser,
  type CurrentUser,
} from "@/lib/auth";
import {
  AREA_COLORS,
  AREA_LABELS,
  describeVariant,
  ENROLLMENT_LABELS,
  ENROLLMENT_TONES,
  FOLLOW_UP_LABELS,
  GENDER_LABELS,
  HOUSING_LABELS,
  INCOME_LABELS,
  RELATIONSHIP_LABELS,
  type Area,
} from "@/lib/constants";
import { listFamilyEnrollments } from "@/lib/data/baskets";
import { countFamilyRecords, getFamily } from "@/lib/data/families";
import { getPresenceMap, listFamilyAttendances } from "@/lib/data/attendance";
import { getActiveEvent } from "@/lib/data/events";
import { listFamilyServices } from "@/lib/data/services";
import { listFamilyDistributions } from "@/lib/data/stock";
import { ageFrom, eventLabel, formatCpf, formatDate, formatPhone, isUuid } from "@/lib/text";
import { EnrollmentActions } from "../../programa-cestas/enrollment-actions";
import { EnrollmentForm } from "../../programa-cestas/enrollment-form";
import { PresenceControl } from "@/components/presence-control";
import { FollowUpForm } from "./follow-up-form";
import { FamilyAdmin } from "./family-admin";
import { RemovePersonButton } from "./remove-person-button";

export const metadata: Metadata = { title: "Ficha da família" };

export default function FamilyPage(props: PageProps<"/familias/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <FamilyDetail {...props} />
    </Suspense>
  );
}

async function FamilyDetail({ params }: PageProps<"/familias/[id]">) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  if (!isUuid(id)) notFound();
  // Quem não vê o histórico completo fica só com o que é da própria área (ver canSeeFullHistory).
  const fullHistory = canSeeFullHistory(user);
  // Consultas pelo id da URL, junto com a ficha (antes iam uma depois da outra).
  const [family, event, present, attended, records] = await Promise.all([
    getFamily(id, user),
    getActiveEvent(),
    getActiveEvent().then((e) => (e ? getPresenceMap(e.id, [id]).then((m) => m.get(id)) : undefined)),
    fullHistory ? listFamilyAttendances(id) : [],
    user.isAdmin ? countFamilyRecords(id) : null,
  ]);
  if (!family) notFound();

  const responsible = family.people.find((p) => p.isResponsible);
  const ownAreas = fullHistory ? null : user.areas.map((a) => a.area);
  const canEditPerson = canEditPeople(user);
  const canEditFamily = hasArea(user, "CADASTRO");
  const canSocial = hasArea(user, "SOCIAL");
  // CPF inteiro (formatado) só para o Cadastro; os outros já recebem mascarado do getFamily.
  const seeCpf = hasArea(user, "CADASTRO");
  const canRemove = isCoordinator(user, "CADASTRO");
  // Dados apagados a pedido (LGPD): a ficha só mostra números e não aceita registros novos.
  const anonymized = !!family.anonymizedAt;
  const address = [
    [family.street, family.number].filter(Boolean).join(", "),
    family.neighborhood,
    family.city,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">Ficha nº {family.code}</p>
          <h1 className="text-2xl font-semibold">{responsible?.fullName ?? "Família sem responsável"}</h1>
          <div className="mt-1 flex gap-2">
            {anonymized ? (
              <Badge tone="red">Dados apagados a pedido da família em {formatDate(family.anonymizedAt!)}</Badge>
            ) : family.status === "RAPIDO" ? (
              <Badge tone="amber">Ficha incompleta — completar</Badge>
            ) : (
              <Badge tone="emerald">Ficha completa</Badge>
            )}
            {family.churchMemberAt && <Badge tone="sky">Membro da igreja</Badge>}
          </div>
        </div>
        <div className={`flex flex-wrap items-start justify-end gap-2 ${anonymized ? "hidden" : ""}`}>
          {event && <PresenceControl familyId={family.id} members={family.people.length} present={present} />}
          {canSocial && (
            <ButtonLink href={`/atendimentos/social/novo?familia=${family.id}`} variant="secondary">
              Atendimento social
            </ButtonLink>
          )}
          {family.canSeeSocial && (
            <ButtonLink href={`/familias/${family.id}/situacao-social`} variant="secondary">
              Situação social
            </ButtonLink>
          )}
          {canEditFamily && (
            <ButtonLink href={`/familias/${family.id}/editar`} variant="secondary">
              Editar ficha
            </ButtonLink>
          )}
        </div>
      </div>

      <Card>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <Info label="Telefone" value={formatPhone(family.phone)} />
          <Info label={fullHistory ? "Endereço" : "Bairro"} value={address} />
          {family.reference && <Info label="Referência" value={family.reference} />}
          {fullHistory && (
            <Info
              label="Presenças"
              value={
                attended.length
                  ? attended
                      .map((a) => `${eventLabel(a.name)}${a.peopleCount ? ` (${a.peopleCount})` : ""}`)
                      .join(" · ")
                  : "Nenhuma registrada"
              }
            />
          )}
          <Info
            label="Consentimento (LGPD)"
            value={family.consentAt ? `Registrado em ${formatDate(family.consentAt)}` : "Não registrado"}
          />
          {family.canSeeSocial && (
            <>
              <Info label="Renda familiar" value={family.incomeRange ? INCOME_LABELS[family.incomeRange] : ""} />
              <Info label="Moradia" value={family.housing ? HOUSING_LABELS[family.housing] : ""} />
              <Info label="Benefícios do governo" value={family.governmentBenefits ?? ""} />
              {family.socialNotes && (
                <div className="sm:col-span-2">
                  <dt className="font-medium text-stone-500">Observações sociais</dt>
                  <dd className="mt-1 whitespace-pre-line">{family.socialNotes}</dd>
                </div>
              )}
              <p className="text-stone-500 sm:col-span-2">
                {family.socialUpdatedAt
                  ? `Situação social atualizada em ${formatDate(family.socialUpdatedAt)}${family.socialUpdater ? ` por ${family.socialUpdater.name}` : ""}.`
                  : "Situação social ainda não revisada."}
              </p>
            </>
          )}
        </dl>
      </Card>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium">Pessoas da casa ({family.people.length})</h2>
          {!anonymized && (
            <ButtonLink href={`/familias/${family.id}/membros/novo`} variant="secondary">
              + Adicionar pessoa
            </ButtonLink>
          )}
        </div>
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {family.people.map((p) => {
            const age = ageFrom(p.birthDate);
            const sizes = [
              p.shirtSize && `Camisa ${p.shirtSize}`,
              p.pantsSize && `Calça ${p.pantsSize}`,
              p.shoeSize && `Calçado ${p.shoeSize}`,
            ].filter(Boolean);
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {p.fullName}{" "}
                    <span className="font-normal text-stone-500">
                      · {RELATIONSHIP_LABELS[p.relationship]}
                    </span>
                  </p>
                  <p className="text-sm text-stone-600">
                    {[
                      age !== null && `${age} ${age === 1 ? "ano" : "anos"}`,
                      p.gender && GENDER_LABELS[p.gender],
                      p.cpf && `CPF ${seeCpf ? formatCpf(p.cpf) : p.cpf}`,
                      // RG fora do Cadastro já chega mascarado do getFamily.
                      p.rg && `RG ${p.rg}`,
                      ...sizes,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Sem dados complementares"}
                  </p>
                  {/* Anotação da pessoa (ex.: filhos e "CONFERIR" da planilha de 2024). */}
                  {p.notes && <p className="mt-1 whitespace-pre-line text-sm text-stone-700">{p.notes}</p>}
                </div>
                <div className="flex items-center gap-4 text-sm">
                  {canEditPerson && !anonymized && (
                    <Link href={`/familias/${family.id}/membros/${p.id}`} className="text-brand-800 underline">
                      Editar
                    </Link>
                  )}
                  {canRemove && !p.isResponsible && !anonymized && (
                    <RemovePersonButton familyId={family.id} personId={p.id} name={p.fullName} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <FamilyDistributions familyId={family.id} user={user} areas={ownAreas} />

      {canSeeBasketProgram(user) && !anonymized && <BasketProgram familyId={family.id} user={user} />}

      <FamilyServices familyId={family.id} user={user} areas={ownAreas} />

      {family.canSeeSocial && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Acompanhamento</h2>
          {/* Visitas e ligações: o Acompanhamento registra; o Espaço Social só lê. */}
          {canAddFollowUp(user) && !anonymized && (
            <Card>
              <FollowUpForm familyId={family.id} />
            </Card>
          )}
          {family.followUps.length === 0 ? (
            <p className="text-sm text-stone-600">Nenhum acompanhamento registrado.</p>
          ) : (
            <ol className="space-y-3">
              {family.followUps.map((f) => (
                <li key={f.id} className="rounded-xl border border-stone-200 bg-white p-4">
                  <p className="text-sm text-stone-500">
                    {formatDate(f.date)} · {FOLLOW_UP_LABELS[f.type]} · {f.user.name}
                  </p>
                  <p className="mt-1 whitespace-pre-line">{f.notes}</p>
                  {f.nextStep && (
                    <p className="mt-2 text-sm">
                      <strong>Próximo passo:</strong> {f.nextStep}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {records && (
        <FamilyAdmin
          familyId={family.id}
          code={family.code}
          anonymized={anonymized}
          canDelete={records.distributions === 0 && records.services === 0}
        />
      )}
    </div>
  );
}

// Entregas de roupas, kids e cestas (ajuda a não repetir). Quem não vê o histórico completo vê só as
// da própria área (`areas`); o motivo de uma liberação acima do limite, só quem é da área.
async function FamilyDistributions({ familyId, user, areas }: { familyId: string; user: CurrentUser; areas: Area[] | null }) {
  // Sem nenhuma área de estoque, a seção nem aparece.
  if (areas && !areas.some((a) => a === "ROUPAS" || a === "KIDS" || a === "CESTAS")) return null;
  const list = await listFamilyDistributions(familyId, areas);
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">
        {areas ? "Entregas da sua área" : "Entregas"}
        {list.length > 0 && ` (${list.length === 50 ? "últimas 50" : list.length})`}
      </h2>
      {list.length === 0 ? (
        <p className="text-sm text-stone-600">A família ainda não recebeu nenhuma entrega.</p>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {list.map((d) => (
            <li key={d.id} className="space-y-1 px-4 py-3">
              <p className="text-sm">
                <span className="font-medium" style={{ color: AREA_COLORS[d.area] }}>
                  {AREA_LABELS[d.area]}
                </span>
                {" · "}
                {d.referenceMonth
                  ? `Cesta de ${formatDate(d.referenceMonth).slice(3)}`
                  : (d.personName ?? "Família toda")}
                {d.eventName && <span className="text-stone-500"> · {d.eventName}</span>}
                {d.overrideReason && (
                  <>
                    {" "}
                    <Badge tone="amber">Liberado pelo coordenador</Badge>
                  </>
                )}
              </p>
              <p className="text-sm text-stone-800">
                {d.lines.map((l) => `${l.quantity}× ${l.categoryName} (${describeVariant(l)})`).join(", ")}
              </p>
              {d.notes && <p className="text-sm text-stone-600">{d.notes}</p>}
              {d.overrideReason && hasArea(user, d.area) && (
                <p className="text-sm text-amber-900">Motivo da liberação: {d.overrideReason}</p>
              )}
              <p className="text-xs text-stone-500">
                {d.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {d.userName}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Programa de cestas: só Acompanhamento, CESTAS e Espaço Social veem (o motivo da indicação é dado social).
async function BasketProgram({ familyId, user }: { familyId: string; user: CurrentUser }) {
  const list = await listFamilyEnrollments(familyId);
  const open = list.find((e) => e.status !== "ENCERRADA");
  const canDecide = canDecideBasketProgram(user);
  return (
    <section id="cestas" className="scroll-mt-4 space-y-3">
      <h2 className="text-lg font-medium">Programa de cestas</h2>
      {!open && (
        <Card className="space-y-3">
          <p className="text-sm text-stone-600">
            {list.length === 0 ? "A família não está no programa." : "A última inscrição foi encerrada."} Para
            receber cesta, ela precisa ser indicada e aprovada por um coordenador.
          </p>
          <EnrollmentForm familyId={familyId} />
        </Card>
      )}
      {list.length > 0 && (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {list.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="space-y-0.5">
                <p>
                  <Badge tone={ENROLLMENT_TONES[e.status]}>{ENROLLMENT_LABELS[e.status]}</Badge>
                </p>
                <p className="text-sm text-stone-600">
                  {[
                    `Indicada em ${formatDate(e.createdAt)}`,
                    e.startDate && `aprovada em ${formatDate(e.startDate)}${e.approvedBy ? ` por ${e.approvedBy}` : ""}`,
                    e.endDate && `encerrada em ${formatDate(e.endDate)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {e.reason && <p className="text-sm text-stone-800">{e.reason}</p>}
              </div>
              {canDecide && <EnrollmentActions id={e.id} status={e.status} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Atendimentos (Saúde, Jurídico, Beleza, Social). Quem não vê o histórico completo vê só os da própria
// área (`areas`); a observação, só quem é da área.
async function FamilyServices({ familyId, user, areas }: { familyId: string; user: CurrentUser; areas: Area[] | null }) {
  const list = await listFamilyServices(familyId, areas);
  if (list.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">{areas ? "Atendimentos da sua área" : "Atendimentos"}</h2>
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {list.map((s) => (
          <li key={s.id} className="space-y-1 px-4 py-3">
            <p className="text-sm">
              <span className="font-medium" style={{ color: AREA_COLORS[s.area] }}>
                {AREA_LABELS[s.area]}
              </span>{" "}
              · {s.typeName}
              {s.personName && ` · ${s.personName}`}
            </p>
            <p className="text-xs text-stone-500">
              {s.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
            </p>
            {s.notes &&
              (hasArea(user, s.area) ? (
                <p className="whitespace-pre-line text-sm text-stone-800">{s.notes}</p>
              ) : (
                <p className="text-xs italic text-stone-500">Observação restrita à área.</p>
              ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-medium text-stone-500">{label}</dt>
      <dd className="mt-1">{value || "—"}</dd>
    </div>
  );
}
