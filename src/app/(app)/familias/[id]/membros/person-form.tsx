"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { ActionForm } from "@/components/action-form";
import { BirthDateField } from "@/components/birth-date-field";
import { Button, ButtonLink, Card, Field, FormMessage, Input, Select, Textarea } from "@/components/ui";
import { GENDER_LABELS, RELATIONSHIP_LABELS } from "@/lib/constants";
import { formatCpf } from "@/lib/text";
import { savePerson } from "../../actions";

type Person = {
  id: string;
  fullName: string;
  cpf: string | null;
  rg: string | null;
  birthDate: string | null;
  birthDateKind: "IDADE" | "NAO_SABE" | null;
  gender: keyof typeof GENDER_LABELS | null;
  relationship: keyof typeof RELATIONSHIP_LABELS;
  isResponsible: boolean;
  shirtSize: string | null;
  pantsSize: string | null;
  shoeSize: string | null;
  notes: string | null;
};

const memberRelationships = Object.fromEntries(
  Object.entries(RELATIONSHIP_LABELS).filter(([k]) => k !== "RESPONSAVEL"),
);

// `lockedCpf`/`lockedRg`: documento mascarado de quem não é do Cadastro (só leitura; o servidor também ignora o campo).
export function PersonForm({
  familyId,
  person,
  lockedCpf,
  lockedRg,
}: {
  familyId: string;
  person?: Person;
  lockedCpf?: string;
  lockedRg?: string;
}) {
  const [state, action, pending] = useSafeActionState(
    savePerson.bind(null, familyId, person?.id ?? null),
    undefined,
  );
  const e = state?.errors ?? {};

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="space-y-4">
        <Field label="Nome completo" htmlFor="fullName" errors={e.fullName}>
          <Input id="fullName" name="fullName" required defaultValue={person?.fullName} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {lockedCpf ? (
            <Field label="CPF" htmlFor="cpf" hint="Só o Cadastro vê o CPF completo e pode alterá-lo.">
              <Input id="cpf" value={lockedCpf} disabled readOnly />
            </Field>
          ) : (
            <Field label="CPF" htmlFor="cpf" errors={e.cpf}>
              <Input id="cpf" name="cpf" inputMode="numeric" defaultValue={formatCpf(person?.cpf)} />
            </Field>
          )}
          {lockedRg ? (
            <Field label="RG" htmlFor="rg" hint="Só o Cadastro vê o RG completo e pode alterá-lo.">
              <Input id="rg" value={lockedRg} disabled readOnly />
            </Field>
          ) : (
            <Field label="RG" htmlFor="rg" hint="Opcional" errors={e.rg}>
              <Input id="rg" name="rg" autoCapitalize="characters" autoComplete="off" defaultValue={person?.rg ?? ""} />
            </Field>
          )}
          {/* Pessoa nova: obrigatório (data, idade ou "não sabe"); editar quem já existe, não (fichas antigas sem a data). */}
          <BirthDateField id="birthDate" required={!person} errors={e} defaultValue={person} />
          <Field label="Gênero" htmlFor="gender" errors={e.gender}>
            <Select
              id="gender"
              name="gender"
              options={GENDER_LABELS}
              placeholder={person ? "—" : "Escolha…"}
              required={!person}
              defaultValue={person?.gender ?? ""}
            />
          </Field>
          {person?.isResponsible ? (
            <input type="hidden" name="relationship" value="RESPONSAVEL" />
          ) : (
            <Field label="Parentesco" htmlFor="relationship">
              <Select
                id="relationship"
                name="relationship"
                options={memberRelationships}
                defaultValue={person?.relationship ?? "FILHO"}
              />
            </Field>
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Tamanhos</h2>
        <p className="text-sm text-stone-600">Ajuda a equipe de roupas a separar as peças.</p>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Camisa" htmlFor="shirtSize" errors={e.shirtSize}>
            <Input id="shirtSize" name="shirtSize" placeholder="M, 8…" defaultValue={person?.shirtSize ?? ""} />
          </Field>
          <Field label="Calça" htmlFor="pantsSize" errors={e.pantsSize}>
            <Input id="pantsSize" name="pantsSize" placeholder="42, 10…" defaultValue={person?.pantsSize ?? ""} />
          </Field>
          <Field label="Calçado" htmlFor="shoeSize" errors={e.shoeSize}>
            <Input id="shoeSize" name="shoeSize" inputMode="numeric" placeholder="37" defaultValue={person?.shoeSize ?? ""} />
          </Field>
        </div>
        <Field label="Observações" htmlFor="notes" errors={e.notes}>
          <Textarea id="notes" name="notes" defaultValue={person?.notes ?? ""} />
        </Field>
      </Card>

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
