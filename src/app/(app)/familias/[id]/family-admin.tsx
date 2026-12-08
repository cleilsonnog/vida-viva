"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, FormMessage, Input } from "@/components/ui";
import type { FormState } from "@/lib/validations";
import { anonymizeFamily, deleteFamily } from "../actions";

// Só o admin. As duas ações são irreversíveis: pedem o nº da ficha digitado para confirmar.
export function FamilyAdmin({
  familyId,
  code,
  anonymized,
  canDelete,
}: {
  familyId: string;
  code: number;
  anonymized: boolean;
  canDelete: boolean;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">Administração da ficha</h2>
      {!anonymized && (
        <Confirm
          action={anonymizeFamily.bind(null, familyId)}
          code={code}
          id="anon"
          title="Apagar dados pessoais (pedido da família)"
          text="Apaga nomes, CPF, nascimento, telefone, endereço, situação social, anotações, visitas e as observações dos atendimentos. Ficam só os números: o nº da ficha, as entregas e as presenças, para o estoque e os relatórios continuarem certos. Não dá para desfazer."
          button="Apagar dados pessoais"
        />
      )}
      {canDelete ? (
        <Confirm
          action={deleteFamily.bind(null, familyId)}
          code={code}
          id="del"
          title="Excluir ficha (cadastro feito por engano)"
          text="Apaga a ficha inteira, com as pessoas e as presenças. Só aparece porque esta família nunca recebeu entrega nem atendimento. O nº da ficha não volta a ser usado. Não dá para desfazer."
          button="Excluir ficha"
        />
      ) : (
        <p className="text-sm text-stone-600">
          Excluir a ficha não está disponível: a família já recebeu entrega ou atendimento.
          {!anonymized && " Se ela pediu para apagar os dados, use a opção acima."}
        </p>
      )}
    </section>
  );
}

function Confirm({
  action: serverAction,
  code,
  id,
  title,
  text,
  button,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  code: number;
  id: string;
  title: string;
  text: string;
  button: string;
}) {
  const [state, action, pending] = useSafeActionState(serverAction, undefined);
  return (
    <Card className="space-y-3 border-red-200">
      <h3 className="font-medium text-red-900">{title}</h3>
      <p className="text-sm text-stone-700">{text}</p>
      <ActionForm action={action} className="flex flex-wrap items-end gap-2">
        <Field label={`Para confirmar, digite o nº da ficha (${code})`} htmlFor={`confirm-${id}`} errors={state?.errors?.confirm}>
          <Input id={`confirm-${id}`} name="confirm" inputMode="numeric" autoComplete="off" className="w-40" required />
        </Field>
        <Button type="submit" disabled={pending} className="bg-red-700 hover:bg-red-800">
          {pending ? "Aguarde…" : button}
        </Button>
      </ActionForm>
      <FormMessage state={state} />
    </Card>
  );
}
