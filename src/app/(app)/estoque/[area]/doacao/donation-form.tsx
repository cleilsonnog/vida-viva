"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, ButtonLink, Card, Field, FormMessage, Input, Select } from "@/components/ui";
import {
  AGE_GROUP_LABELS,
  ITEM_GENDER_LABELS,
  sizeSuggestionsFor,
  type AGE_GROUPS,
  type SizeType,
} from "@/lib/constants";
import type { FormState } from "@/lib/validations";

type Category = { id: string; name: string; sizeType: SizeType };
type AgeGroup = (typeof AGE_GROUPS)[number];
type Line = { key: number; categoryId: string; ageGroup: AgeGroup };

let nextKey = 1;

export function DonationForm({
  action: donationAction,
  categories,
  today,
  cancelHref,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  categories: Category[];
  today: string;
  cancelHref: string;
}) {
  const [state, action, pending] = useSafeActionState(donationAction, undefined);
  // Cada linha guarda a categoria (pede tamanho?) e a faixa etária (quais tamanhos sugerir).
  const [lines, setLines] = useState<Line[]>([{ key: 0, categoryId: "", ageGroup: "TODAS" }]);
  const updateLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const errors = state?.errors ?? {};
  const categoryOptions = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const sizeTypeOf = (id: string) => categories.find((c) => c.id === id)?.sizeType;

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <Field label="Recebida em" htmlFor="receivedAt" errors={errors.receivedAt}>
          <Input id="receivedAt" name="receivedAt" type="date" defaultValue={today} max={today} required />
        </Field>
        <Field label="Doador" htmlFor="donor" hint="Opcional" errors={errors.donor}>
          <Input id="donor" name="donor" placeholder="Nome da pessoa, empresa ou campanha" />
        </Field>
        <Field label="Observações" htmlFor="notes" errors={errors.notes} className="sm:col-span-2">
          <Input id="notes" name="notes" />
        </Field>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Itens</h2>
        {errors.lines && <p className="text-sm text-red-700">{errors.lines[0]}</p>}
        {lines.map((line, i) => {
          const sizeType = sizeTypeOf(line.categoryId);
          const e = (field: string) => errors[`lines.${i}.${field}`];
          return (
            <fieldset key={line.key} className="space-y-3 rounded-lg border border-stone-200 p-3">
              <div className="flex items-center justify-between">
                <legend className="text-sm font-medium text-stone-700">Item {i + 1}</legend>
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="text-sm text-red-700 underline"
                    onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
                  >
                    Remover
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                <Field label="Categoria" htmlFor={`l${line.key}-cat`} errors={e("categoryId")}>
                  <Select
                    id={`l${line.key}-cat`}
                    name={`lines.${i}.categoryId`}
                    options={categoryOptions}
                    placeholder="Escolha…"
                    value={line.categoryId}
                    onChange={(ev) => updateLine(line.key, { categoryId: ev.target.value })}
                    required
                  />
                </Field>
                <Field label="Quantidade" htmlFor={`l${line.key}-qty`} errors={e("quantity")}>
                  <Input
                    id={`l${line.key}-qty`}
                    name={`lines.${i}.quantity`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    defaultValue={1}
                    required
                  />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Gênero" htmlFor={`l${line.key}-gender`}>
                  <Select id={`l${line.key}-gender`} name={`lines.${i}.gender`} options={ITEM_GENDER_LABELS} />
                </Field>
                <Field label="Faixa etária" htmlFor={`l${line.key}-age`}>
                  <Select
                    id={`l${line.key}-age`}
                    name={`lines.${i}.ageGroup`}
                    options={AGE_GROUP_LABELS}
                    value={line.ageGroup}
                    onChange={(ev) => updateLine(line.key, { ageGroup: ev.target.value as AgeGroup })}
                  />
                </Field>
                {sizeType && sizeType !== "NENHUM" && (
                  <Field label="Tamanho" htmlFor={`l${line.key}-size`} errors={e("size")}>
                    {/* Sugestões só da faixa escolhida; o campo continua aceitando outro valor. */}
                    <datalist id={`sizes-${line.key}`}>
                      {sizeSuggestionsFor(sizeType, line.ageGroup).map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                    <Input
                      id={`l${line.key}-size`}
                      name={`lines.${i}.size`}
                      list={`sizes-${line.key}`}
                      autoComplete="off"
                      className="uppercase"
                      required
                    />
                  </Field>
                )}
              </div>
            </fieldset>
          );
        })}
        <Button
          type="button"
          variant="secondary"
          onClick={() => setLines((ls) => [...ls, { key: nextKey++, categoryId: "", ageGroup: "TODAS" }])}
        >
          + Adicionar item
        </Button>
      </Card>

      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Registrar doação"}
        </Button>
        <ButtonLink href={cancelHref} variant="secondary">
          Cancelar
        </ButtonLink>
      </div>
    </ActionForm>
  );
}
