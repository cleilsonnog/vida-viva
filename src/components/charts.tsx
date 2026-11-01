"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/shadcn/chart";

// Gráficos do painel (Recharts via shadcn/ui). Regras da paleta validada: legenda sempre
// que há 2+ séries, valores no tooltip e uma tabela por trás (algumas cores têm contraste baixo).

export type Series = { key: string; label: string; color: string };

const fmt = (n: number) => n.toLocaleString("pt-BR");

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver tabela</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full">
          <thead className="text-left text-muted-foreground">
            <tr>
              {head.map((h, i) => (
                <th key={h || i} className={`px-2 py-1 font-medium ${i ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={String(r[0])}>
                {r.map((v, i) => (
                  <td key={i} className={`px-2 py-1 ${i ? "text-right tabular-nums" : ""}`}>
                    {typeof v === "number" ? fmt(v) : v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// Colunas por período: lado a lado ou empilhadas.
export function ColumnChart({
  data,
  xKey,
  series,
  stacked = false,
}: {
  data: Record<string, string | number | undefined>[];
  xKey: string;
  series: Series[];
  stacked?: boolean;
}) {
  const config = Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }])) satisfies ChartConfig;
  const total = (d: (typeof data)[number]) => series.reduce((s, x) => s + Number(d[x.key] ?? 0), 0);

  return (
    <div className="space-y-2">
      <ChartContainer config={config} className="aspect-auto h-60 w-full">
        <BarChart data={data} margin={{ left: -16, right: 4, top: 8 }} barGap={2} barCategoryGap="20%">
          <CartesianGrid vertical={false} strokeOpacity={0.5} />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} fontSize={12} />
          <YAxis tickLine={false} axisLine={false} width={44} fontSize={12} allowDecimals={false} tickFormatter={fmt} />
          <ChartTooltip cursor={{ fillOpacity: 0.4 }} content={<ChartTooltipContent />} />
          {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId={stacked ? "a" : undefined}
              fill={`var(--color-${s.key})`}
              maxBarSize={stacked ? 28 : 16}
              // Ponta arredondada só no topo da pilha; 2px de folga entre segmentos.
              radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0}
              stroke="var(--color-card)"
              strokeWidth={stacked ? 2 : 0}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <DataTable
        head={["", ...series.map((s) => s.label), ...(stacked ? ["Total"] : [])]}
        rows={data.map((d) => [
          String(d[xKey]),
          ...series.map((s) => Number(d[s.key] ?? 0)),
          ...(stacked ? [total(d)] : []),
        ])}
      />
    </div>
  );
}

// Saldo por categoria com um traço no mínimo. Abaixo do mínimo: cor de alerta + ícone + texto.
export function StockBars({
  rows,
}: {
  rows: { area: string; areaColor: string; name: string; balance: number; minStock: number | null; low: boolean }[];
}) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.balance, r.minStock ?? 0))) * 1.1;
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={`${r.area}-${r.name}`} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: r.areaColor }} />
                <span className="truncate">{r.name}</span>
                {r.low && (
                  <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                    ⚠ Acabando
                  </span>
                )}
              </span>
              <span className="shrink-0 tabular-nums">
                <span className="font-medium">{fmt(r.balance)}</span>
                {r.minStock !== null && <span className="text-muted-foreground"> / mín. {fmt(r.minStock)}</span>}
              </span>
            </div>
            <div className="relative h-2 rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${r.low ? "bg-amber-500" : "bg-brand-600"}`}
                style={{ width: pct(r.balance), minWidth: r.balance ? 6 : 0 }}
              />
              {r.minStock !== null && (
                <div
                  aria-hidden
                  className="absolute -top-1 h-4 w-0.5 rounded bg-foreground"
                  style={{ left: pct(r.minStock) }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span aria-hidden className="inline-block h-3 w-0.5 rounded bg-foreground" /> traço = estoque mínimo
      </p>
      <DataTable
        head={["Categoria", "Saldo", "Mínimo"]}
        rows={rows.map((r) => [`${r.name} (${r.area})`, r.balance, r.minStock ?? "—"])}
      />
    </div>
  );
}
