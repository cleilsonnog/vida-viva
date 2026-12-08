"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input, Select, Textarea } from "@/components/ui";
import { FOLLOW_UP_LABELS } from "@/lib/constants";
import { todayIso } from "@/lib/text";
import { addFollowUp } from "../actions";

export function FollowUpForm({ familyId }: { familyId: string }) {
  const [state, action, pending] = useSafeActionState(addFollowUp.bind(null, familyId), undefined);
  const formRef = useRef<HTMLFormElement>(null);

  // Limpa o formulário só quando salvou com sucesso.
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tipo" htmlFor="fu-type">
          <Select id="fu-type" name="type" options={FOLLOW_UP_LABELS} defaultValue="ATENDIMENTO" />
        </Field>
        <Field label="Data" htmlFor="fu-date" errors={state?.errors?.date}>
          <Input id="fu-date" name="date" type="date" defaultValue={todayIso()} required />
        </Field>
      </div>
      <Field label="O que foi conversado / observado" htmlFor="fu-notes" errors={state?.errors?.notes}>
        <Textarea id="fu-notes" name="notes" required />
      </Field>
      <Field label="Próximo passo (opcional)" htmlFor="fu-next" errors={state?.errors?.nextStep}>
        <Input id="fu-next" name="nextStep" />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Registrar acompanhamento"}
      </Button>
    </ActionForm>
  );
}
