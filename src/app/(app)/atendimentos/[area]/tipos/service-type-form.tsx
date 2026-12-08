"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import type { FormState } from "@/lib/validations";

export function ServiceTypeForm({
  action: typeAction,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action, pending] = useSafeActionState(typeAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-3">
      <Field label="Novo serviço" htmlFor="type-name" errors={state?.errors?.name}>
        <Input id="type-name" name="name" placeholder="Ex.: Teste de visão" required />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Criar serviço"}
      </Button>
    </ActionForm>
  );
}
