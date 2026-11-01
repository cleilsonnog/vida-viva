"use client";

import { useActionState, useEffect, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input, Select } from "@/components/ui";
import { SIZE_TYPE_LABELS } from "@/lib/constants";
import type { FormState } from "@/lib/validations";

export function CategoryForm({
  action: categoryAction,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action, pending] = useActionState(categoryAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome" htmlFor="cat-name" errors={state?.errors?.name}>
          <Input id="cat-name" name="name" placeholder="Ex.: Jaqueta" required />
        </Field>
        <Field label="Tamanho" htmlFor="cat-size" errors={state?.errors?.sizeType}>
          <Select id="cat-size" name="sizeType" options={SIZE_TYPE_LABELS} defaultValue="NENHUM" />
        </Field>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Criar categoria"}
      </Button>
    </ActionForm>
  );
}
