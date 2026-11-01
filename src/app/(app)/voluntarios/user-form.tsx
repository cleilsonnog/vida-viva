"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, ButtonLink, Card, Field, FormMessage, Input, Select } from "@/components/ui";
import { AREA_LABELS, AREA_ROLE_LABELS, AREAS, type Area, type AreaRole } from "@/lib/constants";
import type { FormState } from "@/lib/validations";

type User = {
  name: string;
  email: string;
  isAdmin: boolean;
  active: boolean;
  areas: { area: Area; role: AreaRole }[];
};

export function UserForm({
  action: serverAction,
  user,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  user?: User;
}) {
  const [state, action, pending] = useActionState(serverAction, undefined);
  const e = state?.errors ?? {};
  const roleIn = (area: Area) => user?.areas.find((a) => a.area === area)?.role ?? "";

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="space-y-4">
        <Field label="Nome" htmlFor="name" errors={e.name}>
          <Input id="name" name="name" required defaultValue={user?.name} />
        </Field>
        <Field label="E-mail (usado para entrar)" htmlFor="email" errors={e.email}>
          <Input id="email" name="email" type="email" required defaultValue={user?.email} />
        </Field>
        <Field
          label={user ? "Nova senha" : "Senha"}
          htmlFor="password"
          hint={user ? "Deixe em branco para manter a atual" : "Mínimo de 8 caracteres"}
          errors={e.password}
        >
          <Input id="password" name="password" type="password" autoComplete="new-password" required={!user} />
        </Field>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Áreas</h2>
        <p className="text-sm text-stone-600">
          O coordenador lança doações, faz contagens e libera exceções. O voluntário registra os
          atendimentos.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {AREAS.map((area) => (
            <Field key={area} label={AREA_LABELS[area]} htmlFor={`area-${area}`}>
              <Select
                id={`area-${area}`}
                name={`area.${area}`}
                options={AREA_ROLE_LABELS}
                placeholder="Sem acesso"
                defaultValue={roleIn(area)}
              />
            </Field>
          ))}
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="isAdmin" defaultChecked={user?.isAdmin} className="size-5 accent-emerald-700" />
          Administrador (acesso total, gerencia voluntários e eventos)
        </label>
        {user && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" name="active" defaultChecked={user.active} className="size-5 accent-emerald-700" />
            Ativo (desmarque para bloquear o acesso)
          </label>
        )}
      </Card>

      <FormMessage state={state} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Salvar"}
        </Button>
        <ButtonLink href="/voluntarios" variant="secondary">
          Cancelar
        </ButtonLink>
      </div>
    </ActionForm>
  );
}
