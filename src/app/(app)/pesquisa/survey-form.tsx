"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { CircleCheck } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Button, Card, FormMessage, Textarea } from "@/components/ui";
import {
  SURVEY_AGE,
  SURVEY_CHURCH,
  SURVEY_HEARD_FROM,
  SURVEY_HELPED,
  SURVEY_RATING,
  SURVEY_RATING_FACES,
  SURVEY_WAIT,
  SURVEY_YES_NO,
} from "@/lib/survey";
import { saveSurvey } from "./actions";

export function SurveyForm() {
  const [state, action, pending] = useSafeActionState(saveSurvey, undefined);

  return (
    <div className="space-y-4">
      {state?.savedId && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-brand-50 px-4 py-3 text-brand-900">
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          Resposta salva. Obrigado! Você já fez {state.mine} {state.mine === 1 ? "pesquisa" : "pesquisas"} neste evento.
        </p>
      )}
      {/* A key muda a cada resposta salva: o formulário remonta limpo para a próxima pessoa.
          Com erro, a key não muda e as respostas continuam marcadas. */}
      <ActionForm key={state?.savedId ?? "nova"} action={action} className="space-y-4">
        <Question n={1} title="Como ficou sabendo do projeto?">
          <Choices name="heardFrom" options={SURVEY_HEARD_FROM} />
        </Question>

        <Question n={2} title="Qual a sua idade?">
          <Choices name="ageRange" options={SURVEY_AGE} cols="grid-cols-3 sm:grid-cols-5" />
        </Question>

        <Question n={3} title="De 1 a 5, como está sendo o dia hoje?">
          <div className="grid grid-cols-5 gap-2">
            {Object.entries(SURVEY_RATING).map(([value, label]) => (
              <label key={value} className={`${pill} flex-col py-2`}>
                <input type="radio" name="rating" value={value} className="sr-only" />
                <span className="text-2xl leading-none" aria-hidden>
                  {SURVEY_RATING_FACES[value as keyof typeof SURVEY_RATING_FACES]}
                </span>
                <span className="mt-1 text-base font-semibold leading-none">{value}</span>
                <span className="mt-0.5 text-[11px] leading-tight">{label}</span>
              </label>
            ))}
          </div>
        </Question>

        <Question n={4} title="O que mais te ajudou hoje?" hint="Pode marcar mais de um">
          <Choices name="helped" options={SURVEY_HELPED} multiple cols="grid-cols-2 sm:grid-cols-3" />
        </Question>

        <Question n={5} title="A espera foi...">
          <Choices name="wait" options={SURVEY_WAIT} cols="grid-cols-3" />
        </Question>

        <Question n={6} title="Voltaria numa próxima ação?">
          <Choices name="wouldReturn" options={SURVEY_YES_NO} cols="grid-cols-3" />
        </Question>

        <Question n={7} title="Recomendaria para amigos ou família?">
          <Choices name="wouldRecommend" options={SURVEY_YES_NO} cols="grid-cols-3" />
        </Question>

        <Question n={8} title="Você frequenta alguma igreja?">
          <Choices name="church" options={SURVEY_CHURCH} cols="grid-cols-2 sm:grid-cols-3" />
        </Question>

        <Question n={9} title="Em poucas palavras, o que este projeto trouxe para sua vida?" hint="Opcional">
          <Textarea name="impact" rows={3} maxLength={500} aria-label="O que o projeto trouxe para sua vida" />
        </Question>

        <FormMessage state={state?.savedId ? undefined : state} />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Salvando…" : "Salvar e próxima"}
        </Button>
      </ActionForm>
    </div>
  );
}

// Botão grande de toque; o input fica escondido e o rótulo inteiro é clicável.
const pill =
  "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-stone-300 bg-white px-2 text-center text-sm font-medium text-stone-700 select-none has-checked:border-brand-700 has-checked:bg-brand-700 has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-brand-600/40";

function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-3">
      <fieldset className="space-y-3">
        <legend className="font-medium">
          <span className="mr-2 text-stone-400">{n}.</span>
          {title}
          {hint && <span className="ml-2 text-sm font-normal text-stone-500">{hint}</span>}
        </legend>
        {children}
      </fieldset>
    </Card>
  );
}

function Choices({
  name,
  options,
  multiple,
  cols = "grid-cols-2 sm:grid-cols-3",
}: {
  name: string;
  options: Record<string, string>;
  multiple?: boolean;
  cols?: string;
}) {
  return (
    <div className={`grid gap-2 ${cols}`}>
      {Object.entries(options).map(([value, label]) => (
        <label key={value} className={pill}>
          <input type={multiple ? "checkbox" : "radio"} name={name} value={value} className="sr-only" />
          {label}
        </label>
      ))}
    </div>
  );
}
