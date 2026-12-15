"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { BirthDateField } from "@/components/birth-date-field";
import { ChurchMemberField } from "@/components/church-member-field";
import { Button, ButtonLink, Card, Field, FormMessage, Input, Select } from "@/components/ui";
import { GENDER_LABELS, RELATIONSHIP_LABELS } from "@/lib/constants";
import { formatCpf } from "@/lib/text";
import { updateFamily } from "../../actions";

// Só dados de cadastro: a situação social é editada pelo Acompanhamento e pelo Espaço Social.
type Family = {
  id: string;
  status: "RAPIDO" | "COMPLETO";
  phone: string | null;
  street: string | null;
  number: string | null;
  neighborhood: string | null;
  city: string | null;
  reference: string | null;
  churchMember: boolean;
};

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
};

const memberRelationships = Object.fromEntries(
  Object.entries(RELATIONSHIP_LABELS).filter(([k]) => k !== "RESPONSAVEL"),
);

// Mesma ficha do cadastro completo: contato, endereço e todas as pessoas da casa numa tela só.
// Incluir ou remover pessoa continua na ficha. Os campos só ficam obrigatórios ao marcar "cadastro completo".
export function FamilyForm({ family, people }: { family: Family; people: Person[] }) {
  const [state, action, pending] = useSafeActionState(updateFamily.bind(null, family.id), undefined);
  const [completing, setCompleting] = useState(false);
  const e = state?.errors ?? {};

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Contato e endereço</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Telefone" htmlFor="phone" hint="Opcional" errors={e.phone}>
            <Input id="phone" name="phone" type="tel" defaultValue={family.phone ?? ""} />
          </Field>
          <Field label="Rua" htmlFor="street" errors={e.street}>
            <Input id="street" name="street" required={completing} defaultValue={family.street ?? ""} />
          </Field>
          <Field label="Número" htmlFor="number" hint="Sem número? Escreva S/N" errors={e.number}>
            <Input id="number" name="number" required={completing} defaultValue={family.number ?? ""} />
          </Field>
          <Field label="Bairro" htmlFor="neighborhood" errors={e.neighborhood}>
            <Input id="neighborhood" name="neighborhood" required={completing} defaultValue={family.neighborhood ?? ""} />
          </Field>
          <Field label="Cidade" htmlFor="city" errors={e.city}>
            <Input id="city" name="city" required={completing} defaultValue={family.city ?? ""} />
          </Field>
          <Field label="Ponto de referência" htmlFor="reference" hint="Opcional" errors={e.reference}>
            <Input id="reference" name="reference" defaultValue={family.reference ?? ""} />
          </Field>
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Pessoas da casa ({people.length})</h2>
        <p className="text-sm text-stone-600">Para incluir ou remover alguém, use os botões na ficha da família.</p>
        {people.map((p, i) => {
          const name = (field: string) => `people.${i}.${field}`;
          const err = (field: string) => e[`people.${i}.${field}`];
          return (
            <Card key={p.id} className="space-y-4">
              <input type="hidden" name={name("id")} value={p.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nome completo" htmlFor={`p${i}-name`} errors={err("fullName")}>
                  <Input id={`p${i}-name`} name={name("fullName")} required defaultValue={p.fullName} />
                </Field>
                {p.isResponsible ? (
                  <Field label="Parentesco" htmlFor={`p${i}-rel`}>
                    <Input id={`p${i}-rel`} value="Responsável" disabled readOnly />
                  </Field>
                ) : (
                  <Field label="Parentesco" htmlFor={`p${i}-rel`} errors={err("relationship")}>
                    <Select id={`p${i}-rel`} name={name("relationship")} options={memberRelationships} defaultValue={p.relationship} />
                  </Field>
                )}
                <Field label="CPF" htmlFor={`p${i}-cpf`} hint="Opcional" errors={err("cpf")}>
                  <Input id={`p${i}-cpf`} name={name("cpf")} inputMode="numeric" autoComplete="off" defaultValue={formatCpf(p.cpf)} />
                </Field>
                <Field label="RG" htmlFor={`p${i}-rg`} hint="Opcional" errors={err("rg")}>
                  <Input id={`p${i}-rg`} name={name("rg")} autoCapitalize="characters" autoComplete="off" defaultValue={p.rg ?? ""} />
                </Field>
                <BirthDateField
                  prefix={`people.${i}.`}
                  id={`p${i}-birth`}
                  required={completing}
                  errors={e}
                  defaultValue={{ birthDate: p.birthDate, birthDateKind: p.birthDateKind }}
                />
                <Field label="Gênero" htmlFor={`p${i}-gender`} errors={err("gender")}>
                  <Select
                    id={`p${i}-gender`}
                    name={name("gender")}
                    options={GENDER_LABELS}
                    placeholder="Escolha…"
                    required={completing}
                    defaultValue={p.gender ?? ""}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Camisa" htmlFor={`p${i}-shirt`} errors={err("shirtSize")}>
                  <Input id={`p${i}-shirt`} name={name("shirtSize")} placeholder="M, 8…" defaultValue={p.shirtSize ?? ""} />
                </Field>
                <Field label="Calça" htmlFor={`p${i}-pants`} errors={err("pantsSize")}>
                  <Input id={`p${i}-pants`} name={name("pantsSize")} placeholder="42, 10…" defaultValue={p.pantsSize ?? ""} />
                </Field>
                <Field label="Calçado" htmlFor={`p${i}-shoe`} errors={err("shoeSize")}>
                  <Input id={`p${i}-shoe`} name={name("shoeSize")} inputMode="numeric" placeholder="37" defaultValue={p.shoeSize ?? ""} />
                </Field>
              </div>
            </Card>
          );
        })}
      </section>

      <Card className="space-y-3">
        <ChurchMemberField defaultChecked={family.churchMember} />
      </Card>

      {family.status === "RAPIDO" && (
        <label className="flex items-start gap-3 rounded-lg bg-white p-3 text-sm">
          <input
            type="checkbox"
            name="markComplete"
            checked={completing}
            onChange={(ev) => setCompleting(ev.target.checked)}
            className="mt-0.5 size-5 accent-brand-700"
          />
          <span>
            Marcar o cadastro como completo
            <span className="block text-stone-500">
              Exige rua, número, bairro e cidade, e o nascimento e o gênero de todas as pessoas.
            </span>
          </span>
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
