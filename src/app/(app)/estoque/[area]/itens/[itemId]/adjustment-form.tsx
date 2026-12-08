"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input, Select } from "@/components/ui";
import type { FormState } from "@/lib/validations";

const TYPES = {
  SAIDA_DOACAO: "Doado (para quem pode ficar para depois)",
  DESCARTE: "Descarte (rasgado, vencido, sem condição)",
  AJUSTE_CONTAGEM: "Correção de contagem",
};
type Type = keyof typeof TYPES;

export function AdjustmentForm({
  action: adjustAction,
  balance,
  canAdjust,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  balance: number;
  // Descarte e correção de contagem são do coordenador.
  canAdjust: boolean;
}) {
  const [state, action, pending] = useSafeActionState(adjustAction, undefined);
  const [type, setType] = useState<Type>("SAIDA_DOACAO");
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state?.errors ?? {};
  const options = canAdjust ? TYPES : { SAIDA_DOACAO: TYPES.SAIDA_DOACAO };

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tipo" htmlFor="adj-type">
          <Select
            id="adj-type"
            name="type"
            options={options}
            value={type}
            onChange={(e) => setType(e.target.value as Type)}
          />
        </Field>
        {type === "AJUSTE_CONTAGEM" ? (
          <Field
            label="Quantidade contada"
            htmlFor="adj-counted"
            hint={`O sistema tem ${balance}. Lançamos a diferença.`}
            errors={errors.counted}
          >
            <Input id="adj-counted" name="counted" type="number" inputMode="numeric" min={0} required />
          </Field>
        ) : (
          <Field label="Quantidade que sai" htmlFor="adj-qty" errors={errors.quantity}>
            <Input id="adj-qty" name="quantity" type="number" inputMode="numeric" min={1} max={balance} required />
          </Field>
        )}
      </div>
      {type === "SAIDA_DOACAO" && (
        <Field
          label="Para quem foi"
          htmlFor="adj-recipient"
          hint="Opcional. Deixe vazio para informar depois (família com ficha ou outro nome)."
          errors={errors.recipient}
        >
          <Input id="adj-recipient" name="recipient" placeholder="Ex.: Lar São Vicente" />
        </Field>
      )}
      <Field
        label={type === "SAIDA_DOACAO" ? "Observações" : "Motivo"}
        htmlFor="adj-notes"
        errors={errors.notes}
      >
        <Input
          id="adj-notes"
          name="notes"
          placeholder={type === "SAIDA_DOACAO" ? "" : "Ex.: peças rasgadas na triagem"}
          required={type !== "SAIDA_DOACAO"}
        />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Lançar saída"}
      </Button>
    </ActionForm>
  );
}
