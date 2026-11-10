"use client";

import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { checkIn, undoCheckIn, type CheckInResult } from "@/app/(app)/familias/actions";

// Check-in da família no evento ativo. `present` indefinido = ainda não marcada.
// Família de uma pessoa só: um toque. Nas outras, dá para dizer quantas vieram (opcional).
export function PresenceControl({
  familyId,
  members,
  present: initial,
  size = "sm",
  askCountNow = false,
}: {
  familyId: string;
  members: number;
  present?: { peopleCount: number | null };
  size?: "sm" | "lg";
  askCountNow?: boolean; // já abre o campo "quantas vieram" (logo após o cadastro)
}) {
  const [present, setPresent] = useState(initial);
  const [editing, setEditing] = useState(askCountNow && members > 1 && initial?.peopleCount === null);
  const [count, setCount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const big = size === "lg";

  function run(action: () => Promise<CheckInResult>, after: (r: Extract<CheckInResult, { ok: true }>) => void) {
    setError(null);
    start(async () => {
      try {
        const r = await action();
        if (r.ok) after(r);
        else setError(r.message);
      } catch {
        setError("Sem conexão. Tente de novo.");
      }
    });
  }

  function save() {
    const n = count.trim() === "" ? null : Number(count);
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > 99)) return setError("Use um número de 1 a 99.");
    run(
      () => checkIn(familyId, n),
      (r) => {
        setPresent({ peopleCount: r.peopleCount });
        setEditing(false);
        setCount("");
      },
    );
  }

  const button = `inline-flex items-center justify-center rounded-lg font-medium disabled:opacity-60 ${big ? "min-h-12 px-5 text-base" : "min-h-11 px-3 text-sm"}`;
  const askCount = members > 1 && (!present || editing);

  return (
    <div className="flex flex-col items-end gap-1">
      {present && !editing ? (
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          <span className={`inline-flex items-center gap-1 rounded-full bg-brand-100 px-3 py-1 font-medium text-brand-800 ${big ? "text-base" : "text-sm"}`}>
            <Check className="size-4" aria-hidden /> Presente
            {present.peopleCount !== null && ` · ${present.peopleCount} ${present.peopleCount === 1 ? "pessoa" : "pessoas"}`}
          </span>
          {members > 1 && (
            <button type="button" onClick={() => setEditing(true)} className="min-h-11 text-sm text-brand-800 underline">
              {present.peopleCount === null ? "Quantas vieram?" : "Alterar"}
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => undoCheckIn(familyId), () => setPresent(undefined))}
            className="min-h-11 text-sm text-stone-500 underline"
          >
            Desfazer
          </button>
        </div>
      ) : (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {askCount && (
            <label className="flex items-center gap-1 text-sm text-stone-600">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                placeholder="nº"
                aria-label="Quantas pessoas vieram"
                className={`rounded-lg border border-stone-300 bg-white px-2 text-right text-base ${big ? "h-12 w-20" : "h-11 w-16"}`}
              />
              vieram
            </label>
          )}
          <button type="submit" disabled={pending} className={`${button} bg-brand-700 text-white hover:bg-brand-800`}>
            {pending ? "Salvando…" : present ? "Salvar" : "Marcar presença"}
          </button>
          {editing && (
            <button type="button" onClick={() => setEditing(false)} className="min-h-11 text-sm text-stone-500 underline">
              Cancelar
            </button>
          )}
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
