"use client";

import { useRef, useState } from "react";
import type { BoothArea } from "@/lib/constants";
import { tallyBooth } from "../../actions";

// Botão grande para tocar a cada criança. Mostra na hora (otimista) e acerta com o número do
// banco, que soma os toques de todos os celulares da mesma barraca.
export function Tally({ area, boothId, initial }: { area: BoothArea; boothId: string; initial: number }) {
  const [count, setCount] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const inFlight = useRef(0);

  async function tap(delta: 1 | -1) {
    if (delta === -1 && count === 0) return;
    setCount((c) => Math.max(0, c + delta));
    navigator.vibrate?.(15);
    const mine = ++seq.current;
    inFlight.current++;
    try {
      const res = await tallyBooth(area, boothId, delta);
      if ("error" in res) setError(res.error);
      // Só a resposta do último toque vale (e só quando não há outro a caminho): evita o número "voltar".
      else if (mine === seq.current) {
        setError(null);
        if (inFlight.current === 1) setCount(res.count);
      }
    } catch {
      setError("Sem conexão: o último toque pode não ter sido contado.");
    } finally {
      inFlight.current--;
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-center">
        <span className="block text-7xl font-semibold tabular-nums text-brand-800" aria-live="polite">
          {count}
        </span>
        <span className="text-stone-600">{count === 1 ? "criança" : "crianças"} neste evento</span>
      </p>
      <button
        type="button"
        onClick={() => tap(1)}
        className="flex h-44 w-full touch-manipulation items-center justify-center rounded-2xl bg-sun-600 text-4xl font-semibold text-white shadow-sm select-none active:scale-[0.98] active:bg-sun-700"
      >
        +1 criança
      </button>
      <button
        type="button"
        onClick={() => tap(-1)}
        disabled={count === 0}
        className="mx-auto block min-h-11 rounded-lg border border-stone-300 bg-white px-4 text-stone-700 hover:bg-stone-50 disabled:opacity-50"
      >
        Desfazer (−1)
      </button>
      {error && (
        <p role="alert" className="text-center text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
