"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import type { FormState } from "@/lib/validations";

export function BoothForm({ action: boothAction }: { action: (state: FormState, formData: FormData) => Promise<FormState> }) {
  const [state, action, pending] = useSafeActionState(boothAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="flex flex-wrap items-end gap-3">
      <Field label="Nova barraca" htmlFor="booth-name" errors={state?.errors?.name} className="min-w-56 flex-1">
        <Input id="booth-name" name="name" placeholder="Ex.: Pescaria" required />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Criar barraca"}
      </Button>
      <div className="basis-full">
        <FormMessage state={state} />
      </div>
    </ActionForm>
  );
}
