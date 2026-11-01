"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, FormMessage, Input, Select } from "@/components/ui";
import { GENDER_LABELS, RELATIONSHIP_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/text";
import { quickRegister } from "../actions";

const memberRelationships = Object.fromEntries(
  Object.entries(RELATIONSHIP_LABELS).filter(([k]) => k !== "RESPONSAVEL"),
);

let nextKey = 0;

export function QuickRegistrationForm() {
  const [state, action, pending] = useActionState(quickRegister, undefined);
  const [members, setMembers] = useState<number[]>([]);
  const errors = state?.errors ?? {};

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="space-y-4">
        <h2 className="text-lg font-medium">Responsável</h2>
        <Field label="Nome completo" htmlFor="r-name" errors={errors["responsible.fullName"]}>
          <Input id="r-name" name="responsible.fullName" required autoComplete="off" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="CPF"
            htmlFor="r-cpf"
            hint="Opcional, mas evita fichas repetidas"
            errors={errors["responsible.cpf"]}
          >
            <Input id="r-cpf" name="responsible.cpf" inputMode="numeric" autoComplete="off" />
          </Field>
          <Field label="Telefone (WhatsApp)" htmlFor="phone" errors={errors.phone}>
            <Input id="phone" name="phone" type="tel" inputMode="tel" placeholder="(11) 91234-5678" />
          </Field>
          <Field label="Data de nascimento" htmlFor="r-birth" errors={errors["responsible.birthDate"]}>
            <Input id="r-birth" name="responsible.birthDate" type="date" />
          </Field>
          <Field label="Gênero" htmlFor="r-gender" errors={errors["responsible.gender"]}>
            <Select id="r-gender" name="responsible.gender" options={GENDER_LABELS} placeholder="—" />
          </Field>
          <Field label="Bairro" htmlFor="neighborhood" errors={errors.neighborhood}>
            <Input id="neighborhood" name="neighborhood" />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium">Outras pessoas da casa</h2>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setMembers((m) => [...m, nextKey++])}
          >
            + Adicionar pessoa
          </Button>
        </div>
        {members.length === 0 && (
          <p className="text-sm text-stone-600">
            Inclua filhos e demais moradores: a loja de roupas e o Kids atendem por pessoa.
          </p>
        )}
        {members.map((key, i) => (
          <fieldset key={key} className="space-y-3 rounded-lg border border-stone-200 p-3">
            <div className="flex items-center justify-between">
              <legend className="text-sm font-medium text-stone-700">Pessoa {i + 2}</legend>
              <button
                type="button"
                className="text-sm text-red-700 underline"
                onClick={() => setMembers((m) => m.filter((k) => k !== key))}
              >
                Remover
              </button>
            </div>
            <Field label="Nome completo" htmlFor={`m${key}-name`} errors={errors[`members.${i}.fullName`]}>
              <Input id={`m${key}-name`} name={`members.${i}.fullName`} required autoComplete="off" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Nascimento" htmlFor={`m${key}-birth`} errors={errors[`members.${i}.birthDate`]}>
                <Input id={`m${key}-birth`} name={`members.${i}.birthDate`} type="date" />
              </Field>
              <Field label="Gênero" htmlFor={`m${key}-gender`}>
                <Select id={`m${key}-gender`} name={`members.${i}.gender`} options={GENDER_LABELS} placeholder="—" />
              </Field>
              <Field label="Parentesco" htmlFor={`m${key}-rel`}>
                <Select
                  id={`m${key}-rel`}
                  name={`members.${i}.relationship`}
                  options={memberRelationships}
                  defaultValue="FILHO"
                />
              </Field>
            </div>
          </fieldset>
        ))}
      </Card>

      <Card className="space-y-3">
        <label className="flex items-start gap-3">
          <input type="checkbox" name="consent" className="mt-1 size-5 accent-emerald-700" required />
          <span className="text-sm text-stone-700">
            Li para a pessoa e ela <strong>autoriza</strong> a Igreja Semeando Família a guardar estes
            dados para organizar as doações e o acompanhamento social do projeto Vida Viva. Os dados
            não são compartilhados com terceiros e podem ser apagados a pedido.
          </span>
        </label>
        {errors.consent && <p className="text-sm text-red-700">{errors.consent[0]}</p>}
      </Card>

      {state?.duplicates && state.duplicates.length > 0 && (
        <Card className="space-y-3 border-amber-300 bg-amber-50">
          <p className="font-medium text-amber-900">Possível cadastro repetido</p>
          <ul className="space-y-1 text-sm">
            {state.duplicates.map((d) => (
              <li key={`${d.familyId}-${d.fullName}`}>
                <Link href={`/familias/${d.familyId}`} className="text-emerald-800 underline">
                  {d.fullName}
                </Link>{" "}
                — ficha nº {d.familyCode}
                {d.birthDate && `, nascido(a) em ${formatDate(d.birthDate)}`}
              </li>
            ))}
          </ul>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" name="confirmNew" className="size-5 accent-emerald-700" />
            Conferi: é outra pessoa, pode cadastrar.
          </label>
        </Card>
      )}

      {state?.existingFamilyId && (
        <p className="text-sm">
          <Link href={`/familias/${state.existingFamilyId}`} className="text-emerald-800 underline">
            Abrir a ficha existente
          </Link>
        </p>
      )}

      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Salvando…" : "Salvar cadastro"}
      </Button>
    </ActionForm>
  );
}
