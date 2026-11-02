"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import type { FormState } from "@/lib/validations";
import { assignVolunteer, deleteSlot, removeAssignment, setSlotNeeded } from "./actions";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

// Limpa o formulário só quando salvou (com erro, mantém o que foi digitado).
function useResetOnSuccess(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

// `names`: postos que já existem no setor, para abrir outro horário do mesmo posto sem redigitar.
export function CreateSlotForm({ action: slotAction, names }: { action: Action; names: string[] }) {
  const [state, action, pending] = useActionState(slotAction, undefined);
  const ref = useResetOnSuccess(state);
  const errors = state?.errors ?? {};
  return (
    <ActionForm ref={ref} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_7rem_7rem_6rem]">
        <Field label="Novo posto" htmlFor="slot-name" errors={errors.name}>
          <Input
            id="slot-name"
            name="name"
            list="slot-names"
            placeholder="Ex.: Atendimento feminino, Bebê, Reposição"
            required
          />
          <datalist id="slot-names">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        <Field label="Das" htmlFor="slot-start" errors={errors.startTime}>
          <Input id="slot-start" name="startTime" type="time" />
        </Field>
        <Field label="Até" htmlFor="slot-end" errors={errors.endTime}>
          <Input id="slot-end" name="endTime" type="time" />
        </Field>
        <Field label="Precisa de" htmlFor="slot-needed" errors={errors.needed}>
          <Input id="slot-needed" name="needed" type="number" min={1} max={500} inputMode="numeric" required />
        </Field>
      </div>
      <p className="text-sm text-stone-500">
        Sem horário, o posto vale o dia todo. Para turnos, crie o mesmo posto em cada horário (ex.: 13:00–14:30).
      </p>
      <FormMessage state={state?.ok ? undefined : state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Criar posto"}
      </Button>
    </ActionForm>
  );
}

export function NeededForm({ slotId, needed }: { slotId: string; needed: number }) {
  const [state, action, pending] = useActionState(setSlotNeeded.bind(null, slotId), undefined);
  return (
    <ActionForm action={action} className="flex items-center gap-2">
      <label htmlFor={`needed-${slotId}`} className="text-sm text-stone-600">
        Precisa de
      </label>
      <Input
        id={`needed-${slotId}`}
        name="needed"
        type="number"
        min={1}
        max={500}
        inputMode="numeric"
        defaultValue={needed}
        className="w-20"
        aria-invalid={Boolean(state?.errors?.needed)}
      />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "…" : "Salvar"}
      </Button>
      {state?.errors?.needed && <span className="text-sm text-red-700">{state.errors.needed[0]}</span>}
    </ActionForm>
  );
}

// `note`: onde a pessoa já está escalada no evento (avisa conflito de horário antes de escalar).
type UserOption = { id: string; name: string; inArea: boolean; note: string | null };

export function AssignForm({ slotId, users }: { slotId: string; users: UserOption[] }) {
  const [state, action, pending] = useActionState(assignVolunteer.bind(null, slotId), undefined);
  const ref = useResetOnSuccess(state);
  const [userId, setUserId] = useState("");
  // Depois de escalar, volta a escolha para "ninguém" (ajuste durante a renderização, sem efeito).
  const [lastState, setLastState] = useState(state);
  if (state !== lastState) {
    setLastState(state);
    if (state?.ok) setUserId("");
  }
  const label = (u: UserOption) => (u.note ? `${u.name} (${u.note})` : u.name);
  const fromArea = users.filter((u) => u.inArea);
  const others = users.filter((u) => !u.inArea);

  return (
    <ActionForm ref={ref} action={action} className="space-y-3 rounded-lg bg-stone-50 p-3">
      <Field label="Escalar voluntário com login" htmlFor={`user-${slotId}`} errors={state?.errors?.userId}>
        <select
          id={`user-${slotId}`}
          name="userId"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="block min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base"
        >
          <option value="">— Ninguém da lista (escrever o nome abaixo) —</option>
          {fromArea.length > 0 && (
            <optgroup label="Deste setor">
              {fromArea.map((u) => (
                <option key={u.id} value={u.id}>
                  {label(u)}
                </option>
              ))}
            </optgroup>
          )}
          {others.length > 0 && (
            <optgroup label="Outros voluntários">
              {others.map((u) => (
                <option key={u.id} value={u.id}>
                  {label(u)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </Field>
      {!userId && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Ou nome de quem vem ajudar" htmlFor={`name-${slotId}`} errors={state?.errors?.name}>
            <Input id={`name-${slotId}`} name="name" placeholder="Sem conta no sistema" />
          </Field>
          <Field label="Telefone (opcional)" htmlFor={`phone-${slotId}`} errors={state?.errors?.phone}>
            <Input id={`phone-${slotId}`} name="phone" type="tel" inputMode="tel" placeholder="(11) 91234-5678" />
          </Field>
        </div>
      )}
      <FormMessage state={state?.ok ? undefined : state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Escalar"}
      </Button>
    </ActionForm>
  );
}

function ConfirmButton({ question, onConfirm, children }: { question: string; onConfirm: () => Promise<FormState>; children: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="text-sm text-red-700 underline disabled:opacity-50"
      onClick={() => {
        if (!confirm(question)) return;
        startTransition(async () => {
          const result = await onConfirm();
          if (result?.message && !result.ok) alert(result.message);
        });
      }}
    >
      {children}
    </button>
  );
}

export function DeleteSlotButton({ slotId, name, people }: { slotId: string; name: string; people: number }) {
  const extra = people ? ` As ${people} pessoas escaladas saem da escala.` : "";
  return (
    <ConfirmButton question={`Excluir o posto "${name}"?${extra}`} onConfirm={() => deleteSlot(slotId)}>
      Excluir posto
    </ConfirmButton>
  );
}

export function RemoveAssignmentButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmButton question={`Tirar ${name} deste posto?`} onConfirm={() => removeAssignment(id)}>
      Tirar
    </ConfirmButton>
  );
}

