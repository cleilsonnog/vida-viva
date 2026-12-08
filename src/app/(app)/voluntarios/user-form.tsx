"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { ActionForm } from "@/components/action-form";
import { Button, ButtonLink, Card, Field, FormMessage, Input, Select } from "@/components/ui";
import { AREA_LABELS, AREA_ROLE_LABELS, AREAS, type Area, type AreaRole } from "@/lib/constants";
import type { UserFormState } from "./actions";
import { InternalLoginButton } from "@/components/internal-login-button";
import { formatPhone } from "@/lib/text";
import { TempPassword } from "./temp-password";

type User = {
  name: string;
  email: string;
  phone: string | null;
  isAdmin: boolean;
  active: boolean;
  areas: { area: Area; role: AreaRole }[];
};

export function UserForm({
  action: serverAction,
  user,
}: {
  action: (state: UserFormState, formData: FormData) => Promise<UserFormState>;
  user?: User;
}) {
  const [state, action, pending] = useSafeActionState(serverAction, undefined);
  const e = state?.errors ?? {};
  const roleIn = (area: Area) => user?.areas.find((a) => a.area === area)?.role ?? "";

  if (state?.tempPassword && state.email) {
    return (
      <div className="space-y-4">
        <TempPassword email={state.email} password={state.tempPassword} phone={state.phone} />
        <div className="flex gap-2">
          <ButtonLink href="/voluntarios">Voltar para voluntários</ButtonLink>
          {/* Recarrega a página: volta um formulário limpo. */}
          <Button type="button" variant="secondary" onClick={() => window.location.reload()}>
            Cadastrar outro
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="space-y-4">
        <Field label="Nome" htmlFor="name" errors={e.name}>
          <Input id="name" name="name" required defaultValue={user?.name} />
        </Field>
        <Field label="E-mail (usado para entrar)" htmlFor="email" errors={e.email}>
          <Input id="email" name="email" type="email" required defaultValue={user?.email} />
        </Field>
        {!user && <InternalLoginButton nameId="name" emailId="email" />}
        <Field label="Telefone (WhatsApp)" htmlFor="phone" errors={e.phone} hint="Com DDD. Para a coordenação acionar o voluntário.">
          <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="off" required={!user} defaultValue={user?.phone ? formatPhone(user.phone) : undefined} />
        </Field>
        {!user && (
          <p className="text-sm text-stone-600">
            Ao salvar, o sistema gera uma senha temporária para você repassar. No primeiro acesso o voluntário cria
            a dele.
          </p>
        )}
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
          <input type="checkbox" name="isAdmin" defaultChecked={user?.isAdmin} className="size-5 accent-brand-700" />
          Administrador (acesso total, gerencia voluntários e eventos)
        </label>
        {user && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" name="active" defaultChecked={user.active} className="size-5 accent-brand-700" />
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
