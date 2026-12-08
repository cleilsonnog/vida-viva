"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useMemo, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Card, FormMessage, Input } from "@/components/ui";
import { normalizeName } from "@/lib/text";
import type { FormState } from "@/lib/validations";

export type BoothLineItem = {
  itemId: string;
  category: string;
  label: string;
  max: number;
};

// Uma quantidade por variante, agrupada por categoria. Em branco = não mexe naquele item.
export function BoothLinesForm({
  action: linesAction,
  items,
  maxLabel,
  submitLabel,
  fillAllLabel,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  items: BoothLineItem[];
  maxLabel: string; // "em estoque" / "na barraca"
  submitLabel: string;
  fillAllLabel?: string; // devolução: "Voltou tudo"
}) {
  const [state, action, pending] = useSafeActionState(linesAction, undefined);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("");
  const e = state?.errors ?? {};

  const total = Object.values(qty).reduce(
    (s, v) => s + (Number(v) > 0 ? Math.floor(Number(v)) : 0),
    0,
  );
  const needle = normalizeName(filter);
  const groups = useMemo(
    () =>
      Map.groupBy(
        items.map((it, index) => ({ ...it, index })),
        (it) => it.category,
      ),
    [items],
  );

  return (
    <ActionForm action={action} className="space-y-4">
      {items.length > 8 && (
        <Input
          type="search"
          placeholder="Filtrar (ex.: carrinho, boneca)"
          value={filter}
          onChange={(ev) => setFilter(ev.target.value)}
          aria-label="Filtrar itens"
        />
      )}
      {fillAllLabel && (
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            setQty(
              Object.fromEntries(
                items.map((it) => [it.itemId, String(it.max)]),
              ),
            )
          }
        >
          {fillAllLabel}
        </Button>
      )}

      {[...groups].map(([category, rows]) => {
        const visible = rows.filter(
          (r) =>
            !needle ||
            normalizeName(`${r.category} ${r.label}`).includes(needle),
        );
        return (
          // Linhas filtradas ficam só escondidas: o que já foi digitado continua indo no envio.
          <Card
            key={category}
            className="space-y-2"
            hidden={visible.length === 0}
          >
            <h2 className="font-medium">{category}</h2>
            <ul className="divide-y divide-stone-100">
              {rows.map((r) => {
                const err = e[`lines.${r.index}.quantity`];
                return (
                  <li
                    key={r.itemId}
                    hidden={!visible.includes(r)}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <label htmlFor={`q-${r.itemId}`} className="min-w-0 flex-1">
                      <span className="block truncate">{r.label}</span>
                      <span className="text-sm text-stone-500">
                        {r.max} {maxLabel}
                      </span>
                      {err && (
                        <span className="block text-sm text-red-700">
                          {err[0]}
                        </span>
                      )}
                    </label>
                    <input
                      type="hidden"
                      name={`lines.${r.index}.itemId`}
                      value={r.itemId}
                    />
                    {/* Largura fixa no wrapper: o Input já vem com w-full. */}
                    <div className="w-24 shrink-0">
                      <Input
                        id={`q-${r.itemId}`}
                        name={`lines.${r.index}.quantity`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={r.max}
                        placeholder="0"
                        value={qty[r.itemId] ?? ""}
                        onChange={(ev) =>
                          setQty((q) => ({ ...q, [r.itemId]: ev.target.value }))
                        }
                        aria-invalid={err ? true : undefined}
                        className="text-right"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}

      <FormMessage state={state} />
      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur">
        <span className="text-stone-700">
          Total: <strong>{total}</strong> {total === 1 ? "item" : "itens"}
        </span>
        <Button type="submit" disabled={pending || total === 0}>
          {pending ? "Salvando…" : submitLabel}
        </Button>
      </div>
    </ActionForm>
  );
}
