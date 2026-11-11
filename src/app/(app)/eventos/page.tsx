import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { countPresentByEvent } from "@/lib/data/attendance";
import { listEvents } from "@/lib/data/events";
import { formatDate } from "@/lib/text";
import { activateEvent, deactivateEvent } from "./actions";
import { EventForm, EventHoursForm } from "./event-form";

export const metadata: Metadata = { title: "Eventos" };

export default function EventsPage() {
  return (
    <>
      <PageHeader
        title="Eventos"
        description="Cada edição da ação. O evento ativo recebe os cadastros e entregas do dia."
      />
      <Suspense fallback={<Loading />}>
        <EventList />
      </Suspense>
    </>
  );
}

async function EventList() {
  await requireAdmin();
  const [list, present] = await Promise.all([listEvents(), countPresentByEvent()]);

  return (
    <div className="space-y-6">
      <Card>
        <EventForm />
      </Card>
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {list.length === 0 && <li className="px-4 py-3 text-stone-600">Nenhum evento ainda.</li>}
        {list.map((ev) => (
          <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-medium">
                {ev.name} {ev.active && <Badge tone="emerald">Ativo</Badge>}
              </p>
              <p className="text-sm text-stone-600">
                {formatDate(ev.date)} · {present.get(ev.id) ?? 0} {present.get(ev.id) === 1 ? "família presente" : "famílias presentes"}
              </p>
            </div>
            <EventHoursForm eventId={ev.id} date={ev.date} start={ev.startTime?.slice(0, 5) ?? ""} end={ev.endTime?.slice(0, 5) ?? ""} />
            {(present.get(ev.id) ?? 0) > 0 && (
              <ButtonLink href={`/familias?evento=${ev.id}`} variant="secondary">
                Ver famílias
              </ButtonLink>
            )}
            <form action={ev.active ? deactivateEvent.bind(null, ev.id) : activateEvent.bind(null, ev.id)}>
              <Button type="submit" variant="secondary">
                {ev.active ? "Desativar" : "Ativar"}
              </Button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
