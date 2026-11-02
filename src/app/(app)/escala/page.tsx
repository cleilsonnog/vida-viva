import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { hasArea, isCoordinator, requireUser } from "@/lib/auth";
import { AREA_COLORS, AREA_LABELS, AREAS, areaSlug } from "@/lib/constants";
import { listSchedule, summarize } from "@/lib/data/schedule";
import { formatTimeRange } from "@/lib/text";
import { EventPicker, resolveEvent, StaffBar, StaffStatus } from "./shared";

export const metadata: Metadata = { title: "Escala de voluntários" };

export default function SchedulePage(props: PageProps<"/escala">) {
  return (
    <>
      <PageHeader
        title="Escala de voluntários"
        description="Quantos voluntários cada setor precisa no dia e quantos já estão escalados."
      />
      <Suspense fallback={<Loading />}>
        <Schedule {...props} />
      </Suspense>
    </>
  );
}

async function Schedule({ searchParams }: PageProps<"/escala">) {
  const [query, user] = await Promise.all([searchParams, requireUser()]);
  const { events, event } = await resolveEvent(query.evento);
  if (!event) {
    return (
      <Card>
        <p className="text-stone-600">
          Nenhum evento cadastrado. A escala é montada por evento: {user.isAdmin ? (
            <Link href="/eventos" className="text-brand-800 underline">cadastre o primeiro</Link>
          ) : "peça ao admin para cadastrar o primeiro"}.
        </p>
      </Card>
    );
  }

  const areas = AREAS.filter((a) => hasArea(user, a));
  const slots = await listSchedule(event.id, areas);
  const total = summarize(slots);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-stone-700">
          <span className="font-medium">{event.name}</span>
          {slots.length > 0 && (
            <>
              {" · "}
              {total.have} de {total.needed} escalados
              {total.missing > 0 && <span className="text-amber-800"> · faltam {total.missing}</span>}
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <EventPicker events={events} current={event.id} />
          {slots.length > 0 && (
            <ButtonLink href={`/imprimir/escala?evento=${event.id}`} variant="secondary">
              Imprimir escala
            </ButtonLink>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {areas.map((area) => {
          const mine = slots.filter((s) => s.area === area);
          const sum = summarize(mine);
          const href = `/escala/${areaSlug(area)}?evento=${event.id}`;
          return (
            <Card key={area} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-medium" style={{ color: AREA_COLORS[area] }}>
                    {AREA_LABELS[area]}
                  </h2>
                  <p className="text-sm text-stone-600">
                    {mine.length === 0 ? "Sem postos definidos" : `${sum.have} de ${sum.needed} escalados`}
                  </p>
                </div>
                {mine.length > 0 && <StaffStatus {...sum} />}
              </div>
              {mine.length > 0 && (
                <ul className="space-y-2">
                  {mine.map((s) => (
                    <li key={s.id} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span>
                          {s.name}
                          {s.startTime && <span className="text-stone-500"> · {formatTimeRange(s.startTime, s.endTime)}</span>}
                        </span>
                        <span className={s.people.length < s.needed ? "text-amber-800" : "text-stone-600"}>
                          {s.people.length} / {s.needed}
                        </span>
                      </div>
                      <StaffBar needed={s.needed} have={s.people.length} />
                    </li>
                  ))}
                </ul>
              )}
              <ButtonLink href={href} variant="secondary" className="w-full">
                {isCoordinator(user, area) ? (mine.length ? "Montar escala" : "Definir postos") : "Ver escala"}
              </ButtonLink>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
