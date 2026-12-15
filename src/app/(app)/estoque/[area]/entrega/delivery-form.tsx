"use client";

import { useSafeActionState } from "@/hooks/use-safe-action-state";
import { useMemo, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, FormMessage, Input, Select } from "@/components/ui";
import { STOCK_AUDIENCES, type StockAudience } from "@/lib/constants";
import { normalizeName } from "@/lib/text";
import type { DeliveryState } from "../../actions";

type Person = { id: string; name: string; detail: string; sizes: string };
type Item = { id: string; categoryName: string; variant: string; audience: StockAudience; balance: number };

// Caixa: toca no produto para pôr no carrinho, ajusta a quantidade e finaliza.
export function DeliveryForm({
  action: deliveryAction,
  perPerson,
  people,
  items,
  canOverride,
  blocked,
}: {
  action: (state: DeliveryState, formData: FormData) => Promise<DeliveryState>;
  perPerson: boolean;
  people: Person[];
  items: Item[];
  canOverride: boolean;
  // Motivos conhecidos antes de enviar (cesta sem inscrição ativa).
  blocked?: string[];
}) {
  const [state, action, pending] = useSafeActionState(deliveryAction, undefined);
  const [personId, setPersonId] = useState("");
  // A cesta costuma ter uma variante só: já entra no carrinho.
  const [cart, setCart] = useState<Map<string, number>>(
    () => new Map(!perPerson && items.length === 1 ? [[items[0].id, 1]] : []),
  );
  const [search, setSearch] = useState("");
  const [audience, setAudience] = useState("");
  const [category, setCategory] = useState("");
  const errors = state?.errors ?? {};

  // Filtros em listas de escolha (dez/2026): a fileira de botões de categoria não cabia no celular.
  // Público = as mesmas abas da tela do estoque; as categorias seguem o público escolhido.
  // Os números são PEÇAS (soma do saldo), como na tela do estoque: contar cartões (variantes) dava
  // "Feminino adulto (41)" com 3.191 peças e parecia faltar estoque.
  const pieces = (list: Item[], key: (i: Item) => string) =>
    list.reduce((m, i) => m.set(key(i), (m.get(key(i)) ?? 0) + i.balance), new Map<string, number>());
  const sumPieces = (list: Item[]) => list.reduce((s, i) => s + i.balance, 0);
  const fmt = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "peça" : "peças"}`;
  const audienceOptions = useMemo(() => {
    const n = pieces(items, (i) => i.audience);
    return Object.fromEntries(STOCK_AUDIENCES.filter((a) => n.has(a.key)).map((a) => [a.key, `${a.label} · ${fmt(n.get(a.key)!)}`]));
  }, [items]);
  const inAudience = audience ? items.filter((i) => i.audience === audience) : items;
  const categoryCounts = pieces(inAudience, (i) => i.categoryName);
  const categoryOptions = Object.fromEntries(
    [...categoryCounts.keys()].sort((a, b) => a.localeCompare(b, "pt-BR")).map((c) => [c, `${c} · ${fmt(categoryCounts.get(c)!)}`]),
  );
  // Trocou o público e a categoria não existe nele: volta para todas.
  const activeCategory = categoryCounts.has(category) ? category : "";
  const filtered = Boolean(audience || activeCategory || search);
  const shown = inAudience.filter(
    (i) =>
      (!activeCategory || i.categoryName === activeCategory) &&
      (!search || normalizeName(`${i.categoryName} ${i.variant}`).includes(normalizeName(search))),
  );
  const lines = items.filter((i) => cart.has(i.id));
  const total = lines.reduce((s, i) => s + cart.get(i.id)!, 0);
  const person = people.find((p) => p.id === personId);
  const reasons = state?.exceeded?.length ? state.exceeded : (blocked ?? []);

  function change(item: Item, delta: number) {
    setCart((c) => {
      const next = new Map(c);
      const qty = Math.min(item.balance, (next.get(item.id) ?? 0) + delta);
      if (qty <= 0) next.delete(item.id);
      else next.set(item.id, qty);
      return next;
    });
  }

  return (
    // minmax(0, 1fr): a coluna dos produtos nunca fica mais larga que a tela (o carrinho não some à direita).
    <ActionForm action={action} className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="min-w-0 space-y-4">
        {perPerson && people.length > 0 && (
          <Card className="space-y-3">
            <p className="text-sm font-medium text-stone-700">
              Quem está recebendo <span className="font-normal text-stone-500">(opcional)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {[{ id: "", name: "Família toda", detail: "", sizes: "" }, ...people].map((p) => (
                <button
                  key={p.id || "familia"}
                  type="button"
                  onClick={() => setPersonId(p.id)}
                  aria-pressed={personId === p.id}
                  className={`min-h-11 rounded-full px-4 text-left text-sm ${
                    personId === p.id
                      ? "bg-brand-700 text-white"
                      : "bg-white text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50"
                  }`}
                >
                  <span className="font-medium">{p.name}</span>
                  {p.detail && <span className="opacity-80"> · {p.detail}</span>}
                </button>
              ))}
            </div>
            {person?.sizes && <p className="text-sm text-stone-600">Tamanhos na ficha: {person.sizes}</p>}
            {errors.personId && <p className="text-sm text-red-700">{errors.personId[0]}</p>}
          </Card>
        )}

        {items.length > 6 && (
          <Card className="space-y-3">
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produto: calça 40, feminino, tênis…"
              aria-label="Buscar produto"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.keys(audienceOptions).length > 1 && (
                <Field label="Público" htmlFor="filtro-publico">
                  <Select
                    id="filtro-publico"
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    placeholder={`Todos · ${fmt(sumPieces(items))}`}
                    options={audienceOptions}
                  />
                </Field>
              )}
              <Field label="Categoria" htmlFor="filtro-categoria">
                <Select
                  id="filtro-categoria"
                  value={activeCategory}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={`Todas · ${fmt(sumPieces(inAudience))}`}
                  options={categoryOptions}
                />
              </Field>
            </div>
            <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-600" aria-live="polite">
              <span>
                {fmt(sumPieces(shown))} em {shown.length} {shown.length === 1 ? "produto" : "produtos"}
              </span>
              {filtered && (
                <button
                  type="button"
                  onClick={() => {
                    setAudience("");
                    setCategory("");
                    setSearch("");
                  }}
                  className="min-h-8 text-brand-800 underline underline-offset-2"
                >
                  Limpar filtros
                </button>
              )}
            </p>
          </Card>
        )}

        {/* Um por linha no celular estreito, mais colunas conforme a tela; com o carrinho ao lado (lg), menos. */}
        <ul className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 xl:grid-cols-3">
          {shown.length === 0 && <li className="col-span-full py-6 text-center text-stone-600">Nada encontrado.</li>}
          {shown.map((item) => {
            const inCart = cart.get(item.id) ?? 0;
            const left = item.balance - inCart;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => change(item, 1)}
                  disabled={left === 0}
                  className={`relative flex h-full w-full min-w-0 flex-col items-start gap-1 rounded-xl border bg-white p-3 pr-10 text-left shadow-sm transition-colors disabled:opacity-50 ${
                    inCart ? "border-brand-600 ring-2 ring-brand-600/20" : "border-stone-200 hover:border-brand-600"
                  }`}
                >
                  <span className="font-medium leading-tight [overflow-wrap:anywhere]">{item.categoryName}</span>
                  <span className="text-sm text-stone-600 [overflow-wrap:anywhere]">{item.variant}</span>
                  <span className={`mt-auto pt-1 text-xs ${left <= 2 ? "text-amber-700" : "text-stone-500"}`}>
                    {left === 0 ? "Esgotado" : `${left} em estoque`}
                  </span>
                  {inCart > 0 && (
                    <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white">
                      {inCart}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {/* Celular e tablet: o carrinho fica no fim da página; esta barra mostra o total e leva até ele. */}
        {total > 0 && (
          <div className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-xl border border-brand-600 bg-white/95 p-3 shadow-lg backdrop-blur lg:hidden">
            <span className="text-sm font-medium">
              {total} {total === 1 ? "item" : "itens"} no carrinho
            </span>
            <a
              href="#carrinho"
              className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800"
            >
              Ver carrinho e finalizar
            </a>
          </div>
        )}
      </div>

      <Card id="carrinho" className="scroll-mt-20 space-y-4 lg:sticky lg:top-20">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-medium">Carrinho</h2>
          <span className="text-sm text-stone-600">
            {total} {total === 1 ? "item" : "itens"}
          </span>
        </div>
        <p className="text-sm text-stone-600">Para: {person ? person.name : perPerson ? "família toda" : "a família"}</p>

        {lines.length === 0 ? (
          <p className="text-sm text-stone-500">Toque nos produtos para adicionar.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {lines.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.categoryName}</p>
                  <p className="truncate text-xs text-stone-600">{item.variant}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => change(item, -1)}
                    aria-label={`Tirar um ${item.categoryName}`}
                    className="size-9 rounded-lg ring-1 ring-stone-300 hover:bg-stone-50"
                  >
                    −
                  </button>
                  <span className="w-7 text-center tabular-nums">{cart.get(item.id)}</span>
                  <button
                    type="button"
                    onClick={() => change(item, 1)}
                    disabled={cart.get(item.id)! >= item.balance}
                    aria-label={`Mais um ${item.categoryName}`}
                    className="size-9 rounded-lg ring-1 ring-stone-300 hover:bg-stone-50 disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {errors.lines && <p className="text-sm text-red-700">{errors.lines[0]}</p>}

        {/* O carrinho vai para o servidor no mesmo formato do formulário antigo. */}
        <input type="hidden" name="personId" value={personId} />
        {lines.map((item, i) => (
          <span key={item.id} hidden>
            <input type="hidden" name={`lines.${i}.itemId`} value={item.id} />
            <input type="hidden" name={`lines.${i}.quantity`} value={cart.get(item.id)} />
          </span>
        ))}

        <Field label="Observações" htmlFor="notes" errors={errors.notes}>
          <Input id="notes" name="notes" />
        </Field>

        {Boolean(reasons.length || errors.overrideReason) && (
          <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <p className="font-medium text-amber-900">
              {perPerson ? "Acima do limite do evento" : "Sem inscrição ativa no programa"}
            </p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
              {reasons.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            {canOverride && (
              <>
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" name="override" className="size-5 accent-brand-700" />
                  Sou coordenador e libero esta entrega.
                </label>
                <Field label="Motivo da liberação" htmlFor="overrideReason" errors={errors.overrideReason}>
                  <Input
                    id="overrideReason"
                    name="overrideReason"
                    placeholder={perPerson ? "Ex.: família numerosa, frio" : "Ex.: emergência, avaliação marcada"}
                  />
                </Field>
              </>
            )}
            {blocked && !canOverride && (
              <p className="text-sm text-amber-900">Chame um coordenador para liberar esta entrega.</p>
            )}
          </div>
        )}

        <FormMessage state={state} />
        <Button type="submit" disabled={pending || total === 0 || Boolean(blocked && !canOverride)} className="w-full">
          {pending ? "Salvando…" : perPerson ? `Finalizar entrega (${total})` : "Entregar cesta"}
        </Button>
      </Card>
    </ActionForm>
  );
}
