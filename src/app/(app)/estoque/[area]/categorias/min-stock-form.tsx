"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Input } from "@/components/ui";
import type { FormState } from "@/lib/validations";

export function MinStockForm({
  action: minStockAction,
  value,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  value: number | null;
}) {
  const [state, action, pending] = useActionState(minStockAction, undefined);
  const error = state?.errors?.minStock?.[0];

  return (
    <ActionForm action={action} className="flex items-center gap-2">
      <span className="text-sm text-stone-600" aria-hidden>
        Mínimo
      </span>
      <Input
        name="minStock"
        type="number"
        inputMode="numeric"
        min={1}
        defaultValue={value ?? ""}
        placeholder="—"
        aria-label="Estoque mínimo"
        aria-invalid={Boolean(error)}
        title={error}
        className={`w-20 ${error ? "border-red-600" : ""}`}
      />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "…" : state?.ok ? "Salvo" : "Salvar"}
      </Button>
    </ActionForm>
  );
}
