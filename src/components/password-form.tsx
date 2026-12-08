"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useRef, useState } from "react";
import { changePassword } from "@/app/trocar-senha/actions";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { Button, Field, FormMessage } from "@/components/ui";
import { checkPassword, PASSWORD_MAX, PASSWORD_MIN, passwordStrength } from "@/lib/password-policy";

// Formulário de nova senha. `askCurrent` = false só na troca obrigatória do primeiro acesso.
// `personal`: nome (e e-mail, se houver) da pessoa, para o indicador avisar antes de enviar.
export function PasswordForm({ askCurrent, personal = [] }: { askCurrent: boolean; personal?: string[] }) {
  const [state, action, pending] = useSafeActionState(changePassword, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [typed, setTyped] = useState("");
  const e = state?.errors ?? {};

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} onReset={() => setTyped("")} className="space-y-4">
      {askCurrent && (
        <Field label="Senha atual" htmlFor="current" errors={e.current}>
          <PasswordInput id="current" name="current" autoComplete="current-password" required />
        </Field>
      )}
      <Field
        label="Nova senha"
        htmlFor="next"
        hint={`Pelo menos ${PASSWORD_MIN} caracteres. Dica: use uma frase fácil de lembrar, como "bolo de fubá da vovó".`}
        errors={e.next}
      >
        <PasswordInput
          id="next"
          name="next"
          autoComplete="new-password"
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          required
          aria-describedby="next-strength"
          onChange={(ev) => setTyped(ev.currentTarget.value)}
        />
      </Field>
      <StrengthMeter password={typed} personal={personal} />
      <Field label="Repita a nova senha" htmlFor="confirm" errors={e.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Salvando…" : askCurrent ? "Alterar senha" : "Criar minha senha e entrar"}
      </Button>
    </ActionForm>
  );
}

const LEVELS = [
  { label: "Fraca", bar: "bg-red-600", text: "text-red-700" },
  { label: "Boa", bar: "bg-amber-500", text: "text-amber-800" },
  { label: "Forte", bar: "bg-brand-600", text: "text-brand-800" },
] as const;

// Indicador enquanto digita. O servidor confere de novo: isto só ajuda a acertar de primeira.
function StrengthMeter({ password, personal }: { password: string; personal: string[] }) {
  if (!password) return <p id="next-strength" className="sr-only" aria-live="polite" />;
  const level = passwordStrength(password, personal);
  const check = checkPassword(password, personal);
  const l = LEVELS[level];
  return (
    <div className="-mt-2 space-y-1">
      <div className="grid grid-cols-3 gap-1" aria-hidden>
        {LEVELS.map((_, i) => (
          <span key={i} className={`h-1.5 rounded-full ${i <= level ? l.bar : "bg-stone-200"}`} />
        ))}
      </div>
      <p id="next-strength" aria-live="polite" className={`text-sm ${l.text}`}>
        <span className="font-medium">{l.label}</span>
        {!check.ok && `: ${check.reason}`}
      </p>
    </div>
  );
}
