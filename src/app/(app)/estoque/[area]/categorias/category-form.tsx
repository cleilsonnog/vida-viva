"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useId, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input, Select } from "@/components/ui";
import { SIZE_TYPE_LABELS } from "@/lib/constants";
import type { FormState } from "@/lib/validations";

export function CategoryForm({
  action: categoryAction,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action, pending] = useSafeActionState(categoryAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome" htmlFor="cat-name" errors={state?.errors?.name}>
          <Input id="cat-name" name="name" placeholder="Ex.: Jaqueta" required />
        </Field>
        <Field label="Tamanho" htmlFor="cat-size" errors={state?.errors?.sizeType}>
          <Select id="cat-size" name="sizeType" options={SIZE_TYPE_LABELS} defaultValue="NENHUM" />
        </Field>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Criar categoria"}
      </Button>
    </ActionForm>
  );
}

// Corrigir nome ou tipo de tamanho de uma categoria que já existe (abre no próprio item da lista).
export function CategoryEdit({
  action: updateAction,
  deleteAction,
  name,
  sizeType,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  // Só vem quando a categoria não tem peça nenhuma (criada por engano).
  deleteAction?: () => Promise<FormState>;
  name: string;
  sizeType: keyof typeof SIZE_TYPE_LABELS;
}) {
  const [state, action, pending] = useSafeActionState(updateAction, undefined);
  const [deleteState, remove, deleting] = useSafeActionState(async () => deleteAction!(), undefined);
  const uid = useId();

  return (
    <details className="w-full group">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-lg border border-stone-300 bg-white px-4 font-medium text-stone-800 hover:bg-stone-50 group-open:bg-stone-100">
        Editar
      </summary>
      <div className="mt-3 space-y-3 rounded-lg bg-stone-50 p-3">
        <ActionForm action={action} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome" htmlFor={`${uid}-name`} errors={state?.errors?.name}>
              <Input id={`${uid}-name`} name="name" defaultValue={name} required />
            </Field>
            <Field label="Tamanho" htmlFor={`${uid}-size`} errors={state?.errors?.sizeType}>
              <Select id={`${uid}-size`} name="sizeType" options={SIZE_TYPE_LABELS} defaultValue={sizeType} />
            </Field>
          </div>
          <FormMessage state={state} />
          <Button type="submit" disabled={pending}>
            {pending ? "Salvando…" : "Salvar alterações"}
          </Button>
        </ActionForm>
        {deleteAction ? (
          <form
            action={remove}
            onSubmit={(e) => {
              if (!confirm(`Excluir a categoria "${name}"? Ela ainda não tem nenhuma peça registrada.`)) e.preventDefault();
            }}
            className="space-y-2 border-t border-stone-200 pt-3"
          >
            <FormMessage state={deleteState} />
            <Button type="submit" variant="secondary" disabled={deleting} className="text-red-700">
              {deleting ? "Excluindo…" : "Excluir categoria"}
            </Button>
          </form>
        ) : (
          <p className="border-t border-stone-200 pt-3 text-sm text-stone-600">
            Já tem peças registradas: não dá para excluir. Se não for mais usar, desative.
          </p>
        )}
      </div>
    </details>
  );
}
