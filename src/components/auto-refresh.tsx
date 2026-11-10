"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// Atualiza os números da página sozinho (tela aberta na coordenação no dia de ação).
// Só com a aba visível, para não gastar bateria, internet e consultas ao banco à toa.
export function AutoRefresh({ seconds = 120 }: { seconds?: number }) {
  const router = useRouter();
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const lastRef = useRef(0);

  useEffect(() => {
    lastRef.current = Date.now();
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      // Ao voltar para a aba, só atualiza se já passou o intervalo.
      if (Date.now() - lastRef.current < seconds * 1000 - 1000) return;
      lastRef.current = Date.now();
      router.refresh();
      setUpdatedAt(new Date());
    };
    const id = setInterval(tick, seconds * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router, seconds]);

  const every = seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`;

  return (
    <p className="text-xs text-stone-500" aria-live="polite" suppressHydrationWarning>
      Atualiza sozinho a cada {every} · última às{" "}
      {updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </p>
  );
}
