"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { ActionForm } from "@/components/action-form";
import { SocialFields, type SocialValues } from "@/components/social-fields";
import { Button, ButtonLink, FormMessage } from "@/components/ui";
import { updateSocialSituation } from "../../actions";

export function SocialForm({ familyId, values }: { familyId: string; values: SocialValues }) {
  const [state, action, pending] = useSafeActionState(updateSocialSituation.bind(null, familyId), undefined);
  return (
    <ActionForm action={action} className="space-y-4">
      <SocialFields values={values} errors={state?.errors ?? {}} />
      <FormMessage state={state} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Salvar"}
        </Button>
        <ButtonLink href={`/familias/${familyId}`} variant="secondary">
          Cancelar
        </ButtonLink>
      </div>
    </ActionForm>
  );
}
