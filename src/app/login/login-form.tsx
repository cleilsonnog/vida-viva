"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect } from "react";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import { login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useSafeActionState(login, undefined);

  // Link do WhatsApp (/login?u=joao.silva): já preenche o login e põe o cursor na senha.
  // Lido no navegador para a página continuar estática (sem searchParams no servidor).
  useEffect(() => {
    const u = new URLSearchParams(window.location.search).get("u");
    const email = document.getElementById("email") as HTMLInputElement | null;
    if (!u || !email || email.value) return;
    email.value = u.slice(0, 120);
    document.getElementById("password")?.focus();
  }, []);

  return (
    <ActionForm action={action} className="space-y-4">
      <Field label="E-mail ou login" htmlFor="email" errors={state?.errors?.email}>
        {/* type="text": quem não tem e-mail digita só "nome.sobrenome". */}
        <Input id="email" name="email" type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" required />
      </Field>
      <Field label="Senha" htmlFor="password" errors={state?.errors?.password}>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          required
        />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </ActionForm>
  );
}
