"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

// Atualiza os números da página sozinho (tela aberta na coordenação no dia de ação).
// Só com a aba visível, para não gastar bateria e internet à toa.
export function AutoRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  const [updatedAt, setUpdatedAt] = useState(() => new Date());

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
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

  return (
    <p className="text-xs text-stone-500" aria-live="polite" suppressHydrationWarning>
      Atualiza sozinho a cada minuto · última às{" "}
      {updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </p>
  );
}
