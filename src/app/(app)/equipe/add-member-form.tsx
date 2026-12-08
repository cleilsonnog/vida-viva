"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import type { UserFormState } from "../voluntarios/actions";
import { InternalLoginButton } from "@/components/internal-login-button";
import { TempPassword } from "../voluntarios/temp-password";

export function AddMemberForm({
  action: addAction,
  areaLabel,
}: {
  action: (state: UserFormState, formData: FormData) => Promise<UserFormState>;
  areaLabel: string;
}) {
  const [state, action, pending] = useSafeActionState(addAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const e = state?.errors ?? {};

  // Deu certo: limpa para o próximo (a senha temporária continua aparecendo abaixo).
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <div className="space-y-4">
      <ActionForm ref={formRef} action={action} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome completo" htmlFor="member-name" errors={e.name}>
            <Input id="member-name" name="name" autoComplete="off" required />
          </Field>
          <Field label="E-mail" htmlFor="member-email" errors={e.email} hint="É o login da pessoa.">
            <Input id="member-email" name="email" type="email" inputMode="email" autoComplete="off" required />
          </Field>
          <Field label="Telefone (WhatsApp)" htmlFor="member-phone" errors={e.phone} hint="Com DDD.">
            <Input id="member-phone" name="phone" type="tel" inputMode="tel" autoComplete="off" required />
          </Field>
        </div>
        <InternalLoginButton nameId="member-name" emailId="member-email" />
        <p className="text-sm text-stone-600">Entra como voluntário de {areaLabel}.</p>
        {!state?.tempPassword && <FormMessage state={state} />}
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Adicionar à equipe"}
        </Button>
      </ActionForm>
      {state?.tempPassword && state.email && <TempPassword email={state.email} password={state.tempPassword} phone={state.phone} />}
    </div>
  );
}
