"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePassword } from "@/app/trocar-senha/actions";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input } from "@/components/ui";

// Formulário de nova senha. `askCurrent` = false só na troca obrigatória do primeiro acesso.
export function PasswordForm({ askCurrent }: { askCurrent: boolean }) {
  const [state, action, pending] = useActionState(changePassword, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const e = state?.errors ?? {};

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-4">
      {askCurrent && (
        <Field label="Senha atual" htmlFor="current" errors={e.current}>
          <Input id="current" name="current" type="password" autoComplete="current-password" required />
        </Field>
      )}
      <Field label="Nova senha" htmlFor="next" hint="Mínimo de 8 caracteres" errors={e.next}>
        <Input id="next" name="next" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label="Repita a nova senha" htmlFor="confirm" errors={e.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Salvando…" : askCurrent ? "Alterar senha" : "Criar minha senha e entrar"}
      </Button>
    </ActionForm>
  );
}
