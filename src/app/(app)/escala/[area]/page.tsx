import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { isCoordinator, requireArea } from "@/lib/auth";
import { AREA_LABELS, AREAS, parseArea } from "@/lib/constants";
import {
  findEventToCopy,
  listAssignableUsers,
  listSchedule,
  overlaps,
  summarize,
  type ScheduleSlot,
} from "@/lib/data/schedule";
import { formatDate, formatPhone, formatTimeRange } from "@/lib/text";
import { copySlots, createSlot } from "../actions";
import { AssignForm, CreateSlotForm, DeleteSlotButton, NeededForm, RemoveAssignmentButton } from "../schedule-forms";
import { EventPicker, resolveEvent, StaffBar, StaffStatus } from "../shared";

export const metadata: Metadata = { title: "Escala do setor" };

export default function AreaSchedulePage(props: PageProps<"/escala/[area]">) {
  return (
    <Suspense fallback={<Loading />}>
      <AreaSchedule {...props} />
    </Suspense>
  );
}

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
      description={event ? `${event.name} · ${formatDate(event.date)}` : undefined}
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

  // Carrega todas as áreas para avisar quem já está escalado em outro posto no mesmo dia.
  const [all, users, copyFrom] = await Promise.all([
    listSchedule(event.id, [...AREAS]),
    canEdit ? listAssignableUsers() : [],
    canEdit ? findEventToCopy(event.id, area) : null,
  ]);
  const slots = all.filter((s) => s.area === area);
  const sum = summarize(slots);
  // Onde cada voluntário com login já está; no mesmo horário é conflito, em outro é só informação.
  const postsOf = new Map<string, ScheduleSlot[]>();
  for (const s of all) {
    for (const p of s.people) {
      if (p.userId) postsOf.set(p.userId, [...(postsOf.get(p.userId) ?? []), s]);
    }
  }
  const label = (o: ScheduleSlot) =>
    `${o.name}${o.startTime ? ` ${formatTimeRange(o.startTime, o.endTime)}` : ""}${o.area === area ? "" : ` · ${AREA_LABELS[o.area]}`}`;
  const otherPosts = (userId: string, slot: ScheduleSlot) => {
    const others = (postsOf.get(userId) ?? []).filter((o) => o.id !== slot.id);
    return {
      conflicts: others.filter((o) => overlaps(o, slot)).map(label),
      free: others.filter((o) => !overlaps(o, slot)).map(label),
    };
  };

  return (
    <div className="space-y-6">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-stone-700">
          {slots.length > 0 ? (
            <>
              {sum.have} de {sum.needed} escalados <StaffStatus {...sum} />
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

      {canEdit && slots.length === 0 && copyFrom && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-700">
            Começar com os postos, horários e quantidades de <strong>{copyFrom.name}</strong> ({formatDate(copyFrom.date)})? As
            pessoas não são copiadas.
          </p>
          <form action={copySlots.bind(null, event.id, area, copyFrom.id)}>
            <Button type="submit">Copiar postos</Button>
          </form>
        </Card>
      )}

      {slots.map((s) => {
        const taken = new Set(s.people.map((p) => p.userId).filter(Boolean));
        return (
          <Card key={s.id} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-medium">
                  {s.name} <span className="font-normal text-stone-600">· {formatTimeRange(s.startTime, s.endTime)}</span>
                </h2>
                <p className="flex items-center gap-2 text-sm text-stone-600">
                  {s.people.length} de {s.needed} <StaffStatus needed={s.needed} have={s.people.length} />
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-3">
                  <NeededForm key={s.needed} slotId={s.id} needed={s.needed} />
                  <DeleteSlotButton slotId={s.id} name={label(s)} people={s.people.length} />
                </div>
              )}
            </div>
            <StaffBar needed={s.needed} have={s.people.length} />

            {s.people.length === 0 ? (
              <p className="text-sm text-stone-500">Ninguém escalado ainda.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {s.people.map((p) => {
                  const { conflicts, free } = p.userId ? otherPosts(p.userId, s) : { conflicts: [], free: [] };
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <p className="font-medium">
                          {p.name} {!p.userId && <Badge>sem login</Badge>}
                          {conflicts.length > 0 && (
                            <>
                              {" "}
                              <Badge tone="amber">Mesmo horário em outro posto</Badge>
                            </>
                          )}
                        </p>
                        {(p.phone || conflicts.length > 0 || free.length > 0) && (
                          <p className="text-sm text-stone-600">
                            {[
                              p.phone && formatPhone(p.phone),
                              conflicts.length > 0 && `ao mesmo tempo em: ${conflicts.join(", ")}`,
                              free.length > 0 && `também em: ${free.join(", ")}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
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
                users={users
                  .filter((u) => !taken.has(u.id))
                  .map((u) => {
                    const { conflicts, free } = otherPosts(u.id, s);
                    return {
                      id: u.id,
                      name: u.name,
                      inArea: u.areas.includes(area),
                      note: conflicts.length
                        ? `mesmo horário em ${conflicts.join(", ")}`
                        : free.length
                          ? `também em ${free.join(", ")}`
                          : null,
                    };
                  })}
              />
            )}
          </Card>
        );
      })}

      {canEdit && (
        <Card>
          <CreateSlotForm action={createSlot.bind(null, event.id, area)} names={[...new Set(slots.map((s) => s.name))]} />
        </Card>
      )}
    </div>
  );
}
