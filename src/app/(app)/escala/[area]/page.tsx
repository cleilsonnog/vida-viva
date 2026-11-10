import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { isCoordinator, requireArea } from "@/lib/auth";
import { AREA_LABELS, AREAS, parseArea, type Area } from "@/lib/constants";
import {
  coverage,
  eventWindow,
  findEventToCopy,
  listAssignableUsers,
  listSchedule,
  overlaps,
  summarize,
} from "@/lib/data/schedule";
import { formatDate, formatPhone, formatTimeRange } from "@/lib/text";
import { copySlots, createSlot } from "../actions";
import { AssignForm, CreateSlotForm, DeleteSlotButton, NeededForm, RemoveAssignmentButton } from "../schedule-forms";
import { CoverageBar, EventPicker, resolveEvent, StaffStatus } from "../shared";

export const metadata: Metadata = { title: "Escala do setor" };

export default function AreaSchedulePage(props: PageProps<"/escala/[area]">) {
  return (
    <Suspense fallback={<Loading />}>
      <AreaSchedule {...props} />
    </Suspense>
  );
}

type Shift = { assignmentId: string; slotName: string; area: Area; startTime: string | null; endTime: string | null };

async function AreaSchedule({ params, searchParams }: PageProps<"/escala/[area]">) {
  const [{ area: slug }, query] = await Promise.all([params, searchParams]);
  const area = parseArea(slug);
  if (!area) notFound();
  const user = await requireArea(area);
  const canEdit = isCoordinator(user, area);
  const { events, event } = await resolveEvent(query.evento);

  const header = (
    <PageHeader
      title={`Escala · ${AREA_LABELS[area]}`}
      description={
        event
          ? `${event.name} · ${formatDate(event.date)}${event.startTime ? ` · ${formatTimeRange(event.startTime, event.endTime)}` : ""}`
          : undefined
      }
      actions={
        <ButtonLink href={event ? `/escala?evento=${event.id}` : "/escala"} variant="secondary">
          Todos os setores
        </ButtonLink>
      }
    />
  );
  if (!event) {
    return (
      <>
        {header}
        <Card>
          <p className="text-stone-600">Nenhum evento cadastrado ainda.</p>
        </Card>
      </>
    );
  }

  // Carrega todas as áreas para avisar quem já está escalado em outro posto no mesmo horário.
  const [all, users, copyFrom] = await Promise.all([
    listSchedule(event.id, [...AREAS]),
    canEdit ? listAssignableUsers() : [],
    canEdit ? findEventToCopy(event.id, area) : null,
  ]);
  const window = eventWindow(event);
  const slots = all.filter((s) => s.area === area);
  const sum = summarize(slots, window);

  // Todos os turnos de cada voluntário com login no evento.
  const shiftsOf = new Map<string, Shift[]>();
  for (const s of all) {
    for (const p of s.people) {
      if (!p.userId) continue;
      const list = shiftsOf.get(p.userId) ?? [];
      list.push({ assignmentId: p.id, slotName: s.name, area: s.area, startTime: p.startTime, endTime: p.endTime });
      shiftsOf.set(p.userId, list);
    }
  }
  const label = (o: Shift) =>
    `${o.slotName}${o.area === area ? "" : ` · ${AREA_LABELS[o.area]}`} (${formatTimeRange(o.startTime, o.endTime)})`;

  return (
    <div className="space-y-6">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-stone-700">
          {slots.length > 0 ? (
            <>
              {sum.people} {sum.people === 1 ? "pessoa escalada" : "pessoas escaladas"} <StaffStatus missing={sum.missing} />
            </>
          ) : (
            "Nenhum posto definido para este evento."
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <EventPicker events={events} current={event.id} />
          {slots.length > 0 && (
            <ButtonLink href={`/imprimir/escala?evento=${event.id}&area=${slug}`} variant="secondary">
              Imprimir escala
            </ButtonLink>
          )}
        </div>
      </div>
      {!window && slots.length > 0 && (
        <p className="text-sm text-stone-500">
          Dica: com o horário da ação no cadastro do evento, a escala mostra também os horários sem ninguém no começo e
          no fim do dia.
        </p>
      )}

      {canEdit && slots.length === 0 && copyFrom && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-700">
            Começar com os postos e quantidades de <strong>{copyFrom.name}</strong> ({formatDate(copyFrom.date)})? As
            pessoas não são copiadas.
          </p>
          <form action={copySlots.bind(null, event.id, area, copyFrom.id)}>
            <Button type="submit">Copiar postos</Button>
          </form>
        </Card>
      )}

      {slots.map((s) => {
        const cov = coverage(s.people, s.needed, window);
        return (
          <Card key={s.id} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-medium">{s.name}</h2>
                <p className="flex items-center gap-2 text-sm text-stone-600">
                  {s.needed} ao mesmo tempo · {s.people.length} escalados <StaffStatus missing={cov.missing} />
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-3">
                  <NeededForm key={s.needed} slotId={s.id} needed={s.needed} />
                  <DeleteSlotButton slotId={s.id} name={s.name} people={s.people.length} />
                </div>
              )}
            </div>
            <CoverageBar segments={cov.segments} needed={s.needed} lowest={cov.lowest} />

            {s.people.length === 0 ? (
              <p className="text-sm text-stone-500">Ninguém escalado ainda.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {s.people.map((p) => {
                  const others = p.userId ? (shiftsOf.get(p.userId) ?? []).filter((o) => o.assignmentId !== p.id) : [];
                  const conflicts = others.filter((o) => overlaps(o, p)).map(label);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="space-y-0.5">
                        <p className="font-medium">
                          {p.name} {!p.userId && <Badge>sem login</Badge>}
                        </p>
                        <p className="flex flex-wrap items-center gap-2 text-sm text-stone-600">
                          <span className="rounded-md bg-brand-50 px-2 py-0.5 font-semibold tabular-nums text-brand-800 ring-1 ring-brand-200">
                            {formatTimeRange(p.startTime, p.endTime)}
                          </span>
                          {/* Telefone é dado pessoal: só o coordenador (como na impressão). */}
                          {canEdit && p.phone && <span>{formatPhone(p.phone)}</span>}
                        </p>
                        {conflicts.length > 0 && (
                          <p className="text-sm text-amber-800">Mesmo horário em: {conflicts.join(", ")}</p>
                        )}
                      </div>
                      {canEdit && <RemoveAssignmentButton id={p.id} name={p.name} />}
                    </li>
                  );
                })}
              </ul>
            )}

            {canEdit && (
              <AssignForm
                slotId={s.id}
                users={users.map((u) => {
                  const shifts = shiftsOf.get(u.id) ?? [];
                  return {
                    id: u.id,
                    name: u.name,
                    inArea: u.areas.includes(area),
                    note: shifts.length ? `já em ${shifts.map(label).join(", ")}` : null,
                  };
                })}
              />
            )}
          </Card>
        );
      })}

      {canEdit && (
        <Card>
          <CreateSlotForm action={createSlot.bind(null, event.id, area)} />
        </Card>
      )}
    </div>
  );
}
