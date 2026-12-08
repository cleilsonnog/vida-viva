"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input, Select } from "@/components/ui";
import type { FormState } from "@/lib/validations";

export function RecipientForm({
  mode,
  action: recipientAction,
  people,
}: {
  mode: "FAMILIA" | "NOME";
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  people: { id: string; label: string }[];
}) {
  const [state, action, pending] = useSafeActionState(recipientAction, undefined);
  const errors = state?.errors ?? {};

  return (
    <ActionForm action={action} className="space-y-3">
      <input type="hidden" name="mode" value={mode} />
      {mode === "NOME" ? (
        <Field label="Quem recebeu" htmlFor="recipient" errors={errors.recipient}>
          <Input id="recipient" name="recipient" placeholder="Ex.: Lar São Vicente" required />
        </Field>
      ) : (
        people.length > 0 && (
          <Field label="Pessoa" htmlFor="personId" hint="Opcional" errors={errors.personId}>
            <Select
              id="personId"
              name="personId"
              options={Object.fromEntries(people.map((p) => [p.id, p.label]))}
              placeholder="A família toda"
            />
          </Field>
        )
      )}
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : mode === "NOME" ? "Salvar nome" : "Registrar para esta família"}
      </Button>
    </ActionForm>
  );
}
