"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { Button, Card, FormMessage } from "@/components/ui";
import type { UserFormState } from "./actions";
import { TempPassword } from "./temp-password";

export function ResetPassword({ action: resetAction }: { action: (state: UserFormState) => Promise<UserFormState> }) {
  const [state, action, pending] = useSafeActionState(resetAction, undefined);
  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-medium">Senha</h2>
      {state?.tempPassword && state.email ? (
        <TempPassword email={state.email} password={state.tempPassword} phone={state.phone} />
      ) : (
        <>
          <p className="text-sm text-stone-600">
            Esqueceu a senha? Gere uma temporária: o voluntário entra com ela e cria uma nova.
          </p>
          <FormMessage state={state} />
          <form action={action}>
            <Button type="submit" variant="secondary" disabled={pending}>
              {pending ? "Gerando…" : "Gerar nova senha temporária"}
            </Button>
          </form>
        </>
      )}
    </Card>
  );
}
