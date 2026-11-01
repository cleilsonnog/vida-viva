"use client";

import { useActionState, useEffect, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import { createEvent } from "./actions";

export function EventForm() {
  const [state, action, pending] = useActionState(createEvent, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label="Nome" htmlFor="ev-name" errors={state?.errors?.name}>
          <Input id="ev-name" name="name" placeholder="Ação Vida Viva — Dezembro" required />
        </Field>
        <Field label="Data" htmlFor="ev-date" errors={state?.errors?.date}>
          <Input id="ev-date" name="date" type="date" required />
        </Field>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Criar evento"}
      </Button>
    </ActionForm>
  );
}
