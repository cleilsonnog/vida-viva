"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useEffect, useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import { createEvent, setEventHours } from "./actions";

export function EventForm() {
  const [state, action, pending] = useSafeActionState(createEvent, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_7rem_7rem]">
        <Field label="Nome" htmlFor="ev-name" errors={state?.errors?.name}>
          <Input id="ev-name" name="name" placeholder="Ação Vida Viva — Dezembro" required />
        </Field>
        <Field label="Data" htmlFor="ev-date" errors={state?.errors?.date}>
          <Input id="ev-date" name="date" type="date" required />
        </Field>
        <Field label="Das (opcional)" htmlFor="ev-start" errors={state?.errors?.startTime}>
          <Input id="ev-start" name="startTime" type="time" />
        </Field>
        <Field label="Até" htmlFor="ev-end" errors={state?.errors?.endTime}>
          <Input id="ev-end" name="endTime" type="time" />
        </Field>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Criar evento"}
      </Button>
    </ActionForm>
  );
}

// Data e horário da ação de um evento já criado (a escala usa o horário para achar horários sem ninguém).
export function EventHoursForm({ eventId, date, start, end }: { eventId: string; date: string; start: string; end: string }) {
  const [state, action, pending] = useSafeActionState(setEventHours.bind(null, eventId), undefined);
  return (
    <ActionForm action={action} className="flex flex-wrap items-end gap-2">
      <Field label="Data" htmlFor={`date-${eventId}`} errors={state?.errors?.date}>
        <Input id={`date-${eventId}`} name="date" type="date" required defaultValue={date} className="w-40" />
      </Field>
      <Field label="Das" htmlFor={`start-${eventId}`} errors={state?.errors?.startTime}>
        <Input id={`start-${eventId}`} name="startTime" type="time" defaultValue={start} className="w-28" />
      </Field>
      <Field label="Até" htmlFor={`end-${eventId}`} errors={state?.errors?.endTime}>
        <Input id={`end-${eventId}`} name="endTime" type="time" defaultValue={end} className="w-28" />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "…" : state?.ok ? "Salvo" : "Salvar"}
      </Button>
      {!state?.ok && !state?.errors && <FormMessage state={state} />}
    </ActionForm>
  );
}
