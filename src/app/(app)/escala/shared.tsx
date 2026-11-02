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

// `missing` vem somado posto a posto quando é a situação do setor inteiro.
export function StaffStatus({
  needed,
  have,
  missing = Math.max(0, needed - have),
}: {
  needed: number;
  have: number;
  missing?: number;
}) {
  if (missing > 0) return <Badge tone="amber">Faltam {missing}</Badge>;
  if (have > needed) return <Badge tone="emerald">Completo (+{have - needed})</Badge>;
  return <Badge tone="emerald">Completo</Badge>;
}

export function StaffBar({ needed, have }: { needed: number; have: number }) {
  const pct = needed ? Math.min(100, Math.round((have / needed) * 100)) : 0;
  return (
    <div
      className="h-2 overflow-hidden rounded-full bg-stone-200"
      role="progressbar"
      aria-valuenow={have}
      aria-valuemax={needed}
      aria-label={`${have} de ${needed}`}
    >
      <div className={`h-full rounded-full ${have >= needed ? "bg-brand-600" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
