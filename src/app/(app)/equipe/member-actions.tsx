"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { Button, FormMessage } from "@/components/ui";
import type { UserFormState } from "../voluntarios/actions";
import { TempPassword } from "../voluntarios/temp-password";

// Botões de cada pessoa da equipe: nova senha temporária e tirar da área.
export function MemberActions({
  name,
  resetAction,
  removeAction,
}: {
  name: string;
  resetAction?: () => Promise<UserFormState>;
  removeAction?: () => Promise<void>;
}) {
  const [state, reset, resetting] = useSafeActionState(async () => (resetAction ? resetAction() : undefined), undefined);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {resetAction && !state?.tempPassword && (
          <form action={reset}>
            <Button type="submit" variant="secondary" disabled={resetting}>
              {resetting ? "Gerando…" : "Nova senha temporária"}
            </Button>
          </form>
        )}
        {removeAction && (
          <form
            action={removeAction}
            onSubmit={(ev) => {
              if (!confirm(`Tirar ${name} da equipe? A conta continua; só perde o acesso a esta área.`)) ev.preventDefault();
            }}
          >
            <Button type="submit" variant="secondary">
              Tirar da equipe
            </Button>
          </form>
        )}
      </div>
      {state?.tempPassword && state.email ? (
        <TempPassword email={state.email} password={state.tempPassword} phone={state.phone} />
      ) : (
        <FormMessage state={state} />
      )}
    </div>
  );
}
