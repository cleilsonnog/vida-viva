import { Badge, Button } from "@/components/ui";
import { listEvents } from "@/lib/data/events";
import { formatDate } from "@/lib/text";

// Evento da escala: o pedido na URL, senão o ativo, senão o mais recente.
export async function resolveEvent(requested: unknown) {
  const events = await listEvents();
  const event =
    events.find((e) => e.id === requested) ?? events.find((e) => e.active) ?? events[0] ?? null;
  return { events, event };
}

// Troca de evento sem JavaScript: um GET com ?evento=.
export function EventPicker({
  events,
  current,
}: {
  events: { id: string; name: string; date: string; active: boolean }[];
  current: string;
}) {
  if (events.length < 2) return null;
  return (
    <form className="flex gap-2">
      <select
        name="evento"
        defaultValue={current}
        aria-label="Evento"
        className="block min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base sm:w-auto"
      >
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name} · {formatDate(e.date)}
            {e.active ? " (ativo)" : ""}
          </option>
        ))}
      </select>
      <Button type="submit" variant="secondary">
        Ver
      </Button>
    </form>
  );
}

export function StaffStatus({ missing }: { missing: number }) {
  return missing > 0 ? <Badge tone="amber">Faltam {missing}</Badge> : <Badge tone="emerald">Completo</Badge>;
}

type Segment = { start: string; end: string; count: number };

// Cobertura ao longo do dia: cada faixa com quantas pessoas estão no posto.
// Verde = completo; laranja = falta gente naquele horário.
// `compact`: só a barra, sem a lista de horários (quadro geral).
export function CoverageBar({
  segments,
  needed,
  lowest,
  compact = false,
}: {
  segments: Segment[];
  needed: number;
  lowest: number;
  compact?: boolean;
}) {
  if (segments.length === 0) {
    const pct = Math.min(100, Math.round((lowest / needed) * 100));
    return (
      <div className="h-2 overflow-hidden rounded-full bg-stone-200" aria-label={`${lowest} de ${needed}`}>
        <div className={`h-full rounded-full ${lowest >= needed ? "bg-brand-600" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
      </div>
    );
  }
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const total = minutes(segments.at(-1)!.end) - minutes(segments[0].start);
  return (
    <div className="space-y-1">
      <div className="flex h-2 gap-px overflow-hidden rounded-full">
        {segments.map((s) => (
          <div
            key={s.start}
            title={`${s.start}–${s.end}: ${s.count} de ${needed}`}
            className={s.count >= needed ? "bg-brand-600" : s.count === 0 ? "bg-red-400" : "bg-amber-500"}
            style={{ width: `${((minutes(s.end) - minutes(s.start)) / total) * 100}%` }}
          />
        ))}
      </div>
      {!compact && (
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-stone-600">
        {segments.map((s) => (
          <li key={s.start} className={s.count < needed ? "font-medium text-amber-800" : ""}>
            {s.start}–{s.end}: {s.count}/{needed}
          </li>
        ))}
      </ul>
      )}
    </div>
  );
}
