"use client";

import { useState } from "react";
import { Field, Input } from "@/components/ui";
import type { BirthDateKind } from "@/lib/constants";
import { ageFrom } from "@/lib/text";

type Mode = "" | BirthDateKind;

const MODES: [Mode, string][] = [
  ["", "Data"],
  ["IDADE", "Só a idade"],
  ["NAO_SABE", "Não sabe"],
];

// Nascimento com três respostas (dez/2026): a data, só a idade (quando não sabem a data, ex.: o filho da
// amiga) ou "não sabe". Qualquer uma vale como resposta no cadastro. O servidor decide pelo birthDateKind.
// Campos fora do modo escolhido ficam desabilitados (não vão no envio nem travam o `required`).
export function BirthDateField({
  prefix = "",
  id,
  label = "Data de nascimento",
  required = false,
  errors,
  defaultValue,
}: {
  // Prefixo dos nomes no formulário: "responsible.", "members.0.", "people.2." ou "".
  prefix?: string;
  id: string;
  label?: string;
  required?: boolean;
  errors?: Record<string, string[] | undefined>;
  defaultValue?: { birthDate: string | null; birthDateKind: BirthDateKind | null };
}) {
  const initialKind = defaultValue?.birthDateKind ?? "";
  const [mode, setMode] = useState<Mode>(initialKind);
  const fieldErrors = errors?.[`${prefix}birthDate`] ?? errors?.[`${prefix}age`];
  // Só a idade já gravada: manda a data estimada junto, para o servidor mantê-la se a idade não mudar.
  const keepEstimate = mode === "IDADE" && initialKind === "IDADE" && defaultValue?.birthDate;

  return (
    <Field label={label} htmlFor={mode === "IDADE" ? `${id}-age` : id} errors={fieldErrors}>
      <input type="hidden" name={`${prefix}birthDateKind`} value={mode} />
      {keepEstimate && <input type="hidden" name={`${prefix}birthDate`} value={defaultValue.birthDate!} />}
      <Input
        id={id}
        name={`${prefix}birthDate`}
        type="date"
        hidden={mode !== ""}
        disabled={mode !== ""}
        required={required && mode === ""}
        defaultValue={initialKind === "" ? (defaultValue?.birthDate ?? "") : ""}
      />
      <div hidden={mode !== "IDADE"} className="flex items-center gap-2">
        <Input
          id={`${id}-age`}
          name={`${prefix}age`}
          type="number"
          inputMode="numeric"
          min={0}
          max={120}
          className="w-24"
          disabled={mode !== "IDADE"}
          required={mode === "IDADE"}
          defaultValue={initialKind === "IDADE" ? (ageFrom(defaultValue?.birthDate) ?? "") : ""}
        />
        <span className="text-sm text-stone-600">anos (aproximado)</span>
      </div>
      {mode === "NAO_SABE" && (
        <p className="flex min-h-11 items-center rounded-lg bg-stone-100 px-3 text-sm text-stone-700">
          Fica registrado: não soube informar.
        </p>
      )}
      {/* Troca de resposta: o que já foi digitado nas outras fica guardado se voltar. */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-sm">
        {MODES.filter(([value]) => value !== mode).map(([value, text]) => (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            className="min-h-8 text-brand-800 underline underline-offset-2"
          >
            {text}
          </button>
        ))}
      </div>
    </Field>
  );
}
