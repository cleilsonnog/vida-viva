"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input, Select } from "@/components/ui";
import type { FormState } from "@/lib/validations";

export function RuleForm({
  action: ruleAction,
  categories,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  categories: Record<string, string>;
}) {
  const [state, action, pending] = useSafeActionState(ruleAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label="Categoria" htmlFor="rule-cat" errors={state?.errors?.categoryId}>
          <Select id="rule-cat" name="categoryId" options={categories} placeholder="Total da área (todas)" />
        </Field>
        <Field label="Máximo por pessoa" htmlFor="rule-max" errors={state?.errors?.maxPerPerson}>
          <Input id="rule-max" name="maxPerPerson" type="number" inputMode="numeric" min={1} required />
        </Field>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Criar limite"}
      </Button>
    </ActionForm>
  );
}
