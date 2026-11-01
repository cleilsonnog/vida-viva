"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, FormMessage, Input, Select } from "@/components/ui";
import type { DeliveryState } from "../../actions";

type Person = { id: string; label: string; sizes: string };
type Item = { id: string; label: string; balance: number };

let nextKey = 1;

export function DeliveryForm({
  action: deliveryAction,
  perPerson,
  people,
  items,
  canOverride,
}: {
  action: (state: DeliveryState, formData: FormData) => Promise<DeliveryState>;
  perPerson: boolean;
  people: Person[];
  items: Item[];
  canOverride: boolean;
}) {
  const [state, action, pending] = useActionState(deliveryAction, undefined);
  const [personId, setPersonId] = useState("");
  // A cesta costuma ter uma variante só: já vem escolhida.
  const [lines, setLines] = useState([{ key: 0, itemId: items.length === 1 ? items[0].id : "" }]);
  const errors = state?.errors ?? {};
  const itemOptions = Object.fromEntries(items.map((i) => [i.id, i.label]));
  const person = people.find((p) => p.id === personId);

  return (
    <ActionForm action={action} className="space-y-4">
      {perPerson && (
        <Card className="space-y-2">
          <Field label="Quem está recebendo" htmlFor="personId" errors={errors.personId}>
            <Select
              id="personId"
              name="personId"
              options={Object.fromEntries(people.map((p) => [p.id, p.label]))}
              placeholder="Escolha a pessoa…"
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              required
            />
          </Field>
          {person?.sizes && <p className="text-sm text-stone-600">Tamanhos na ficha: {person.sizes}</p>}
        </Card>
      )}

      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Itens entregues</h2>
        {errors.lines && <p className="text-sm text-red-700">{errors.lines[0]}</p>}
        {lines.map((line, i) => {
          const max = items.find((it) => it.id === line.itemId)?.balance;
          return (
            <div key={line.key} className="grid items-end gap-3 sm:grid-cols-[3fr_1fr_auto]">
              <Field label={`Item ${i + 1}`} htmlFor={`d${line.key}-item`} errors={errors[`lines.${i}.itemId`]}>
                <Select
                  id={`d${line.key}-item`}
                  name={`lines.${i}.itemId`}
                  options={itemOptions}
                  placeholder="Escolha…"
                  value={line.itemId}
                  onChange={(e) =>
                    setLines((ls) => ls.map((l) => (l.key === line.key ? { ...l, itemId: e.target.value } : l)))
                  }
                  required
                />
              </Field>
              <Field label="Qtd." htmlFor={`d${line.key}-qty`} errors={errors[`lines.${i}.quantity`]}>
                <Input
                  id={`d${line.key}-qty`}
                  name={`lines.${i}.quantity`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={max}
                  defaultValue={1}
                  required
                />
              </Field>
              {lines.length > 1 ? (
                <button
                  type="button"
                  className="min-h-11 text-sm text-red-700 underline"
                  onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
                >
                  Remover
                </button>
              ) : (
                <span />
              )}
            </div>
          );
        })}
        <Button
          type="button"
          variant="secondary"
          onClick={() => setLines((ls) => [...ls, { key: nextKey++, itemId: "" }])}
        >
          + Adicionar item
        </Button>
        <Field label="Observações" htmlFor="notes" errors={errors.notes}>
          <Input id="notes" name="notes" />
        </Field>
      </Card>

      {Boolean(state?.exceeded?.length || errors.overrideReason) && (
        <Card className="space-y-3 border-amber-300 bg-amber-50">
          <p className="font-medium text-amber-900">Acima do limite do evento</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
            {state?.exceeded?.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          {canOverride && (
            <>
              <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" name="override" className="size-5 accent-emerald-700" />
                Sou coordenador e libero esta entrega.
              </label>
              <Field label="Motivo da liberação" htmlFor="overrideReason" errors={errors.overrideReason}>
                <Input id="overrideReason" name="overrideReason" placeholder="Ex.: família numerosa, frio" />
              </Field>
            </>
          )}
        </Card>
      )}

      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Salvando…" : perPerson ? "Registrar entrega" : "Entregar cesta"}
      </Button>
    </ActionForm>
  );
}
