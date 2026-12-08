"use client";

import { WifiOff } from "lucide-react";
import { useOffline } from "next/offline";

// Sem internet, o botão fica em "Salvando…" até a conexão voltar (experimental.useOffline).
// Sem este aviso, parece que travou, e o voluntário recarrega a página e perde o que digitou.
export function OfflineBanner() {
  const offline = useOffline();
  if (!offline) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 flex print:hidden items-start justify-center gap-2 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950 shadow"
    >
      <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        Sem internet. Não recarregue a página: o que você mandou salvar vai sozinho quando a conexão voltar.
      </span>
    </div>
  );
}
