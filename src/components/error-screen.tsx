"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";

// Tela de erro em português (no lugar da "Application error" do Next, em inglês e sem saída).
// O código (digest) é o mesmo dos logs da Vercel: quem for olhar o problema acha o erro por ele.
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-12 text-center">
      <h1 className="text-xl font-semibold text-stone-900">Algo deu errado nesta tela</h1>
      <p className="text-stone-600">
        O que já tinha sido salvo antes não se perdeu. Confira a internet e toque em “Tentar de novo”. Se
        continuar, avise a coordenação.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={() => retry()}>
          Tentar de novo
        </Button>
        {/* <a> e não <Link>: recarrega tudo, caso o próprio roteamento esteja com problema. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-base font-medium text-stone-800 hover:bg-stone-50"
        >
          Ir para o início
        </a>
      </div>
      {digest && <p className="text-xs text-stone-400">Código: {digest}</p>}
    </div>
  );
}
