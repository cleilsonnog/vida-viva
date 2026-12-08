"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, FormMessage, Input } from "@/components/ui";
import { describeVariant } from "@/lib/constants";
import { formatDate } from "@/lib/text";
import type { FormState } from "@/lib/validations";
import type { ImportState } from "../../actions";

export function ImportForm({
  previewAction,
  confirmAction,
  today,
}: {
  previewAction: (state: ImportState, formData: FormData) => Promise<ImportState>;
  confirmAction: (state: FormState, formData: FormData) => Promise<FormState>;
  today: string;
}) {
  const [state, preview, reading] = useSafeActionState(previewAction, undefined);
  const [confirmState, confirm, saving] = useSafeActionState(confirmAction, undefined);
  const errors = state?.errors ?? {};
  const p = state?.preview;
  const total = p?.lines.reduce((s, l) => s + l.quantity, 0) ?? 0;
  // Com várias abas (uma por público), a prévia mostra de qual aba veio cada linha.
  const tabs = new Set(p?.lines.map((l) => l.sheet)).size > 1;
  const where = (e: { sheet: string; row: number }) => (e.sheet ? `${e.sheet}, linha ${e.row}` : `Linha ${e.row}`);

  return (
    <>
      <ActionForm action={preview} className="space-y-4">
        <Card className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Planilha" htmlFor="file" errors={errors.file}>
            <Input
              id="file"
              name="file"
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="py-2"
              required
            />
          </Field>
          <Field label="Data de entrada" htmlFor="receivedAt" errors={errors.receivedAt}>
            <Input id="receivedAt" name="receivedAt" type="date" defaultValue={today} max={today} required />
          </Field>
        </Card>
        <FormMessage state={state} />
        <Button type="submit" variant={p ? "secondary" : "primary"} disabled={reading}>
          {reading ? "Lendo…" : p ? "Ler outra planilha" : "Ver prévia"}
        </Button>
      </ActionForm>

      {p && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-medium">Prévia — {p.fileName}</h2>
            <p className="text-sm text-stone-600">
              {p.lines.length} {p.lines.length === 1 ? "linha" : "linhas"} · {total} itens · entrada em{" "}
              {formatDate(p.receivedAt)}
            </p>
          </div>

          {p.errors.length > 0 && (
            <div className="space-y-2 rounded-lg bg-red-50 p-3 text-sm text-red-900">
              <p className="font-medium">
                {p.errors.length === 1 ? "1 linha com problema" : `${p.errors.length} linhas com problema`}.
                Corrija na planilha e leia de novo — nada foi importado.
              </p>
              <ul className="max-h-64 list-disc space-y-0.5 overflow-y-auto pl-5">
                {p.errors.map((e) => (
                  <li key={`${e.sheet}|${e.row}`}>
                    {where(e)}: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {p.lines.length > 0 && (
            <div className="max-h-96 overflow-auto rounded-lg border border-stone-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-stone-50 text-left text-stone-600">
                  <tr>
                    {tabs && <th className="px-3 py-2 font-medium">Aba</th>}
                    <th className="px-3 py-2 font-medium">Linha</th>
                    <th className="px-3 py-2 font-medium">Categoria</th>
                    <th className="px-3 py-2 font-medium">Variante</th>
                    <th className="px-3 py-2 text-right font-medium">Qtd.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {p.lines.map((l) => (
                    <tr key={`${l.sheet}|${l.row}`}>
                      {tabs && <td className="px-3 py-1.5 text-stone-500">{l.sheet}</td>}
                      <td className="px-3 py-1.5 text-stone-500">{l.row}</td>
                      <td className="px-3 py-1.5">{l.categoryName}</td>
                      <td className="px-3 py-1.5 text-stone-700">{describeVariant(l)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{l.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {p.errors.length === 0 && p.lines.length > 0 && (
            <ActionForm action={confirm} className="space-y-3">
              <input type="hidden" name="fileName" value={p.fileName} />
              <input type="hidden" name="receivedAt" value={p.receivedAt} />
              <input
                type="hidden"
                name="lines"
                value={JSON.stringify(
                  p.lines.map(({ categoryId, gender, ageGroup, size, quantity }) => ({
                    categoryId,
                    gender,
                    ageGroup,
                    size,
                    quantity,
                  })),
                )}
              />
              <FormMessage state={confirmState} />
              <Button type="submit" disabled={saving}>
                {saving ? "Importando…" : `Confirmar e somar ${total} itens ao estoque`}
              </Button>
            </ActionForm>
          )}
        </Card>
      )}
    </>
  );
}
