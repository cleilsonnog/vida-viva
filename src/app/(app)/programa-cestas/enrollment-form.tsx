"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import { openEnrollment } from "./actions";

export function EnrollmentForm({ familyId }: { familyId: string }) {
  const [state, action, pending] = useSafeActionState(openEnrollment.bind(null, familyId), undefined);
  return (
    <ActionForm action={action} className="space-y-3">
      <Field label="Por que indicar? (opcional)" htmlFor="enr-reason" errors={state?.errors?.reason}>
        <Input id="enr-reason" name="reason" placeholder="Ex.: sem renda, mãe sozinha com 4 filhos" />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Indicar para o programa"}
      </Button>
    </ActionForm>
  );
}
