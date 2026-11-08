"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { SocialFields, type SocialValues } from "@/components/social-fields";
import { Button, Card, Field, FormMessage, Select, Textarea } from "@/components/ui";
import type { FormState } from "@/lib/validations";

export function ServiceForm({
  action: serviceAction,
  people,
  types,
  social,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  people: { id: string; label: string }[];
  types: { id: string; name: string }[];
  // Só no Espaço Social: a situação social da família, já preenchida com o que está gravado.
  social?: SocialValues;
}) {
  const [state, action, pending] = useActionState(serviceAction, undefined);
  // Família de uma pessoa só: já vem escolhida.
  const [personId, setPersonId] = useState(people.length === 1 ? people[0].id : "");
  const [typeId, setTypeId] = useState(types.length === 1 ? types[0].id : "");
  const e = state?.errors ?? {};

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="space-y-4">
        <Field label="Quem foi atendido" htmlFor="personId" errors={e.personId}>
          <Select
            id="personId"
            name="personId"
            options={Object.fromEntries(people.map((p) => [p.id, p.label]))}
            placeholder="Escolha a pessoa…"
            value={personId}
            onChange={(ev) => setPersonId(ev.target.value)}
            required
          />
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-stone-700">Serviço</legend>
          <div className="flex flex-wrap gap-2">
            {types.map((t) => (
              <label
                key={t.id}
                className={`flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm ring-1 ${
                  typeId === t.id ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-stone-800 ring-stone-300 hover:bg-stone-50"
                }`}
              >
                <input
                  type="radio"
                  name="serviceTypeId"
                  value={t.id}
                  checked={typeId === t.id}
                  onChange={() => setTypeId(t.id)}
                  className="sr-only"
                  required
                />
                {t.name}
              </label>
            ))}
          </div>
          {e.serviceTypeId && <p className="text-sm text-red-700">{e.serviceTypeId[0]}</p>}
        </fieldset>

        <Field
          label="Observação"
          htmlFor="notes"
          hint="Opcional. Só quem é desta área consegue ler."
          errors={e.notes}
        >
          <Textarea id="notes" name="notes" rows={4} />
        </Field>
      </Card>

      {social && (
        <SocialFields
          values={social}
          errors={e}
          description="Confira com a família e corrija o que mudou. Só a equipe de cadastro e do Espaço Social vê."
        />
      )}

      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Salvando…" : "Registrar atendimento"}
      </Button>
    </ActionForm>
  );
}
