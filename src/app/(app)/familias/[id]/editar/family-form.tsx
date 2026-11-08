"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { SocialFields, type SocialValues } from "@/components/social-fields";
import { Button, ButtonLink, Card, Field, FormMessage, Input } from "@/components/ui";
import { updateFamily } from "../../actions";

type Family = SocialValues & {
  id: string;
  status: "RAPIDO" | "COMPLETO";
  phone: string | null;
  street: string | null;
  number: string | null;
  neighborhood: string | null;
  city: string | null;
  reference: string | null;
};

export function FamilyForm({ family }: { family: Family }) {
  const [state, action, pending] = useActionState(updateFamily.bind(null, family.id), undefined);
  const e = state?.errors ?? {};

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Contato e endereço</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Telefone" htmlFor="phone" errors={e.phone}>
            <Input id="phone" name="phone" type="tel" defaultValue={family.phone ?? ""} />
          </Field>
          <Field label="Rua" htmlFor="street" errors={e.street}>
            <Input id="street" name="street" defaultValue={family.street ?? ""} />
          </Field>
          <Field label="Número" htmlFor="number" errors={e.number}>
            <Input id="number" name="number" defaultValue={family.number ?? ""} />
          </Field>
          <Field label="Bairro" htmlFor="neighborhood" errors={e.neighborhood}>
            <Input id="neighborhood" name="neighborhood" defaultValue={family.neighborhood ?? ""} />
          </Field>
          <Field label="Cidade" htmlFor="city" errors={e.city}>
            <Input id="city" name="city" defaultValue={family.city ?? ""} />
          </Field>
          <Field label="Ponto de referência" htmlFor="reference" errors={e.reference}>
            <Input id="reference" name="reference" defaultValue={family.reference ?? ""} />
          </Field>
        </div>
      </Card>

      <SocialFields values={family} errors={e} />

      {family.status === "RAPIDO" && (
        <label className="flex items-center gap-3 rounded-lg bg-white p-3 text-sm">
          <input type="checkbox" name="markComplete" className="size-5 accent-brand-700" />
          Marcar o cadastro como completo
        </label>
      )}

      <FormMessage state={state} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Salvar"}
        </Button>
        <ButtonLink href={`/familias/${family.id}`} variant="secondary">
          Cancelar
        </ButtonLink>
      </div>
    </ActionForm>
  );
}
