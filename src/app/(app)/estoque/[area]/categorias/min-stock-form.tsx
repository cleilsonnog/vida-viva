"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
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
  const [state, action, pending] = useSafeActionState(minStockAction, undefined);
  // Sem campo errado, a mensagem geral (ex.: o sistema não respondeu) também fica na dica do campo.
  const error = state?.errors?.minStock?.[0] ?? (state?.ok ? undefined : state?.message);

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
      {error && !state?.errors && <span className="text-sm text-red-700">Não salvou</span>}
    </ActionForm>
  );
}
